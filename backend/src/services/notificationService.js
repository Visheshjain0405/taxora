import mongoose from 'mongoose';
import { Notification, NOTIFICATION_TYPES } from '../models/Notification.js';
import { FirmSettings, DEFAULT_NOTIFICATION_PREFERENCES } from '../models/FirmSettings.js';
import { User } from '../models/User.js';
import { Client } from '../models/Client.js';
import {
  isSmtpConfigured,
  logEmailDiagnostic,
  mapSmtpError,
  sendDocumentArchivedNotificationEmail,
  sendDocumentRequestNotificationEmail,
  sendDocumentRestoredNotificationEmail,
  sendDocumentUpdatedNotificationEmail,
  sendNewDocumentNotificationEmail,
} from './emailService.js';

const PREFERENCE_KEY_BY_TYPE = {
  DOCUMENT_UPLOADED: 'emailOnDocumentUploaded',
  DOCUMENT_UPDATED: 'emailOnDocumentUpdated',
  DOCUMENT_ARCHIVED: 'emailOnDocumentArchived',
  DOCUMENT_RESTORED: 'emailOnDocumentRestored',
};

const EMAIL_SENDER_BY_TYPE = {
  DOCUMENT_UPLOADED: sendNewDocumentNotificationEmail,
  DOCUMENT_UPDATED: sendDocumentUpdatedNotificationEmail,
  DOCUMENT_ARCHIVED: sendDocumentArchivedNotificationEmail,
  DOCUMENT_RESTORED: sendDocumentRestoredNotificationEmail,
};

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

function toNotificationDTO(doc) {
  return {
    id: doc._id.toString(),
    type: doc.type,
    title: doc.title,
    message: doc.message,
    relatedDocumentId: doc.relatedDocumentId ? doc.relatedDocumentId.toString() : null,
    relatedRequestId: doc.relatedRequestId ? doc.relatedRequestId.toString() : null,
    documentTitle: doc.documentTitle || '',
    documentCategory: doc.documentCategory || '',
    financialYear: doc.financialYear || '',
    isRead: Boolean(doc.isRead),
    readAt: doc.readAt || null,
    createdAt: doc.createdAt,
  };
}

export async function getFirmNotificationPreferences(firmId) {
  const settings = await FirmSettings.findOne({ firmId }).lean();
  return {
    ...DEFAULT_NOTIFICATION_PREFERENCES,
    ...(settings?.notificationPreferences || {}),
  };
}

export async function updateFirmNotificationPreferences({ firmId, userId, preferences = {} }) {
  const allowedKeys = Object.keys(DEFAULT_NOTIFICATION_PREFERENCES);
  const updateFields = {};

  for (const key of allowedKeys) {
    if (preferences[key] !== undefined) {
      if (typeof preferences[key] !== 'boolean') {
        const err = new Error(`Preference "${key}" must be a boolean.`);
        err.statusCode = 400;
        throw err;
      }
      updateFields[`notificationPreferences.${key}`] = preferences[key];
    }
  }

  const updated = await FirmSettings.findOneAndUpdate(
    { firmId },
    {
      $set: {
        ...updateFields,
        updatedBy: userId,
      },
      $setOnInsert: { firmId },
    },
    { upsert: true, new: true }
  ).lean();

  return {
    ...DEFAULT_NOTIFICATION_PREFERENCES,
    ...(updated?.notificationPreferences || {}),
  };
}

async function resolveActiveClientPortalRecipient({ firmId, clientId }) {
  const client = await Client.findOne({
    _id: clientId,
    firmId,
    isDeleted: false,
    status: 'ACTIVE',
  })
    .select('_id fullName email')
    .lean();

  if (!client) return null;

  const portalUser = await User.findOne({
    firmId,
    clientId: client._id,
    role: 'CLIENT',
    status: 'ACTIVE',
    accountStatus: 'ACTIVE',
  })
    .select('_id name email')
    .lean();

  if (!portalUser) return null;

  return { client, portalUser };
}

export async function createNotification({
  firmId,
  clientId,
  type,
  title,
  message,
  document = null,
  eventKey = null,
  emailTransport = null,
}) {
  if (!NOTIFICATION_TYPES.includes(type)) {
    throw new Error(`Unsupported notification type: ${type}`);
  }

  const recipient = await resolveActiveClientPortalRecipient({ firmId, clientId });
  if (!recipient) {
    return null;
  }

  const { client, portalUser } = recipient;

  if (eventKey) {
    const existing = await Notification.findOne({ firmId, eventKey }).lean();
    if (existing) {
      return toNotificationDTO(existing);
    }
  }

  let notification;
  try {
    notification = await Notification.create({
      firmId,
      recipientUserId: portalUser._id,
      clientId: client._id,
      type,
      title,
      message,
      relatedDocumentId: document?._id || document?.id || null,
      documentTitle: document?.title || '',
      documentCategory: document?.category || '',
      financialYear: document?.financialYear || '',
      eventKey: eventKey || null,
      emailStatus: 'PENDING',
    });
  } catch (err) {
    // Handle concurrent duplicate eventKey gracefully
    if (err?.code === 11000 && eventKey) {
      const existing = await Notification.findOne({ firmId, eventKey }).lean();
      return existing ? toNotificationDTO(existing) : null;
    }
    throw err;
  }

  const preferences = await getFirmNotificationPreferences(firmId);
  const prefKey = PREFERENCE_KEY_BY_TYPE[type];
  const emailEnabled = preferences[prefKey] !== false;

  if (!emailEnabled) {
    notification.emailStatus = 'DISABLED';
    await notification.save();
    return toNotificationDTO(notification);
  }

  if (!emailTransport && !isSmtpConfigured()) {
    notification.emailStatus = 'NOT_CONFIGURED';
    await notification.save();
    return toNotificationDTO(notification);
  }

  const sendFn = EMAIL_SENDER_BY_TYPE[type];
  const portalUrl =
    type === 'DOCUMENT_ARCHIVED'
      ? ''
      : `${getFrontendOrigin()}/client/documents`;

  try {
    await sendFn(
      {
        to: portalUser.email,
        clientName: portalUser.name || client.fullName,
        documentTitle: document?.title || title,
        documentCategory: document?.category || '',
        financialYear: document?.financialYear || '',
        portalUrl,
      },
      emailTransport ? { transporter: emailTransport } : {}
    );
    notification.emailStatus = 'SENT';
    notification.emailSentAt = new Date();
    notification.emailError = '';
    await notification.save();
  } catch (err) {
    const safeError = mapSmtpError(err);
    notification.emailStatus = 'FAILED';
    notification.emailError = `${safeError.code}: ${safeError.message}`.slice(0, 300);
    await notification.save();
  }

  return toNotificationDTO(notification);
}

export async function notifyDocumentUploaded({ firmId, clientId, document, eventKey = null, emailTransport = null }) {
  try {
    const fyText = document.financialYear ? ` for FY ${document.financialYear}` : '';
    const catText = document.category ? `${document.category} ` : '';
    return await createNotification({
      firmId,
      clientId,
      type: 'DOCUMENT_UPLOADED',
      title: 'New Document Available',
      message: `A new ${catText}document "${document.title}"${fyText} has been uploaded to your Taxora account.`,
      document,
      eventKey,
      emailTransport,
    });
  } catch (err) {
    console.error('[Notification Error]', err?.message || 'Failed to notify document upload');
    return null;
  }
}

export async function notifyDocumentUpdated({ firmId, clientId, document, eventKey = null, emailTransport = null }) {
  try {
    return await createNotification({
      firmId,
      clientId,
      type: 'DOCUMENT_UPDATED',
      title: 'Document Updated',
      message: `Your document "${document.title}" has been updated by your CA firm.`,
      document,
      eventKey,
      emailTransport,
    });
  } catch (err) {
    console.error('[Notification Error]', err?.message || 'Failed to notify document update');
    return null;
  }
}

export async function notifyDocumentArchived({ firmId, clientId, document, eventKey = null, emailTransport = null }) {
  try {
    return await createNotification({
      firmId,
      clientId,
      type: 'DOCUMENT_ARCHIVED',
      title: 'Document Archived',
      message: `Your document "${document.title}" has been archived by your CA firm.`,
      document,
      eventKey,
      emailTransport,
    });
  } catch (err) {
    console.error('[Notification Error]', err?.message || 'Failed to notify document archive');
    return null;
  }
}

export async function notifyDocumentRestored({ firmId, clientId, document, eventKey = null, emailTransport = null }) {
  try {
    return await createNotification({
      firmId,
      clientId,
      type: 'DOCUMENT_RESTORED',
      title: 'Document Restored',
      message: `Your document "${document.title}" is available again in your Taxora account.`,
      document,
      eventKey,
      emailTransport,
    });
  } catch (err) {
    console.error('[Notification Error]', err?.message || 'Failed to notify document restore');
    return null;
  }
}

async function createRequestNotification({
  firmId,
  clientId,
  type,
  title,
  message,
  request,
  reason = '',
  eventKey = null,
  emailTransport = null,
  target = 'CLIENT',
}) {
  if (!NOTIFICATION_TYPES.includes(type)) {
    throw new Error(`Unsupported notification type: ${type}`);
  }

  const dueStr = request?.dueDate
    ? new Date(request.dueDate).toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
    : '';

  if (target === 'ADMIN') {
    const [admins, client] = await Promise.all([
      User.find({ firmId, role: 'ADMIN', status: 'ACTIVE' }).select('_id name email').lean(),
      Client.findOne({ _id: clientId, firmId, isDeleted: false }).select('_id fullName').lean(),
    ]);
    if (!admins.length || !client) return [];

    const results = [];
    for (const admin of admins) {
      const adminEventKey = eventKey ? `${eventKey}:admin:${admin._id}` : null;
      if (adminEventKey) {
        const existing = await Notification.findOne({ firmId, eventKey: adminEventKey }).lean();
        if (existing) {
          results.push(toNotificationDTO(existing));
          continue;
        }
      }

      let notification;
      try {
        notification = await Notification.create({
          firmId,
          recipientUserId: admin._id,
          clientId: client._id,
          type,
          title,
          message,
          relatedRequestId: request?._id || null,
          documentTitle: request?.title || '',
          documentCategory: request?.category || '',
          financialYear: request?.financialYear || '',
          eventKey: adminEventKey,
          emailStatus: 'PENDING',
        });
      } catch (err) {
        if (err?.code === 11000 && adminEventKey) {
          const existing = await Notification.findOne({ firmId, eventKey: adminEventKey }).lean();
          if (existing) results.push(toNotificationDTO(existing));
          continue;
        }
        throw err;
      }

      if (!emailTransport && !isSmtpConfigured()) {
        notification.emailStatus = 'NOT_CONFIGURED';
        await notification.save();
        results.push(toNotificationDTO(notification));
        continue;
      }

      try {
        await sendDocumentRequestNotificationEmail(
          {
            to: admin.email,
            recipientName: admin.name,
            clientName: client.fullName,
            eventType: type,
            requestTitle: request?.title || title,
            requestRefId: request?.requestId || '',
            financialYear: request?.financialYear || '',
            dueDate: dueStr,
            reason,
            portalUrl: `${getFrontendOrigin()}/admin/document-requests`,
          },
          emailTransport ? { transporter: emailTransport } : {}
        );
        notification.emailStatus = 'SENT';
        notification.emailSentAt = new Date();
        notification.emailError = '';
        await notification.save();
      } catch (err) {
        const safeError = mapSmtpError(err);
        notification.emailStatus = 'FAILED';
        notification.emailError = `${safeError.code}: ${safeError.message}`.slice(0, 300);
        await notification.save();
      }

      results.push(toNotificationDTO(notification));
    }
    return results;
  }

  const client = await Client.findOne({
    _id: clientId,
    firmId,
    isDeleted: false,
    status: 'ACTIVE',
  })
    .select('_id fullName email')
    .lean();

  if (!client) return null;

  const portalUser = await User.findOne({
    firmId,
    clientId: client._id,
    role: 'CLIENT',
  })
    .select('_id name email status accountStatus')
    .lean();

  // Respect explicitly disabled portal accounts
  if (portalUser?.accountStatus === 'DISABLED') return null;

  const isActivePortalUser =
    Boolean(portalUser) &&
    portalUser.status === 'ACTIVE' &&
    portalUser.accountStatus === 'ACTIVE';

  const recipientEmail = (isActivePortalUser ? portalUser.email : client.email) || client.email || '';
  const recipientName = (isActivePortalUser ? portalUser.name : client.fullName) || client.fullName || 'Client';

  let notification = null;
  if (isActivePortalUser) {
    if (eventKey) {
      const existing = await Notification.findOne({ firmId, eventKey }).lean();
      if (existing) return toNotificationDTO(existing);
    }

    try {
      notification = await Notification.create({
        firmId,
        recipientUserId: portalUser._id,
        clientId: client._id,
        type,
        title,
        message,
        relatedRequestId: request?._id || null,
        documentTitle: request?.title || '',
        documentCategory: request?.category || '',
        financialYear: request?.financialYear || '',
        eventKey: eventKey || null,
        emailStatus: 'PENDING',
      });
    } catch (err) {
      if (err?.code === 11000 && eventKey) {
        const existing = await Notification.findOne({ firmId, eventKey }).lean();
        return existing ? toNotificationDTO(existing) : null;
      }
      throw err;
    }
  }

  const [preferences, firmSettings] = await Promise.all([
    getFirmNotificationPreferences(firmId),
    FirmSettings.findOne({ firmId }).select('firmProfile.firmName').lean(),
  ]);
  const firmName = firmSettings?.firmProfile?.firmName || process.env.SMTP_FROM_NAME || 'Taxora';
  const emailEnabled = preferences.emailOnDocumentUploaded !== false;

  if (!emailEnabled) {
    if (notification) {
      notification.emailStatus = 'DISABLED';
      await notification.save();
    }
    return notification ? toNotificationDTO(notification) : null;
  }

  if (!emailTransport && !isSmtpConfigured()) {
    if (notification) {
      notification.emailStatus = 'NOT_CONFIGURED';
      await notification.save();
    }
    return notification ? toNotificationDTO(notification) : null;
  }

  if (!recipientEmail) {
    if (notification) {
      notification.emailStatus = 'FAILED';
      notification.emailError = 'Client has no email address.';
      await notification.save();
    }
    return notification ? toNotificationDTO(notification) : null;
  }

  const portalUrl =
    type === 'DOCUMENT_SUBMISSION_APPROVED'
      ? `${getFrontendOrigin()}/client/documents`
      : `${getFrontendOrigin()}/client/document-requests`;

  try {
    await sendDocumentRequestNotificationEmail(
      {
        to: recipientEmail,
        recipientName,
        eventType: type,
        requestTitle: request?.title || title,
        requestRefId: request?.requestId || '',
        financialYear: request?.financialYear || '',
        assessmentYear: request?.assessmentYear || '',
        dueDate: dueStr,
        instructions: request?.description || '',
        reason,
        portalUrl,
        firmName,
      },
      emailTransport ? { transporter: emailTransport } : {}
    );
    if (notification) {
      notification.emailStatus = 'SENT';
      notification.emailSentAt = new Date();
      notification.emailError = '';
      await notification.save();
    }
  } catch (err) {
    const safeError = mapSmtpError(err);
    logEmailDiagnostic({
      eventType: type,
      to: recipientEmail,
      serviceFn: 'sendDocumentRequestNotificationEmail',
      status: 'FAILED',
      errorCode: safeError.code,
      errorMessage: safeError.message,
    });
    if (notification) {
      notification.emailStatus = 'FAILED';
      notification.emailError = `${safeError.code}: ${safeError.message}`.slice(0, 300);
      await notification.save();
    }
  }

  return notification ? toNotificationDTO(notification) : null;
}

export async function notifyDocumentRequestCreated({ firmId, clientId, request, eventKey = null, emailTransport = null }) {
  try {
    return await createRequestNotification({
      firmId,
      clientId,
      type: 'DOCUMENT_REQUEST_CREATED',
      title: 'New Document Requested',
      message: `Your CA firm has requested "${request.title}". Please upload it before the due date.`,
      request,
      eventKey,
      emailTransport,
      target: 'CLIENT',
    });
  } catch (err) {
    console.error('[Notification Error]', err?.message || 'Failed to notify document request created');
    return null;
  }
}

export async function notifyDocumentRequestSubmitted({
  firmId,
  clientId,
  request,
  isResubmission = false,
  eventKey = null,
  emailTransport = null,
}) {
  try {
    const clientNotif = await createRequestNotification({
      firmId,
      clientId,
      type: 'DOCUMENT_REQUEST_SUBMITTED',
      title: isResubmission ? 'Corrected Document Submitted' : 'Submission Received',
      message: `Your file for "${request.title}" has been received and is pending CA review.`,
      request,
      eventKey: eventKey ? `${eventKey}:client` : null,
      emailTransport,
      target: 'CLIENT',
    });

    await createRequestNotification({
      firmId,
      clientId,
      type: 'DOCUMENT_REQUEST_SUBMITTED',
      title: isResubmission ? 'Corrected Document Uploaded' : 'New Client Submission',
      message: `Client uploaded a ${isResubmission ? 'corrected ' : ''}file for "${request.title}" (${request.requestId}).`,
      request,
      eventKey,
      emailTransport,
      target: 'ADMIN',
    });

    return clientNotif;
  } catch (err) {
    console.error('[Notification Error]', err?.message || 'Failed to notify document request submitted');
    return null;
  }
}

export async function notifyDocumentSubmissionApproved({ firmId, clientId, request, eventKey = null, emailTransport = null }) {
  try {
    return await createRequestNotification({
      firmId,
      clientId,
      type: 'DOCUMENT_SUBMISSION_APPROVED',
      title: 'Document Submission Approved',
      message: `Your submission for "${request.title}" has been approved and added to My Documents.`,
      request,
      eventKey,
      emailTransport,
      target: 'CLIENT',
    });
  } catch (err) {
    console.error('[Notification Error]', err?.message || 'Failed to notify submission approved');
    return null;
  }
}

export async function notifyDocumentSubmissionRejected({
  firmId,
  clientId,
  request,
  reason,
  eventKey = null,
  emailTransport = null,
}) {
  try {
    return await createRequestNotification({
      firmId,
      clientId,
      type: 'DOCUMENT_REVISION_REQUESTED',
      title: 'Corrected Document Requested',
      message: `Your submission for "${request.title}" requires revision: ${reason}`,
      request,
      reason,
      eventKey,
      emailTransport,
      target: 'CLIENT',
    });
  } catch (err) {
    console.error('[Notification Error]', err?.message || 'Failed to notify submission rejected');
    return null;
  }
}

export async function notifyDocumentRequestDueSoon({ firmId, clientId, request, eventKey = null, emailTransport = null }) {
  try {
    return await createRequestNotification({
      firmId,
      clientId,
      type: 'DOCUMENT_REQUEST_DUE_SOON',
      title: 'Document Request Due Soon',
      message: `Reminder: "${request.title}" is due soon.`,
      request,
      eventKey,
      emailTransport,
      target: 'CLIENT',
    });
  } catch (err) {
    console.error('[Notification Error]', err?.message || 'Failed to notify due soon');
    return null;
  }
}

export async function notifyDocumentRequestOverdue({ firmId, clientId, request, eventKey = null, emailTransport = null }) {
  try {
    const clientNotif = await createRequestNotification({
      firmId,
      clientId,
      type: 'DOCUMENT_REQUEST_OVERDUE',
      title: 'Document Request Overdue',
      message: `"${request.title}" has passed its due date. Please upload it as soon as possible.`,
      request,
      eventKey: eventKey ? `${eventKey}:client` : null,
      emailTransport,
      target: 'CLIENT',
    });

    await createRequestNotification({
      firmId,
      clientId,
      type: 'DOCUMENT_REQUEST_OVERDUE',
      title: 'Client Request Overdue',
      message: `Request "${request.title}" (${request.requestId}) has passed its due date.`,
      request,
      eventKey,
      emailTransport,
      target: 'ADMIN',
    });

    return clientNotif;
  } catch (err) {
    console.error('[Notification Error]', err?.message || 'Failed to notify overdue');
    return null;
  }
}

export async function getUserNotifications({
  firmId,
  recipientUserId,
  page = 1,
  limit = 20,
  status = 'all',
  type = '',
}) {
  const safePage = Math.max(1, Number.parseInt(page, 10) || 1);
  const safeLimit = Math.min(50, Math.max(1, Number.parseInt(limit, 10) || 20));
  const skip = (safePage - 1) * safeLimit;

  const filter = {
    firmId,
    recipientUserId,
  };

  if (status === 'unread') {
    filter.isRead = false;
  } else if (status === 'read') {
    filter.isRead = true;
  }

  if (type && NOTIFICATION_TYPES.includes(String(type).toUpperCase())) {
    filter.type = String(type).toUpperCase();
  }

  const [items, total, unreadCount] = await Promise.all([
    Notification.find(filter).sort({ createdAt: -1 }).skip(skip).limit(safeLimit).lean(),
    Notification.countDocuments(filter),
    Notification.countDocuments({ firmId, recipientUserId, isRead: false }),
  ]);

  return {
    notifications: items.map(toNotificationDTO),
    unreadCount,
    pagination: {
      page: safePage,
      limit: safeLimit,
      total,
      totalPages: Math.max(1, Math.ceil(total / safeLimit)),
    },
  };
}

export async function getUnreadNotificationCount({ firmId, recipientUserId }) {
  const unreadCount = await Notification.countDocuments({
    firmId,
    recipientUserId,
    isRead: false,
  });
  return { unreadCount };
}

export async function markNotificationAsRead({ firmId, recipientUserId, notificationId }) {
  if (!mongoose.Types.ObjectId.isValid(notificationId)) {
    const err = new Error('Notification not found.');
    err.statusCode = 404;
    throw err;
  }

  const updated = await Notification.findOneAndUpdate(
    {
      _id: notificationId,
      firmId,
      recipientUserId,
    },
    {
      $set: {
        isRead: true,
        readAt: new Date(),
      },
    },
    { new: true }
  ).lean();

  if (!updated) {
    const err = new Error('Notification not found.');
    err.statusCode = 404;
    throw err;
  }

  return toNotificationDTO(updated);
}

export async function markAllNotificationsAsRead({ firmId, recipientUserId }) {
  const result = await Notification.updateMany(
    {
      firmId,
      recipientUserId,
      isRead: false,
    },
    {
      $set: {
        isRead: true,
        readAt: new Date(),
      },
    }
  );

  return {
    updatedCount: result.modifiedCount || 0,
  };
}

export async function getAdminNotificationDeliveryLogs({ firmId, limit = 20 }) {
  const safeLimit = Math.min(50, Math.max(1, Number.parseInt(limit, 10) || 20));
  const items = await Notification.find({ firmId })
    .sort({ createdAt: -1 })
    .limit(safeLimit)
    .populate('clientId', 'clientId fullName')
    .select('type title documentTitle emailStatus emailSentAt emailError createdAt clientId')
    .lean();

  return items.map((item) => ({
    id: item._id.toString(),
    type: item.type,
    title: item.title,
    documentTitle: item.documentTitle || '',
    clientName: item.clientId?.fullName || 'Client',
    clientRefId: item.clientId?.clientId || '',
    emailStatus: item.emailStatus,
    emailSentAt: item.emailSentAt || null,
    emailError: item.emailError || '',
    createdAt: item.createdAt,
  }));
}
