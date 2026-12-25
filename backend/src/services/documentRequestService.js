import mongoose from 'mongoose';
import { Client } from '../models/Client.js';
import { Document, DOCUMENT_CATEGORIES } from '../models/Document.js';
import {
  DocumentRequest,
  DOCUMENT_REQUEST_PRIORITIES,
  DOCUMENT_REQUEST_STATUSES,
} from '../models/DocumentRequest.js';
import { DocumentRequestSubmission } from '../models/DocumentRequestSubmission.js';
import { DocumentRequestReminder } from '../models/DocumentRequestReminder.js';
import {
  ALLOWED_REQUEST_FILE_TYPES,
  DOCUMENT_REQUEST_TEMPLATE_GROUPS,
  findTemplateByKey,
} from '../constants/documentRequestTemplates.js';
import * as storageService from './storageService.js';
import { getMaxUploadSizeBytes, getPresignedUrlExpiry } from '../config/storage.js';
import { validateUploadedFile } from '../utils/fileValidation.js';
import { logDocumentActivity, logRequestActivity } from './activityService.js';
import {
  notifyDocumentRequestCreated,
  notifyDocumentRequestSubmitted,
  notifyDocumentSubmissionApproved,
  notifyDocumentSubmissionRejected,
} from './notificationService.js';

const PREVIEWABLE_EXTENSIONS = new Set(['pdf', 'jpg', 'jpeg', 'png']);

function assertValidObjectId(id, label = 'identifier') {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    const err = new Error(`Invalid ${label}.`);
    err.statusCode = 400;
    throw err;
  }
}

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Consistent start-of-today calculation in IST (+05:30) / configurable offset
 * so due dates set for today do not prematurely flip to OVERDUE mid-day.
 */
function getStartOfTodayBoundary() {
  const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
  const nowIst = new Date(Date.now() + IST_OFFSET_MS);
  const startIst = Date.UTC(nowIst.getUTCFullYear(), nowIst.getUTCMonth(), nowIst.getUTCDate());
  return new Date(startIst - IST_OFFSET_MS);
}

export async function syncOverdueRequests({ firmId, clientId = null } = {}) {
  const filter = {
    status: 'PENDING',
    dueDate: { $lt: getStartOfTodayBoundary() },
  };
  if (firmId) filter.firmId = firmId;
  if (clientId) filter.clientId = clientId;

  await DocumentRequest.updateMany(filter, {
    $set: { status: 'OVERDUE' },
  });
}

function toSubmissionDTO(sub) {
  const ext = (sub.fileType || '').toLowerCase();
  return {
    id: sub._id.toString(),
    requestId: sub.requestId?._id ? sub.requestId._id.toString() : sub.requestId?.toString(),
    originalFileName: sub.originalFileName,
    fileName: sub.sanitizedFileName,
    fileType: sub.fileType,
    contentType: sub.contentType,
    fileSize: sub.fileSize,
    status: sub.status,
    rejectionReason: sub.rejectionReason || '',
    reviewedAt: sub.reviewedAt || null,
    approvedDocumentId: sub.approvedDocumentId ? sub.approvedDocumentId.toString() : null,
    previewSupported: PREVIEWABLE_EXTENSIONS.has(ext),
    uploadedAt: sub.uploadedAt || sub.createdAt,
    createdAt: sub.createdAt,
  };
}

function toRequestDTO(reqDoc, submissions = null) {
  const clientObj =
    reqDoc.clientId && typeof reqDoc.clientId === 'object' && reqDoc.clientId._id
      ? {
          id: reqDoc.clientId._id.toString(),
          clientId: reqDoc.clientId.clientId,
          fullName: reqDoc.clientId.fullName,
          companyName: reqDoc.clientId.companyName || '',
          email: reqDoc.clientId.email || '',
        }
      : null;

  return {
    id: reqDoc._id.toString(),
    requestId: reqDoc.requestId,
    clientId: clientObj ? clientObj.id : reqDoc.clientId?.toString(),
    client: clientObj,
    templateKey: reqDoc.templateKey || 'CUSTOM',
    requestGroup: reqDoc.requestGroup || 'Custom',
    title: reqDoc.title,
    category: reqDoc.category,
    description: reqDoc.description || '',
    financialYear: reqDoc.financialYear || '',
    assessmentYear: reqDoc.assessmentYear || '',
    dueDate: reqDoc.dueDate,
    priority: reqDoc.priority || 'MEDIUM',
    status: reqDoc.status,
    allowMultipleFiles: Boolean(reqDoc.allowMultipleFiles),
    allowedFileTypes: reqDoc.allowedFileTypes || ['pdf', 'jpg', 'jpeg', 'png'],
    maxFileSizeMB: reqDoc.maxFileSizeMB || 10,
    submissionCount: reqDoc.submissionCount || 0,
    approvedAt: reqDoc.approvedAt || null,
    completedAt: reqDoc.completedAt || null,
    cancelledAt: reqDoc.cancelledAt || null,
    createdAt: reqDoc.createdAt,
    updatedAt: reqDoc.updatedAt,
    ...(submissions ? { submissions } : {}),
  };
}

export function getDocumentRequestTemplates() {
  return {
    groups: DOCUMENT_REQUEST_TEMPLATE_GROUPS,
    allowedFileTypes: ALLOWED_REQUEST_FILE_TYPES,
  };
}

export async function createDocumentRequest({ user, payload = {}, emailTransport = null }) {
  const {
    clientId,
    templateKey = 'CUSTOM',
    title,
    category,
    description = '',
    financialYear = '',
    assessmentYear = '',
    dueDate,
    priority = 'MEDIUM',
    allowMultipleFiles = false,
    allowedFileTypes = ['pdf', 'jpg', 'jpeg', 'png'],
    maxFileSizeMB = 10,
  } = payload;

  assertValidObjectId(clientId, 'client ID');

  const client = await Client.findOne({
    _id: clientId,
    firmId: user.firmId,
    isDeleted: false,
  });

  if (!client) {
    const err = new Error('Client not found.');
    err.statusCode = 404;
    throw err;
  }

  const template = templateKey && templateKey !== 'CUSTOM' ? findTemplateByKey(templateKey) : null;
  const resolvedTitle = String(title || template?.title || '').trim();
  const resolvedCategory = String(category || template?.category || '').trim().toUpperCase();

  if (!resolvedTitle || resolvedTitle.length < 2) {
    const err = new Error('Request title must be at least 2 characters.');
    err.statusCode = 400;
    throw err;
  }

  if (!DOCUMENT_CATEGORIES.includes(resolvedCategory)) {
    const err = new Error('Invalid document category.');
    err.statusCode = 400;
    throw err;
  }

  const parsedDueDate = new Date(dueDate);
  if (!dueDate || Number.isNaN(parsedDueDate.getTime())) {
    const err = new Error('A valid due date is required.');
    err.statusCode = 400;
    throw err;
  }

  const resolvedPriority = String(priority || 'MEDIUM').toUpperCase();
  if (!DOCUMENT_REQUEST_PRIORITIES.includes(resolvedPriority)) {
    const err = new Error('Invalid request priority.');
    err.statusCode = 400;
    throw err;
  }

  const normalizedTypes = Array.isArray(allowedFileTypes)
    ? [...new Set(allowedFileTypes.map((t) => String(t).toLowerCase().trim()).filter(Boolean))]
    : [];

  if (
    normalizedTypes.length === 0 ||
    !normalizedTypes.every((ext) => ALLOWED_REQUEST_FILE_TYPES.includes(ext))
  ) {
    const err = new Error('Allowed file formats contain unsupported or empty values.');
    err.statusCode = 400;
    throw err;
  }

  const sizeMb = Math.min(50, Math.max(1, Number(maxFileSizeMB) || 10));
  const initialStatus = parsedDueDate < getStartOfTodayBoundary() ? 'OVERDUE' : 'PENDING';

  const request = await DocumentRequest.create({
    firmId: user.firmId,
    clientId: client._id,
    requestedBy: user.id,
    templateKey: template ? template.key : 'CUSTOM',
    requestGroup: template ? template.group : 'Custom',
    title: resolvedTitle,
    category: resolvedCategory,
    description: String(description || template?.defaultDescription || '').trim(),
    financialYear: String(financialYear || '').trim(),
    assessmentYear: String(assessmentYear || '').trim(),
    dueDate: parsedDueDate,
    priority: resolvedPriority,
    status: initialStatus,
    allowMultipleFiles: Boolean(allowMultipleFiles),
    allowedFileTypes: normalizedTypes,
    maxFileSizeMB: sizeMb,
  });

  await logRequestActivity({
    firmId: user.firmId,
    user,
    action: 'Created document request',
    actionType: 'DOCUMENT_REQUEST_CREATED',
    client,
    request,
    details: `${request.requestId} · ${request.title}`,
  });

  await notifyDocumentRequestCreated({
    firmId: user.firmId,
    clientId: client._id,
    request,
    eventKey: `req_created:${request._id}`,
    emailTransport,
  });

  await request.populate('clientId', 'clientId fullName companyName email');
  return toRequestDTO(request);
}

export async function listAdminDocumentRequests({ user, query = {} }) {
  await syncOverdueRequests({ firmId: user.firmId });

  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, Number.parseInt(query.limit, 10) || 15));
  const skip = (page - 1) * limit;

  const filter = { firmId: user.firmId };

  if (query.status && DOCUMENT_REQUEST_STATUSES.includes(String(query.status).toUpperCase())) {
    filter.status = String(query.status).toUpperCase();
  }
  if (query.category && DOCUMENT_CATEGORIES.includes(String(query.category).toUpperCase())) {
    filter.category = String(query.category).toUpperCase();
  }
  if (query.financialYear) {
    filter.financialYear = String(query.financialYear).trim();
  }
  if (query.clientId && mongoose.Types.ObjectId.isValid(query.clientId)) {
    filter.clientId = new mongoose.Types.ObjectId(query.clientId);
  }
  if (query.dueFilter === 'overdue') {
    filter.status = 'OVERDUE';
  } else if (query.dueFilter === 'upcoming') {
    const start = getStartOfTodayBoundary();
    const next7Days = new Date(start.getTime() + 7 * 24 * 60 * 60 * 1000);
    filter.dueDate = { $gte: start, $lte: next7Days };
    filter.status = { $in: ['PENDING', 'REVISION_REQUESTED'] };
  }

  if (query.search && String(query.search).trim()) {
    const regex = new RegExp(escapeRegex(String(query.search).trim()), 'i');
    const matchingClients = await Client.find({
      firmId: user.firmId,
      isDeleted: false,
      $or: [{ fullName: regex }, { clientId: regex }, { companyName: regex }],
    })
      .select('_id')
      .lean();
    const clientIds = matchingClients.map((c) => c._id);
    filter.$or = [{ title: regex }, { requestId: regex }, { clientId: { $in: clientIds } }];
  }

  const firmObjId = new mongoose.Types.ObjectId(user.firmId);
  const [items, total, counts] = await Promise.all([
    DocumentRequest.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('clientId', 'clientId fullName companyName email')
      .lean(),
    DocumentRequest.countDocuments(filter),
    DocumentRequest.aggregate([
      { $match: { firmId: firmObjId } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
  ]);

  const byStatus = {};
  let totalAll = 0;
  for (const row of counts) {
    byStatus[row._id] = row.count;
    totalAll += row.count;
  }

  const reqIds = items.map((r) => r._id);
  const reminderAgg = reqIds.length
    ? await DocumentRequestReminder.aggregate([
        { $match: { firmId: firmObjId, documentRequestId: { $in: reqIds } } },
        { $sort: { createdAt: -1 } },
        {
          $group: {
            _id: '$documentRequestId',
            lastReminderAt: { $first: '$sentAt' },
            lastCreatedAt: { $first: '$createdAt' },
            lastReminderStatus: { $first: '$deliveryStatus' },
            reminderCount: { $sum: 1 },
          },
        },
      ])
    : [];

  const reminderMap = new Map();
  for (const row of reminderAgg) {
    reminderMap.set(row._id.toString(), {
      lastReminderAt: row.lastReminderAt || row.lastCreatedAt || null,
      lastReminderStatus: row.lastReminderStatus || null,
      reminderCount: row.reminderCount || 0,
    });
  }

  return {
    requests: items.map((r) => ({
      ...toRequestDTO(r),
      ...(reminderMap.get(r._id.toString()) || {
        lastReminderAt: null,
        lastReminderStatus: null,
        reminderCount: 0,
      }),
    })),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
    summary: {
      total: totalAll,
      pending: byStatus.PENDING || 0,
      submitted: byStatus.SUBMITTED || 0,
      underReview: byStatus.UNDER_REVIEW || 0,
      revisionRequested: byStatus.REVISION_REQUESTED || 0,
      approved: byStatus.APPROVED || 0,
      overdue: byStatus.OVERDUE || 0,
      cancelled: byStatus.CANCELLED || 0,
    },
  };
}

export async function getAdminDocumentRequestById({ user, requestId }) {
  assertValidObjectId(requestId, 'request ID');
  await syncOverdueRequests({ firmId: user.firmId });

  const reqDoc = await DocumentRequest.findOne({
    _id: requestId,
    firmId: user.firmId,
  })
    .populate('clientId', 'clientId fullName companyName email')
    .lean();

  if (!reqDoc) {
    const err = new Error('Document request not found.');
    err.statusCode = 404;
    throw err;
  }

  const subs = await DocumentRequestSubmission.find({
    requestId: reqDoc._id,
    firmId: user.firmId,
  })
    .sort({ createdAt: -1 })
    .lean();

  return toRequestDTO(reqDoc, subs.map(toSubmissionDTO));
}

export async function listRequestSubmissions({ user, requestId }) {
  assertValidObjectId(requestId, 'request ID');
  const reqDoc = await DocumentRequest.findOne({
    _id: requestId,
    firmId: user.firmId,
  })
    .select('_id')
    .lean();

  if (!reqDoc) {
    const err = new Error('Document request not found.');
    err.statusCode = 404;
    throw err;
  }

  const subs = await DocumentRequestSubmission.find({
    requestId: reqDoc._id,
    firmId: user.firmId,
  })
    .sort({ createdAt: -1 })
    .lean();

  return subs.map(toSubmissionDTO);
}

export async function cancelAdminDocumentRequest({ user, requestId }) {
  assertValidObjectId(requestId, 'request ID');
  const reqDoc = await DocumentRequest.findOne({
    _id: requestId,
    firmId: user.firmId,
  });

  if (!reqDoc) {
    const err = new Error('Document request not found.');
    err.statusCode = 404;
    throw err;
  }

  if (reqDoc.status === 'APPROVED' || reqDoc.status === 'CANCELLED') {
    const err = new Error(`Cannot cancel a request that is already ${reqDoc.status.toLowerCase()}.`);
    err.statusCode = 400;
    throw err;
  }

  reqDoc.status = 'CANCELLED';
  reqDoc.cancelledAt = new Date();
  await reqDoc.save();

  const client = await Client.findOne({ _id: reqDoc.clientId, firmId: user.firmId })
    .select('_id fullName')
    .lean();

  await logRequestActivity({
    firmId: user.firmId,
    user,
    action: 'Cancelled document request',
    actionType: 'DOCUMENT_REQUEST_CANCELLED',
    client,
    request: reqDoc,
    details: `${reqDoc.requestId} · ${reqDoc.title}`,
  });

  await reqDoc.populate('clientId', 'clientId fullName companyName email');
  return toRequestDTO(reqDoc);
}

export async function getAdminSubmissionAccess({
  user,
  requestId,
  submissionId,
  disposition = 'attachment',
  storage = storageService,
}) {
  assertValidObjectId(requestId, 'request ID');
  assertValidObjectId(submissionId, 'submission ID');

  const sub = await DocumentRequestSubmission.findOne({
    _id: submissionId,
    requestId,
    firmId: user.firmId,
  }).select('+storageKey');

  if (!sub) {
    const err = new Error('Submission not found.');
    err.statusCode = 404;
    throw err;
  }

  const ext = (sub.fileType || '').toLowerCase();
  if (disposition === 'inline' && !PREVIEWABLE_EXTENSIONS.has(ext)) {
    const err = new Error('Inline preview is supported only for PDF, JPG, JPEG, and PNG files.');
    err.statusCode = 400;
    throw err;
  }

  const signed = await storage.createDownloadUrl({
    storageKey: sub.storageKey,
    fileName: sub.sanitizedFileName,
    contentType: sub.contentType,
    expiresInSeconds: getPresignedUrlExpiry(),
    disposition,
    expectedFirmId: sub.firmId,
  });

  return {
    url: signed.downloadUrl,
    expiresIn: signed.expiresIn,
    fileName: sub.sanitizedFileName,
    contentType: sub.contentType,
    fileType: sub.fileType,
  };
}

export async function approveSubmission({
  user,
  requestId,
  submissionId,
  emailTransport = null,
}) {
  assertValidObjectId(requestId, 'request ID');
  assertValidObjectId(submissionId, 'submission ID');

  const reqDoc = await DocumentRequest.findOne({
    _id: requestId,
    firmId: user.firmId,
  });
  if (!reqDoc) {
    const err = new Error('Document request not found.');
    err.statusCode = 404;
    throw err;
  }
  if (reqDoc.status === 'CANCELLED') {
    const err = new Error('Cannot approve a submission for a cancelled request.');
    err.statusCode = 400;
    throw err;
  }

  const now = new Date();
  const claimedSub = await DocumentRequestSubmission.findOneAndUpdate(
    {
      _id: submissionId,
      requestId: reqDoc._id,
      firmId: user.firmId,
      status: { $in: ['SUBMITTED', 'UNDER_REVIEW'] },
      approvedDocumentId: null,
    },
    {
      $set: {
        status: 'APPROVED',
        reviewedBy: user.id,
        reviewedAt: now,
      },
    },
    { new: true }
  ).select('+storageKey');

  if (!claimedSub) {
    const existingSub = await DocumentRequestSubmission.findOne({
      _id: submissionId,
      requestId: reqDoc._id,
      firmId: user.firmId,
    }).lean();

    if (!existingSub) {
      const err = new Error('Submission not found.');
      err.statusCode = 404;
      throw err;
    }

    if (existingSub.status === 'APPROVED') {
      await reqDoc.populate('clientId', 'clientId fullName companyName email');
      return {
        request: toRequestDTO(reqDoc),
        submission: toSubmissionDTO(existingSub),
        documentId: existingSub.approvedDocumentId ? existingSub.approvedDocumentId.toString() : null,
        deduplicated: true,
      };
    }

    const err = new Error(`Cannot approve a ${existingSub.status.toLowerCase()} submission.`);
    err.statusCode = 400;
    throw err;
  }

  const client = await Client.findOne({
    _id: reqDoc.clientId,
    firmId: user.firmId,
    isDeleted: false,
  });

  if (!client) {
    await DocumentRequestSubmission.updateOne(
      { _id: claimedSub._id },
      { $set: { status: 'SUBMITTED', reviewedBy: null, reviewedAt: null } }
    );
    const err = new Error('Associated client not found.');
    err.statusCode = 404;
    throw err;
  }

  let createdDoc;
  try {
    // Create finalized Document reusing existing B2 storageKey (no duplicate upload)
    createdDoc = await Document.create({
      firmId: user.firmId,
      clientId: client._id,
      title: reqDoc.title,
      category: reqDoc.category,
      financialYear: reqDoc.financialYear || '',
      assessmentYear: reqDoc.assessmentYear || '',
      description: reqDoc.description || `Approved client submission (${reqDoc.requestId})`,
      storageProvider: claimedSub.storageProvider,
      storageKey: claimedSub.storageKey,
      fileName: claimedSub.sanitizedFileName,
      fileType: claimedSub.fileType,
      contentType: claimedSub.contentType,
      fileSize: claimedSub.fileSize,
      checksum: claimedSub.checksum,
      uploadedAt: claimedSub.uploadedAt || now,
      uploadStatus: 'UPLOADED',
      uploadedBy: user.id,
      status: 'ACTIVE',
    });
  } catch (docErr) {
    await DocumentRequestSubmission.updateOne(
      { _id: claimedSub._id },
      { $set: { status: 'SUBMITTED', reviewedBy: null, reviewedAt: null } }
    );
    throw docErr;
  }

  await Client.updateOne({ _id: client._id }, { $inc: { totalDocuments: 1 } });

  claimedSub.approvedDocumentId = createdDoc._id;
  await claimedSub.save();

  reqDoc.status = 'APPROVED';
  reqDoc.approvedAt = now;
  reqDoc.completedAt = now;
  await reqDoc.save();

  await logRequestActivity({
    firmId: user.firmId,
    user,
    action: 'Approved document submission',
    actionType: 'DOCUMENT_SUBMISSION_APPROVED',
    client,
    request: reqDoc,
    submissionId: claimedSub._id,
    details: `${reqDoc.requestId} · ${claimedSub.sanitizedFileName} -> ${createdDoc.documentId}`,
  });

  await logDocumentActivity({
    firmId: user.firmId,
    user,
    action: 'Published approved client submission to Documents',
    actionType: 'UPLOAD_DOCUMENT_FILE',
    document: createdDoc,
    client,
    details: `${createdDoc.documentId} · from ${reqDoc.requestId}`,
  });

  await notifyDocumentSubmissionApproved({
    firmId: user.firmId,
    clientId: client._id,
    request: reqDoc,
    eventKey: `sub_approved:${claimedSub._id}`,
    emailTransport,
  });

  await reqDoc.populate('clientId', 'clientId fullName companyName email');
  return {
    request: toRequestDTO(reqDoc),
    submission: toSubmissionDTO(claimedSub),
    documentId: createdDoc._id.toString(),
  };
}

export async function rejectSubmission({
  user,
  requestId,
  submissionId,
  reason,
  emailTransport = null,
}) {
  assertValidObjectId(requestId, 'request ID');
  assertValidObjectId(submissionId, 'submission ID');

  const trimmedReason = String(reason || '').trim();
  if (trimmedReason.length < 3) {
    const err = new Error('Rejection reason is required (minimum 3 characters).');
    err.statusCode = 400;
    throw err;
  }

  const reqDoc = await DocumentRequest.findOne({
    _id: requestId,
    firmId: user.firmId,
  });
  if (!reqDoc) {
    const err = new Error('Document request not found.');
    err.statusCode = 404;
    throw err;
  }
  if (reqDoc.status === 'APPROVED' || reqDoc.status === 'CANCELLED') {
    const err = new Error(`Cannot reject a submission on an ${reqDoc.status.toLowerCase()} request.`);
    err.statusCode = 400;
    throw err;
  }

  const sub = await DocumentRequestSubmission.findOne({
    _id: submissionId,
    requestId: reqDoc._id,
    firmId: user.firmId,
  });

  if (!sub) {
    const err = new Error('Submission not found.');
    err.statusCode = 404;
    throw err;
  }

  if (sub.status === 'APPROVED' || sub.status === 'SUPERSEDED') {
    const err = new Error(`Cannot reject a ${sub.status.toLowerCase()} submission.`);
    err.statusCode = 400;
    throw err;
  }

  sub.status = 'REJECTED';
  sub.rejectionReason = trimmedReason.slice(0, 500);
  sub.reviewedBy = user.id;
  sub.reviewedAt = new Date();
  await sub.save();

  reqDoc.status = 'REVISION_REQUESTED';
  await reqDoc.save();

  const client = await Client.findOne({ _id: reqDoc.clientId, firmId: user.firmId })
    .select('_id fullName')
    .lean();

  await logRequestActivity({
    firmId: user.firmId,
    user,
    action: 'Rejected document submission & requested revision',
    actionType: 'DOCUMENT_SUBMISSION_REJECTED',
    client,
    request: reqDoc,
    submissionId: sub._id,
    details: `${reqDoc.requestId} · ${trimmedReason}`,
  });

  await logRequestActivity({
    firmId: user.firmId,
    user,
    action: 'Requested corrected document',
    actionType: 'DOCUMENT_REVISION_REQUESTED',
    client,
    request: reqDoc,
    submissionId: sub._id,
    details: `${reqDoc.requestId} · ${reqDoc.title}`,
  });

  await notifyDocumentSubmissionRejected({
    firmId: user.firmId,
    clientId: reqDoc.clientId,
    request: reqDoc,
    reason: sub.rejectionReason,
    eventKey: `sub_rejected:${sub._id}`,
    emailTransport,
  });

  await reqDoc.populate('clientId', 'clientId fullName companyName email');
  return {
    request: toRequestDTO(reqDoc),
    submission: toSubmissionDTO(sub),
  };
}

// ---------------- CLIENT PORTAL OPERATIONS ----------------

async function resolveAuthenticatedClient(user) {
  if (!user || user.role !== 'CLIENT' || !user.clientId || !user.firmId) {
    const err = new Error('Client portal access denied.');
    err.statusCode = 403;
    throw err;
  }

  const client = await Client.findOne({
    _id: user.clientId,
    firmId: user.firmId,
    isDeleted: false,
  });

  if (!client || client.status !== 'ACTIVE') {
    const err = new Error('Your client account is inactive or unavailable.');
    err.statusCode = 403;
    throw err;
  }

  return client;
}

export async function listClientDocumentRequests({ user, query = {} }) {
  const client = await resolveAuthenticatedClient(user);
  await syncOverdueRequests({ firmId: client.firmId, clientId: client._id });

  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, Number.parseInt(query.limit, 10) || 15));
  const skip = (page - 1) * limit;

  const filter = {
    firmId: client.firmId,
    clientId: client._id,
  };

  if (query.status && DOCUMENT_REQUEST_STATUSES.includes(String(query.status).toUpperCase())) {
    filter.status = String(query.status).toUpperCase();
  }

  const [items, total, allForSummary] = await Promise.all([
    DocumentRequest.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    DocumentRequest.countDocuments(filter),
    DocumentRequest.find({ firmId: client.firmId, clientId: client._id })
      .select('status dueDate title requestId updatedAt')
      .sort({ updatedAt: -1 })
      .lean(),
  ]);

  const requestIds = items.map((r) => r._id);
  const subs = requestIds.length
    ? await DocumentRequestSubmission.find({
        requestId: { $in: requestIds },
        firmId: client.firmId,
        clientId: client._id,
      })
        .sort({ createdAt: -1 })
        .lean()
    : [];

  const subsByReq = new Map();
  for (const s of subs) {
    const key = s.requestId.toString();
    if (!subsByReq.has(key)) subsByReq.set(key, []);
    subsByReq.get(key).push(toSubmissionDTO(s));
  }

  const summary = {
    total: allForSummary.length,
    pending: 0,
    overdue: 0,
    submitted: 0,
    revisionRequested: 0,
    approved: 0,
    recentlySubmitted: [],
  };

  for (const r of allForSummary) {
    if (r.status === 'PENDING') summary.pending += 1;
    else if (r.status === 'OVERDUE') summary.overdue += 1;
    else if (r.status === 'SUBMITTED' || r.status === 'UNDER_REVIEW') {
      summary.submitted += 1;
      if (summary.recentlySubmitted.length < 3) {
        summary.recentlySubmitted.push({
          id: r._id.toString(),
          requestId: r.requestId,
          title: r.title,
          status: r.status,
          updatedAt: r.updatedAt,
        });
      }
    } else if (r.status === 'REVISION_REQUESTED') summary.revisionRequested += 1;
    else if (r.status === 'APPROVED') summary.approved += 1;
  }

  return {
    requests: items.map((r) => toRequestDTO(r, subsByReq.get(r._id.toString()) || [])),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
    summary,
  };
}

export async function getClientDocumentRequestById({ user, requestId }) {
  const client = await resolveAuthenticatedClient(user);
  assertValidObjectId(requestId, 'request ID');
  await syncOverdueRequests({ firmId: client.firmId, clientId: client._id });

  const reqDoc = await DocumentRequest.findOne({
    _id: requestId,
    firmId: client.firmId,
    clientId: client._id,
  }).lean();

  if (!reqDoc) {
    const err = new Error('Document request not found.');
    err.statusCode = 404;
    throw err;
  }

  const subs = await DocumentRequestSubmission.find({
    requestId: reqDoc._id,
    firmId: client.firmId,
    clientId: client._id,
  })
    .sort({ createdAt: -1 })
    .lean();

  return toRequestDTO(reqDoc, subs.map(toSubmissionDTO));
}

export async function submitRequestFile({
  user,
  requestId,
  file,
  storage = storageService,
  emailTransport = null,
}) {
  const client = await resolveAuthenticatedClient(user);
  assertValidObjectId(requestId, 'request ID');

  if (!file) {
    const err = new Error('Please select a file to upload.');
    err.statusCode = 400;
    throw err;
  }

  const reqDoc = await DocumentRequest.findOne({
    _id: requestId,
    firmId: client.firmId,
    clientId: client._id,
  });

  if (!reqDoc) {
    const err = new Error('Document request not found.');
    err.statusCode = 404;
    throw err;
  }

  if (reqDoc.status === 'CANCELLED' || reqDoc.status === 'APPROVED') {
    const err = new Error(
      `Submissions are closed because this request is ${reqDoc.status.toLowerCase()}.`
    );
    err.statusCode = 400;
    throw err;
  }

  const maxAllowedBytes = Math.min(
    (reqDoc.maxFileSizeMB || 10) * 1024 * 1024,
    getMaxUploadSizeBytes()
  );

  if (file.size > maxAllowedBytes) {
    const err = new Error(
      `File exceeds maximum allowed size of ${Math.round(maxAllowedBytes / (1024 * 1024))} MB.`
    );
    err.statusCode = 400;
    throw err;
  }

  const validated = await validateUploadedFile(file.path, file.originalname, file.size);

  if (
    Array.isArray(reqDoc.allowedFileTypes) &&
    reqDoc.allowedFileTypes.length > 0 &&
    !reqDoc.allowedFileTypes.includes(validated.extension)
  ) {
    const err = new Error(
      `File type .${validated.extension} is not permitted for this request. Allowed: ${reqDoc.allowedFileTypes.join(', ').toUpperCase()}.`
    );
    err.statusCode = 400;
    throw err;
  }

  // Idempotency check: if identical checksum already exists as an active submission, return it
  const duplicateActive = await DocumentRequestSubmission.findOne({
    requestId: reqDoc._id,
    firmId: client.firmId,
    clientId: client._id,
    checksum: validated.checksum,
    status: { $in: ['SUBMITTED', 'UNDER_REVIEW'] },
  }).lean();

  if (duplicateActive) {
    return {
      submission: toSubmissionDTO(duplicateActive),
      request: toRequestDTO(reqDoc),
      deduplicated: true,
    };
  }

  // Enforce single-file restriction when allowMultipleFiles is false
  if (!reqDoc.allowMultipleFiles) {
    const existingActive = await DocumentRequestSubmission.findOne({
      requestId: reqDoc._id,
      firmId: client.firmId,
      clientId: client._id,
      status: { $in: ['SUBMITTED', 'UNDER_REVIEW'] },
    }).lean();

    if (existingActive) {
      const err = new Error(
        'A file has already been submitted for this request and is awaiting CA review.'
      );
      err.statusCode = 409;
      throw err;
    }
  }

  const wasRevision = reqDoc.status === 'REVISION_REQUESTED';

  const uploadRes = await storage.uploadFile({
    filePath: file.path,
    contentType: validated.contentType,
    firmId: client.firmId.toString(),
    clientId: client._id.toString(),
    documentId: `req-${reqDoc._id.toString()}`,
    extension: validated.extension,
  });

  let submission;
  try {
    // Supersede any previously rejected submissions while preserving history
    await DocumentRequestSubmission.updateMany(
      {
        requestId: reqDoc._id,
        firmId: client.firmId,
        clientId: client._id,
        status: 'REJECTED',
      },
      { $set: { status: 'SUPERSEDED' } }
    );

    submission = await DocumentRequestSubmission.create({
      requestId: reqDoc._id,
      firmId: client.firmId,
      clientId: client._id,
      submittedBy: user.id,
      originalFileName: String(file.originalname || validated.sanitizedName).slice(0, 255),
      sanitizedFileName: validated.sanitizedName,
      fileType: validated.extension,
      contentType: validated.contentType,
      fileSize: file.size,
      checksum: validated.checksum,
      storageProvider: uploadRes.storageProvider,
      storageKey: uploadRes.storageKey,
      status: 'SUBMITTED',
      uploadedAt: new Date(),
    });

    reqDoc.status = 'SUBMITTED';
    reqDoc.submissionCount = (reqDoc.submissionCount || 0) + 1;
    await reqDoc.save();
  } catch (dbErr) {
    await storage.deleteFile(uploadRes.storageKey).catch(() => {});
    throw dbErr;
  }

  await logRequestActivity({
    firmId: client.firmId,
    user,
    action: wasRevision
      ? 'Uploaded corrected document submission'
      : 'Submitted requested document',
    actionType: 'DOCUMENT_REQUEST_SUBMITTED',
    client,
    request: reqDoc,
    submissionId: submission._id,
    details: `${reqDoc.requestId} · ${validated.sanitizedName} (${file.size} bytes)`,
  });

  await notifyDocumentRequestSubmitted({
    firmId: client.firmId,
    clientId: client._id,
    request: reqDoc,
    isResubmission: wasRevision,
    eventKey: `req_sub:${submission._id}`,
    emailTransport,
  });

  return {
    submission: toSubmissionDTO(submission),
    request: toRequestDTO(reqDoc),
  };
}

export async function getClientSubmissionAccess({
  user,
  requestId,
  submissionId,
  disposition = 'attachment',
  storage = storageService,
}) {
  const client = await resolveAuthenticatedClient(user);
  assertValidObjectId(requestId, 'request ID');
  assertValidObjectId(submissionId, 'submission ID');

  const sub = await DocumentRequestSubmission.findOne({
    _id: submissionId,
    requestId,
    firmId: client.firmId,
    clientId: client._id,
  }).select('+storageKey');

  if (!sub) {
    const err = new Error('Submission not found.');
    err.statusCode = 404;
    throw err;
  }

  const ext = (sub.fileType || '').toLowerCase();
  if (disposition === 'inline' && !PREVIEWABLE_EXTENSIONS.has(ext)) {
    const err = new Error('Inline preview is supported only for PDF, JPG, JPEG, and PNG files.');
    err.statusCode = 400;
    throw err;
  }

  const signed = await storage.createDownloadUrl({
    storageKey: sub.storageKey,
    fileName: sub.sanitizedFileName,
    contentType: sub.contentType,
    expiresInSeconds: getPresignedUrlExpiry(),
    disposition,
    expectedFirmId: sub.firmId,
  });

  return {
    url: signed.downloadUrl,
    expiresIn: signed.expiresIn,
    fileName: sub.sanitizedFileName,
    contentType: sub.contentType,
    fileType: sub.fileType,
  };
}
