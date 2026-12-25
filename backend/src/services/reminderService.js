import mongoose from 'mongoose';
import { FirmSettings, DEFAULT_REMINDER_PREFERENCES } from '../models/FirmSettings.js';
import { Firm } from '../models/Firm.js';
import { DocumentRequest } from '../models/DocumentRequest.js';
import { DocumentRequestReminder } from '../models/DocumentRequestReminder.js';
import { Notification } from '../models/Notification.js';
import { Client } from '../models/Client.js';
import { User } from '../models/User.js';
import {
  isSmtpConfigured,
  logEmailDiagnostic,
  mapSmtpError,
  sendDocumentRequestNotificationEmail,
} from './emailService.js';
import { logAuthActivity, logRequestActivity } from './activityService.js';
import { syncOverdueRequests } from './documentRequestService.js';

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const ELIGIBLE_CLIENT_ACTION_STATUSES = ['PENDING', 'REVISION_REQUESTED', 'OVERDUE'];
const STALE_LOCK_MS = 5 * 60 * 1000;

function getFrontendOrigin() {
  const frontendUrl = (process.env.FRONTEND_URL || '').trim().replace(/\/+$/, '');
  if (frontendUrl) return frontendUrl;
  const raw = process.env.CLIENT_URL || 'http://localhost:5173';
  const origins = raw
    .split(',')
    .map((s) => s.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  return origins[origins.length - 1] || 'http://localhost:5173';
}

export function getIstDayParts(dateInput = new Date()) {
  const d = new Date(dateInput);
  const ist = new Date(d.getTime() + IST_OFFSET_MS);
  const year = ist.getUTCFullYear();
  const month = ist.getUTCMonth();
  const day = ist.getUTCDate();
  const dayStartUtcMs = Date.UTC(year, month, day) - IST_OFFSET_MS;
  const dayKey = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  return {
    year,
    month,
    day,
    dayKey,
    dayStartUtc: new Date(dayStartUtcMs),
    dayStartUtcMs,
  };
}

export function computeIstDayDiff(dueDate, referenceDate = new Date()) {
  const dueParts = getIstDayParts(dueDate);
  const refParts = getIstDayParts(referenceDate);
  return Math.round((dueParts.dayStartUtcMs - refParts.dayStartUtcMs) / DAY_MS);
}

function toReminderDTO(doc) {
  return {
    id: doc._id.toString(),
    documentRequestId: doc.documentRequestId?.toString(),
    clientId: doc.clientId?.toString(),
    reminderType: doc.reminderType,
    sequenceNumber: doc.sequenceNumber,
    scheduledFor: doc.scheduledFor,
    sentAt: doc.sentAt || null,
    deliveryStatus: doc.deliveryStatus,
    emailStatus: doc.emailStatus,
    inAppStatus: doc.inAppStatus,
    errorDetails: doc.errorDetails || '',
    initiatedBy: doc.initiatedBy?.name || (doc.initiatedBy ? 'Admin' : 'System'),
    createdAt: doc.createdAt,
  };
}

export async function getFirmReminderPreferences(firmId) {
  const settings = await FirmSettings.findOne({ firmId }).lean();
  return {
    ...DEFAULT_REMINDER_PREFERENCES,
    ...(settings?.reminderPreferences || {}),
  };
}

export async function updateFirmReminderPreferences({ firmId, user, payload = {} }) {
  const current = await getFirmReminderPreferences(firmId);
  const updates = {};

  const boolKeys = [
    'enabled',
    'dueDateReminderEnabled',
    'overdueRemindersEnabled',
    'emailEnabled',
    'inAppEnabled',
  ];

  for (const key of boolKeys) {
    if (payload[key] !== undefined) {
      if (typeof payload[key] !== 'boolean') {
        const err = new Error(`Reminder setting "${key}" must be a boolean.`);
        err.statusCode = 400;
        throw err;
      }
      updates[`reminderPreferences.${key}`] = payload[key];
    }
  }

  const intRules = [
    { key: 'preDueDays', min: 1, max: 30, label: 'Pre-due days' },
    { key: 'overdueIntervalDays', min: 1, max: 30, label: 'Overdue interval days' },
    { key: 'maxOverdueReminders', min: 1, max: 10, label: 'Maximum overdue reminders' },
  ];

  for (const rule of intRules) {
    if (payload[rule.key] !== undefined) {
      const num = Number(payload[rule.key]);
      if (!Number.isInteger(num) || num < rule.min || num > rule.max) {
        const err = new Error(`${rule.label} must be an integer between ${rule.min} and ${rule.max}.`);
        err.statusCode = 400;
        throw err;
      }
      updates[`reminderPreferences.${rule.key}`] = num;
    }
  }

  const updated = await FirmSettings.findOneAndUpdate(
    { firmId },
    {
      $set: {
        ...updates,
        updatedBy: user.id,
      },
      $setOnInsert: { firmId },
    },
    { upsert: true, new: true }
  ).lean();

  const nextPrefs = {
    ...DEFAULT_REMINDER_PREFERENCES,
    ...(updated?.reminderPreferences || {}),
  };

  await logAuthActivity({
    user,
    action:
      current.enabled !== nextPrefs.enabled
        ? nextPrefs.enabled
          ? 'Enabled automatic document request reminders'
          : 'Disabled automatic document request reminders'
        : 'Updated document request reminder schedule',
    actionType: 'REMINDER_SETTINGS_UPDATED',
    details: `enabled=${nextPrefs.enabled}, preDue=${nextPrefs.preDueDays}d, interval=${nextPrefs.overdueIntervalDays}d, max=${nextPrefs.maxOverdueReminders}`,
  });

  return nextPrefs;
}

function mapReminderTypeToNotificationType(reminderType) {
  switch (reminderType) {
    case 'UPCOMING':
      return 'DOCUMENT_REQUEST_DUE_SOON';
    case 'DUE_TODAY':
      return 'DOCUMENT_REQUEST_DUE_TODAY';
    case 'OVERDUE':
      return 'DOCUMENT_REQUEST_OVERDUE';
    case 'MANUAL':
    default:
      return 'DOCUMENT_REQUEST_MANUAL_REMINDER';
  }
}

function buildInAppReminderContent(reminderType, request) {
  const dueStr = request.dueDate
    ? new Date(request.dueDate).toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        timeZone: 'Asia/Kolkata',
      })
    : '';
  switch (reminderType) {
    case 'UPCOMING':
      return {
        title: 'Upcoming Document Due',
        message: `Reminder: "${request.title}" is due on ${dueStr}. Please upload it in your portal.`,
      };
    case 'DUE_TODAY':
      return {
        title: 'Document Due Today',
        message: `Action required today: "${request.title}" is due on ${dueStr}.`,
      };
    case 'OVERDUE':
      return {
        title: 'Overdue Document Reminder',
        message: `"${request.title}" was due on ${dueStr}. Please upload it as soon as possible.`,
      };
    case 'MANUAL':
    default:
      return {
        title: 'Reminder from Your CA Firm',
        message: `Your CA firm sent a reminder to upload "${request.title}"${dueStr ? ` (due ${dueStr})` : ''}.`,
      };
  }
}

/**
 * Atomically claims a reminder record and executes enabled delivery channels
 * without duplicating already-succeeded channels on retry.
 */
export async function claimAndDeliverReminder({
  reminderSpec,
  request,
  prefs,
  actorUser = null,
  emailTransport = null,
}) {
  const {
    firmId,
    documentRequestId,
    clientId,
    reminderType,
    sequenceNumber,
    scheduledFor,
    idempotencyKey,
    initiatedBy = null,
  } = reminderSpec;

  await DocumentRequestReminder.updateOne(
    { idempotencyKey },
    {
      $setOnInsert: {
        firmId,
        documentRequestId,
        clientId,
        reminderType,
        sequenceNumber,
        scheduledFor,
        deliveryStatus: 'PENDING',
        emailStatus: prefs.emailEnabled ? 'PENDING' : 'DISABLED',
        inAppStatus: prefs.inAppEnabled ? 'PENDING' : 'DISABLED',
        initiatedBy,
        idempotencyKey,
      },
    },
    { upsert: true }
  );

  const now = new Date();
  const staleCutoff = new Date(now.getTime() - STALE_LOCK_MS);
  const claimed = await DocumentRequestReminder.findOneAndUpdate(
    {
      idempotencyKey,
      $or: [
        { deliveryStatus: { $in: ['PENDING', 'FAILED', 'PARTIAL'] } },
        { deliveryStatus: 'PROCESSING', processingStartedAt: { $lt: staleCutoff } },
      ],
    },
    {
      $set: {
        deliveryStatus: 'PROCESSING',
        processingStartedAt: now,
      },
      $inc: { attemptCount: 1 },
    },
    { new: true }
  );

  if (!claimed) {
    const existing = await DocumentRequestReminder.findOne({ idempotencyKey }).lean();
    return { skipped: true, reminder: existing ? toReminderDTO(existing) : null };
  }

  const [firmSettings, client, portalUser] = await Promise.all([
    FirmSettings.findOne({ firmId }).select('firmProfile.firmName').lean(),
    Client.findOne({ _id: clientId, firmId, isDeleted: false, status: 'ACTIVE' })
      .select('_id fullName email')
      .lean(),
    User.findOne({
      firmId,
      clientId,
      role: 'CLIENT',
    })
      .select('_id name email status accountStatus')
      .lean(),
  ]);

  if (!client || portalUser?.accountStatus === 'DISABLED') {
    claimed.deliveryStatus = 'SKIPPED';
    claimed.emailStatus = 'SKIPPED';
    claimed.inAppStatus = 'SKIPPED';
    claimed.errorDetails = !client
      ? 'Client record is inactive or unavailable.'
      : 'Client portal account is disabled.';
    await claimed.save();
    return { skipped: true, reminder: toReminderDTO(claimed) };
  }

  const isActivePortalUser =
    Boolean(portalUser) &&
    portalUser.status === 'ACTIVE' &&
    portalUser.accountStatus === 'ACTIVE';

  const recipientEmail = (isActivePortalUser ? portalUser.email : client.email) || client.email || '';
  const recipientName = (isActivePortalUser ? portalUser.name : client.fullName) || client.fullName || 'Client';

  const firmName = firmSettings?.firmProfile?.firmName || process.env.SMTP_FROM_NAME || 'Taxora';
  const notifType = mapReminderTypeToNotificationType(reminderType);
  let errorDetails = '';

  // 1. In-App Notification Channel (requires active portal user; idempotent via eventKey)
  if (!prefs.inAppEnabled) {
    if (claimed.inAppStatus !== 'SENT') claimed.inAppStatus = 'DISABLED';
  } else if (!isActivePortalUser) {
    if (claimed.inAppStatus !== 'SENT') claimed.inAppStatus = 'SKIPPED';
  } else if (claimed.inAppStatus !== 'SENT') {
    try {
      const inAppEventKey = `rem_inapp:${idempotencyKey}`;
      const { title, message } = buildInAppReminderContent(reminderType, request);
      await Notification.updateOne(
        { eventKey: inAppEventKey },
        {
          $setOnInsert: {
            firmId,
            recipientUserId: portalUser._id,
            clientId: client._id,
            type: notifType,
            title,
            message,
            relatedRequestId: request._id,
            documentTitle: request.title,
            documentCategory: request.category,
            financialYear: request.financialYear || '',
            eventKey: inAppEventKey,
            emailStatus: 'DISABLED',
          },
        },
        { upsert: true }
      );
      claimed.inAppStatus = 'SENT';
    } catch (inAppErr) {
      claimed.inAppStatus = 'FAILED';
      errorDetails = String(inAppErr.message || 'In-app notification failed').slice(0, 300);
    }
  }

  // 2. Email Channel (skip if already SENT)
  let emailMessageId = null;
  if (!prefs.emailEnabled) {
    if (claimed.emailStatus !== 'SENT') claimed.emailStatus = 'DISABLED';
  } else if (!recipientEmail) {
    claimed.emailStatus = 'FAILED';
    errorDetails = 'Client has no email address configured.';
  } else if (claimed.emailStatus !== 'SENT') {
    if (!emailTransport && !isSmtpConfigured()) {
      claimed.emailStatus = 'NOT_CONFIGURED';
      errorDetails = 'SMTP is not configured.';
    } else {
      const dueStr = request.dueDate
        ? new Date(request.dueDate).toLocaleDateString('en-IN', {
            day: 'numeric',
            month: 'short',
            year: 'numeric',
            timeZone: 'Asia/Kolkata',
          })
        : '';
      try {
        const sendRes = await sendDocumentRequestNotificationEmail(
          {
            to: recipientEmail,
            recipientName,
            eventType: notifType,
            requestTitle: request.title,
            requestRefId: request.requestId,
            financialYear: request.financialYear || '',
            assessmentYear: request.assessmentYear || '',
            dueDate: dueStr,
            instructions: request.description || '',
            portalUrl: `${getFrontendOrigin()}/client/document-requests`,
            firmName,
          },
          emailTransport ? { transporter: emailTransport } : {}
        );
        emailMessageId = sendRes?.messageId || null;
        claimed.emailStatus = 'SENT';
        errorDetails = '';
      } catch (mailErr) {
        const safeErr = mapSmtpError(mailErr);
        logEmailDiagnostic({
          eventType: notifType,
          to: recipientEmail,
          serviceFn: 'sendDocumentRequestNotificationEmail',
          status: 'FAILED',
          errorCode: safeErr.code,
          errorMessage: safeErr.message,
        });
        claimed.emailStatus = 'FAILED';
        errorDetails = `${safeErr.code}: ${safeErr.message}`.slice(0, 300);
      }
    }
  }

  // Compute overall deliveryStatus
  const emailOk = !prefs.emailEnabled || claimed.emailStatus === 'SENT';
  const inAppOk =
    !prefs.inAppEnabled || !isActivePortalUser || claimed.inAppStatus === 'SENT';
  const anyOk =
    (prefs.emailEnabled && claimed.emailStatus === 'SENT') ||
    (prefs.inAppEnabled && isActivePortalUser && claimed.inAppStatus === 'SENT');

  if (!prefs.emailEnabled && !prefs.inAppEnabled) {
    claimed.deliveryStatus = 'SKIPPED';
  } else if (emailOk && inAppOk) {
    claimed.deliveryStatus = 'SENT';
    claimed.sentAt = new Date();
  } else if (anyOk) {
    claimed.deliveryStatus = 'PARTIAL';
    claimed.sentAt = claimed.sentAt || new Date();
  } else {
    claimed.deliveryStatus = 'FAILED';
  }

  claimed.errorDetails = errorDetails;
  await claimed.save();

  const logActor = actorUser || {
    id: request.requestedBy || portalUser?._id || client._id,
    name: 'Taxora Reminder Scheduler',
    email: '',
    role: 'SYSTEM',
  };

  if (claimed.deliveryStatus === 'FAILED' || claimed.deliveryStatus === 'PARTIAL') {
    await logRequestActivity({
      firmId,
      user: logActor,
      action: `${reminderType === 'MANUAL' ? 'Manual' : 'Automatic'} reminder delivery issue (${claimed.deliveryStatus})`,
      actionType: 'REMINDER_DELIVERY_FAILED',
      client,
      request,
      details: `${request.requestId} · ${reminderType} #${sequenceNumber} · ${errorDetails}`,
    });
  } else if (claimed.deliveryStatus === 'SENT') {
    await logRequestActivity({
      firmId,
      user: logActor,
      action:
        reminderType === 'MANUAL'
          ? 'Sent manual document request reminder'
          : 'Sent automatic document request reminder',
      actionType: reminderType === 'MANUAL' ? 'MANUAL_REMINDER_SENT' : 'AUTO_REMINDER_SENT',
      client,
      request,
      details: `${request.requestId} · ${reminderType} #${sequenceNumber}`,
    });
  }

  return { skipped: false, reminder: { ...toReminderDTO(claimed), emailMessageId } };
}

export function evaluateRequestReminderEligibility(request, prefs, referenceDate = new Date()) {
  if (!prefs?.enabled) return null;
  if (!request || !request.dueDate) return null;
  if (!ELIGIBLE_CLIENT_ACTION_STATUSES.includes(request.status)) return null;

  const diffDays = computeIstDayDiff(request.dueDate, referenceDate);
  const dueParts = getIstDayParts(request.dueDate);
  const refParts = getIstDayParts(referenceDate);

  if (diffDays > 0 && diffDays === prefs.preDueDays) {
    return {
      reminderType: 'UPCOMING',
      sequenceNumber: 1,
      scheduledFor: refParts.dayStartUtc,
      idempotencyKey: `auto:${request._id}:UPCOMING:${dueParts.dayKey}`,
    };
  }

  if (diffDays === 0 && prefs.dueDateReminderEnabled) {
    return {
      reminderType: 'DUE_TODAY',
      sequenceNumber: 1,
      scheduledFor: refParts.dayStartUtc,
      idempotencyKey: `auto:${request._id}:DUE_TODAY:${dueParts.dayKey}`,
    };
  }

  if (diffDays < 0 && prefs.overdueRemindersEnabled) {
    const daysOverdue = Math.abs(diffDays);
    if (daysOverdue % prefs.overdueIntervalDays === 0) {
      const seq = Math.floor(daysOverdue / prefs.overdueIntervalDays);
      if (seq >= 1 && seq <= prefs.maxOverdueReminders) {
        return {
          reminderType: 'OVERDUE',
          sequenceNumber: seq,
          scheduledFor: refParts.dayStartUtc,
          idempotencyKey: `auto:${request._id}:OVERDUE:${seq}`,
        };
      }
    }
  }

  return null;
}

export async function runReminderCycle({
  firmId = null,
  referenceDate = new Date(),
  emailTransport = null,
} = {}) {
  const settingsFilter = { 'reminderPreferences.enabled': true };
  if (firmId) settingsFilter.firmId = firmId;

  const candidateFirms = await FirmSettings.find(settingsFilter)
    .select('firmId reminderPreferences')
    .lean();

  const candidateFirmIds = candidateFirms.map((f) => f.firmId).filter(Boolean);
  const activeFirms = candidateFirmIds.length
    ? await Firm.find({
        _id: { $in: candidateFirmIds },
        status: { $in: ['ACTIVE', 'TRIAL'] },
      })
        .select('_id')
        .lean()
    : [];
  const activeFirmSet = new Set(activeFirms.map((f) => f._id.toString()));
  const enabledFirms = candidateFirms.filter((f) =>
    activeFirmSet.has(f.firmId?.toString())
  );

  const stats = {
    firmsChecked: enabledFirms.length,
    processed: 0,
    sent: 0,
    partial: 0,
    failed: 0,
    skipped: 0,
  };

  for (const firmSettings of enabledFirms) {
    const prefs = {
      ...DEFAULT_REMINDER_PREFERENCES,
      ...(firmSettings.reminderPreferences || {}),
    };

    await syncOverdueRequests({ firmId: firmSettings.firmId });

    const requests = await DocumentRequest.find({
      firmId: firmSettings.firmId,
      status: { $in: ELIGIBLE_CLIENT_ACTION_STATUSES },
      dueDate: { $ne: null },
    }).lean();

    for (const req of requests) {
      const spec = evaluateRequestReminderEligibility(req, prefs, referenceDate);
      if (spec) {
        stats.processed += 1;
        const res = await claimAndDeliverReminder({
          reminderSpec: {
            firmId: firmSettings.firmId,
            documentRequestId: req._id,
            clientId: req.clientId,
            ...spec,
          },
          request: req,
          prefs,
          emailTransport,
        });
        if (res.skipped) stats.skipped += 1;
        else if (res.reminder?.deliveryStatus === 'SENT') stats.sent += 1;
        else if (res.reminder?.deliveryStatus === 'PARTIAL') stats.partial += 1;
        else if (res.reminder?.deliveryStatus === 'FAILED') stats.failed += 1;
      }

      // Retry any previously FAILED or PARTIAL automatic reminders for this still-eligible request
      const retryables = await DocumentRequestReminder.find({
        firmId: firmSettings.firmId,
        documentRequestId: req._id,
        reminderType: { $in: ['UPCOMING', 'DUE_TODAY', 'OVERDUE'] },
        deliveryStatus: { $in: ['FAILED', 'PARTIAL'] },
        attemptCount: { $lt: 5 },
      }).lean();

      for (const retryItem of retryables) {
        if (spec && spec.idempotencyKey === retryItem.idempotencyKey) continue;
        stats.processed += 1;
        const res = await claimAndDeliverReminder({
          reminderSpec: {
            firmId: firmSettings.firmId,
            documentRequestId: req._id,
            clientId: req.clientId,
            reminderType: retryItem.reminderType,
            sequenceNumber: retryItem.sequenceNumber,
            scheduledFor: retryItem.scheduledFor,
            idempotencyKey: retryItem.idempotencyKey,
          },
          request: req,
          prefs,
          emailTransport,
        });
        if (res.skipped) stats.skipped += 1;
        else if (res.reminder?.deliveryStatus === 'SENT') stats.sent += 1;
        else if (res.reminder?.deliveryStatus === 'PARTIAL') stats.partial += 1;
        else if (res.reminder?.deliveryStatus === 'FAILED') stats.failed += 1;
      }
    }
  }

  return stats;
}

export async function sendManualReminder({ user, requestId, emailTransport = null }) {
  if (!mongoose.Types.ObjectId.isValid(requestId)) {
    const err = new Error('Invalid request ID.');
    err.statusCode = 400;
    throw err;
  }

  const reqDoc = await DocumentRequest.findOne({
    _id: requestId,
    firmId: user.firmId,
  }).lean();

  if (!reqDoc) {
    const err = new Error('Document request not found.');
    err.statusCode = 404;
    throw err;
  }

  if (reqDoc.status === 'APPROVED' || reqDoc.status === 'CANCELLED') {
    const err = new Error(
      `Cannot send a reminder for a request that is already ${reqDoc.status.toLowerCase()}.`
    );
    err.statusCode = 400;
    throw err;
  }

  // Prevent accidental double-click duplicates within 60 seconds
  const oneMinuteAgo = new Date(Date.now() - 60 * 1000);
  const recentManual = await DocumentRequestReminder.findOne({
    firmId: user.firmId,
    documentRequestId: reqDoc._id,
    reminderType: 'MANUAL',
    createdAt: { $gte: oneMinuteAgo },
  }).lean();

  if (recentManual) {
    const err = new Error(
      'A manual reminder was just sent for this request. Please wait a minute before sending another.'
    );
    err.statusCode = 429;
    throw err;
  }

  const prefs = await getFirmReminderPreferences(user.firmId);
  const manualSeq =
    (await DocumentRequestReminder.countDocuments({
      firmId: user.firmId,
      documentRequestId: reqDoc._id,
      reminderType: 'MANUAL',
    })) + 1;

  const minuteBucket = Math.floor(Date.now() / 60000);
  const result = await claimAndDeliverReminder({
    reminderSpec: {
      firmId: user.firmId,
      documentRequestId: reqDoc._id,
      clientId: reqDoc.clientId,
      reminderType: 'MANUAL',
      sequenceNumber: manualSeq,
      scheduledFor: new Date(),
      idempotencyKey: `manual:${reqDoc._id}:${minuteBucket}`,
      initiatedBy: user.id,
    },
    request: reqDoc,
    prefs,
    actorUser: user,
    emailTransport,
  });

  return result.reminder;
}

export async function getRequestReminderHistory({ firmId, requestId }) {
  if (!mongoose.Types.ObjectId.isValid(requestId)) {
    const err = new Error('Invalid request ID.');
    err.statusCode = 400;
    throw err;
  }

  const reqDoc = await DocumentRequest.findOne({ _id: requestId, firmId }).select('_id').lean();
  if (!reqDoc) {
    const err = new Error('Document request not found.');
    err.statusCode = 404;
    throw err;
  }

  const items = await DocumentRequestReminder.find({
    firmId,
    documentRequestId: reqDoc._id,
  })
    .populate('initiatedBy', 'name')
    .sort({ createdAt: -1 })
    .lean();

  return items.map(toReminderDTO);
}

export async function getAdminReminderSummary({ firmId }) {
  const firmObjId = new mongoose.Types.ObjectId(firmId);
  const todayStart = getIstDayParts(new Date()).dayStartUtc;
  const next7Days = new Date(todayStart.getTime() + 7 * DAY_MS);

  const [upcomingCount, overdueCount, sentReqIds] = await Promise.all([
    DocumentRequest.countDocuments({
      firmId: firmObjId,
      status: { $in: ['PENDING', 'REVISION_REQUESTED'] },
      dueDate: { $gte: todayStart, $lte: next7Days },
    }),
    DocumentRequest.countDocuments({
      firmId: firmObjId,
      status: 'OVERDUE',
    }),
    DocumentRequestReminder.distinct('documentRequestId', {
      firmId: firmObjId,
      deliveryStatus: { $in: ['SENT', 'PARTIAL'] },
    }),
  ]);

  return {
    upcomingRequests: upcomingCount,
    overdueRequests: overdueCount,
    requestsWithRemindersSent: sentReqIds.length,
  };
}
