import mongoose from 'mongoose';
import {
  Feedback,
  FEEDBACK_CATEGORIES,
  FEEDBACK_PRIORITIES,
  FEEDBACK_STATUSES,
} from '../models/Feedback.js';
import { ActivityLog } from '../models/ActivityLog.js';
import { parsePaginationParams } from './superAdminDashboardService.js';

function createHttpError(statusCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function assertValidObjectId(id, label = 'ID') {
  if (!id || !mongoose.Types.ObjectId.isValid(id)) {
    throw createHttpError(400, `Invalid ${label}`);
  }
}

export function toFirmFeedbackDTO(doc) {
  const submitter =
    doc.submittedBy && typeof doc.submittedBy === 'object' && doc.submittedBy._id
      ? {
          id: doc.submittedBy._id.toString(),
          name: doc.submittedBy.name || '',
        }
      : doc.submittedBy
        ? { id: doc.submittedBy.toString(), name: '' }
        : null;

  return {
    id: doc._id.toString(),
    title: doc.title,
    description: doc.description,
    category: doc.category,
    priority: doc.priority,
    status: doc.status,
    adminResponse: doc.adminResponse || '',
    respondedAt: doc.respondedAt || null,
    submittedBy: submitter,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

export function toSuperAdminFeedbackDTO(doc) {
  const firm =
    doc.firmId && typeof doc.firmId === 'object' && doc.firmId._id
      ? {
          id: doc.firmId._id.toString(),
          firmCode: doc.firmId.firmCode || '',
          firmName: doc.firmId.firmName || '',
          email: doc.firmId.email || '',
        }
      : doc.firmId
        ? { id: doc.firmId.toString(), firmCode: '', firmName: '', email: '' }
        : null;

  const submitter =
    doc.submittedBy && typeof doc.submittedBy === 'object' && doc.submittedBy._id
      ? {
          id: doc.submittedBy._id.toString(),
          name: doc.submittedBy.name || '',
          email: doc.submittedBy.email || '',
        }
      : doc.submittedBy
        ? { id: doc.submittedBy.toString(), name: '', email: '' }
        : null;

  return {
    id: doc._id.toString(),
    firm,
    submittedBy: submitter,
    title: doc.title,
    description: doc.description,
    category: doc.category,
    priority: doc.priority,
    status: doc.status,
    adminResponse: doc.adminResponse || '',
    internalNotes: doc.internalNotes || '',
    respondedAt: doc.respondedAt || null,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

async function logFeedbackEvent({ scope, firmId = null, user, action, actionType, metadata = {} }) {
  try {
    await ActivityLog.create({
      scope,
      firmId,
      userId: user?.id || null,
      userName: user?.name || (scope === 'PLATFORM' ? 'Super Admin' : 'Firm User'),
      userEmail: user?.email || '',
      userRole: user?.role || (scope === 'PLATFORM' ? 'SUPER_ADMIN' : 'ADMIN'),
      action,
      actionType,
      metadata,
    });
  } catch (err) {
    console.error('[FeedbackActivityLog Error]', err.message);
  }
}

export async function createFirmFeedback({ firmId, user, payload = {} }) {
  assertValidObjectId(firmId, 'Firm ID');

  const title = typeof payload.title === 'string' ? payload.title.trim() : '';
  if (title.length < 3 || title.length > 150) {
    throw createHttpError(400, 'Title must be between 3 and 150 characters.');
  }

  const description = typeof payload.description === 'string' ? payload.description.trim() : '';
  if (description.length < 10 || description.length > 4000) {
    throw createHttpError(400, 'Description must be between 10 and 4000 characters.');
  }

  const category = typeof payload.category === 'string' ? payload.category.trim().toUpperCase() : '';
  if (!FEEDBACK_CATEGORIES.includes(category)) {
    throw createHttpError(
      400,
      `Category must be one of: ${FEEDBACK_CATEGORIES.join(', ')}.`
    );
  }

  const priority =
    payload.priority !== undefined && payload.priority !== ''
      ? String(payload.priority).trim().toUpperCase()
      : 'MEDIUM';
  if (!FEEDBACK_PRIORITIES.includes(priority)) {
    throw createHttpError(
      400,
      `Priority must be one of: ${FEEDBACK_PRIORITIES.join(', ')}.`
    );
  }

  const feedback = await Feedback.create({
    firmId,
    submittedBy: user.id,
    title,
    description,
    category,
    priority,
    status: 'NEW',
    adminResponse: '',
    internalNotes: '',
  });

  await logFeedbackEvent({
    scope: 'FIRM',
    firmId,
    user,
    action: `Submitted feedback: ${title}`,
    actionType: 'FEEDBACK_CREATED',
    metadata: {
      feedbackId: feedback._id.toString(),
      category,
      priority,
    },
  });

  return toFirmFeedbackDTO(feedback);
}

export async function listFirmFeedback({ firmId, query = {} }) {
  assertValidObjectId(firmId, 'Firm ID');

  const { page, limit, skip } = parsePaginationParams(query, { defaultLimit: 10, maxLimit: 50 });
  const filter = { firmId };

  if (query.status && query.status !== 'ALL') {
    const status = String(query.status).trim().toUpperCase();
    if (!FEEDBACK_STATUSES.includes(status)) {
      throw createHttpError(400, 'Invalid feedback status filter.');
    }
    filter.status = status;
  }

  if (query.category && query.category !== 'ALL') {
    const category = String(query.category).trim().toUpperCase();
    if (!FEEDBACK_CATEGORIES.includes(category)) {
      throw createHttpError(400, 'Invalid feedback category filter.');
    }
    filter.category = category;
  }

  const search = typeof query.search === 'string' ? query.search.trim() : '';
  if (search) {
    const regex = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ title: regex }, { description: regex }];
  }

  const [items, total] = await Promise.all([
    Feedback.find(filter)
      .select('-internalNotes')
      .populate('submittedBy', 'name')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Feedback.countDocuments(filter),
  ]);

  return {
    feedback: items.map(toFirmFeedbackDTO),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

export async function getFirmFeedbackById({ firmId, feedbackId }) {
  assertValidObjectId(firmId, 'Firm ID');
  assertValidObjectId(feedbackId, 'Feedback ID');

  const doc = await Feedback.findOne({ _id: feedbackId, firmId })
    .select('-internalNotes')
    .populate('submittedBy', 'name')
    .lean();

  if (!doc) {
    throw createHttpError(404, 'Feedback submission not found.');
  }

  return toFirmFeedbackDTO(doc);
}

export async function getSuperAdminFeedbackOverview() {
  const rows = await Feedback.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]);
  const map = new Map(rows.map((r) => [r._id, r.count]));

  const newCount = map.get('NEW') || 0;
  const underReview = map.get('UNDER_REVIEW') || 0;
  const planned = map.get('PLANNED') || 0;
  const inProgress = map.get('IN_PROGRESS') || 0;
  const completed = map.get('COMPLETED') || 0;
  const declined = map.get('DECLINED') || 0;

  return {
    total: newCount + underReview + planned + inProgress + completed + declined,
    new: newCount,
    underReview,
    planned,
    inProgress,
    completed,
    declined,
  };
}

export async function listSuperAdminFeedback(query = {}) {
  const { page, limit, skip } = parsePaginationParams(query, { defaultLimit: 10, maxLimit: 50 });
  const filter = {};

  if (query.status && query.status !== 'ALL') {
    const status = String(query.status).trim().toUpperCase();
    if (!FEEDBACK_STATUSES.includes(status)) {
      throw createHttpError(400, 'Invalid feedback status filter.');
    }
    filter.status = status;
  }

  if (query.category && query.category !== 'ALL') {
    const category = String(query.category).trim().toUpperCase();
    if (!FEEDBACK_CATEGORIES.includes(category)) {
      throw createHttpError(400, 'Invalid feedback category filter.');
    }
    filter.category = category;
  }

  if (query.priority && query.priority !== 'ALL') {
    const priority = String(query.priority).trim().toUpperCase();
    if (!FEEDBACK_PRIORITIES.includes(priority)) {
      throw createHttpError(400, 'Invalid feedback priority filter.');
    }
    filter.priority = priority;
  }

  if (query.firmId && query.firmId !== 'ALL') {
    assertValidObjectId(query.firmId, 'Firm ID');
    filter.firmId = new mongoose.Types.ObjectId(query.firmId);
  }

  const search = typeof query.search === 'string' ? query.search.trim() : '';
  if (search) {
    const regex = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ title: regex }, { description: regex }];
  }

  const sortFieldMap = {
    createdAt: 'createdAt',
    updatedAt: 'updatedAt',
    status: 'status',
    priority: 'priority',
  };
  const sortField = sortFieldMap[query.sortBy] || 'createdAt';
  const sortOrder = query.sortOrder === 'asc' ? 1 : -1;

  const [items, total] = await Promise.all([
    Feedback.find(filter)
      .populate('firmId', 'firmCode firmName email')
      .populate('submittedBy', 'name email')
      .sort({ [sortField]: sortOrder })
      .skip(skip)
      .limit(limit)
      .lean(),
    Feedback.countDocuments(filter),
  ]);

  return {
    feedback: items.map(toSuperAdminFeedbackDTO),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

export async function getSuperAdminFeedbackById(feedbackId) {
  assertValidObjectId(feedbackId, 'Feedback ID');

  const doc = await Feedback.findById(feedbackId)
    .populate('firmId', 'firmCode firmName email')
    .populate('submittedBy', 'name email')
    .lean();

  if (!doc) {
    throw createHttpError(404, 'Feedback submission not found.');
  }

  return toSuperAdminFeedbackDTO(doc);
}

export async function updateSuperAdminFeedback({ feedbackId, payload = {}, superAdmin }) {
  assertValidObjectId(feedbackId, 'Feedback ID');

  const doc = await Feedback.findById(feedbackId);
  if (!doc) {
    throw createHttpError(404, 'Feedback submission not found.');
  }

  const prevStatus = doc.status;
  const prevResponse = doc.adminResponse || '';
  let hasChanges = false;
  let statusChanged = false;
  let responseChanged = false;

  if (payload.status !== undefined) {
    const nextStatus = String(payload.status).trim().toUpperCase();
    if (!FEEDBACK_STATUSES.includes(nextStatus)) {
      throw createHttpError(
        400,
        `Status must be one of: ${FEEDBACK_STATUSES.join(', ')}.`
      );
    }
    if (nextStatus !== prevStatus) {
      doc.status = nextStatus;
      statusChanged = true;
    }
    hasChanges = true;
  }

  if (payload.priority !== undefined) {
    const nextPriority = String(payload.priority).trim().toUpperCase();
    if (!FEEDBACK_PRIORITIES.includes(nextPriority)) {
      throw createHttpError(
        400,
        `Priority must be one of: ${FEEDBACK_PRIORITIES.join(', ')}.`
      );
    }
    doc.priority = nextPriority;
    hasChanges = true;
  }

  if (payload.adminResponse !== undefined) {
    if (typeof payload.adminResponse !== 'string') {
      throw createHttpError(400, 'adminResponse must be a string.');
    }
    const trimmedResponse = payload.adminResponse.trim();
    if (trimmedResponse.length > 2000) {
      throw createHttpError(400, 'adminResponse cannot exceed 2000 characters.');
    }
    if (trimmedResponse !== prevResponse) {
      doc.adminResponse = trimmedResponse;
      doc.respondedBy = superAdmin?.id || null;
      doc.respondedAt = trimmedResponse ? new Date() : null;
      responseChanged = true;
    }
    hasChanges = true;
  }

  if (payload.internalNotes !== undefined) {
    if (typeof payload.internalNotes !== 'string') {
      throw createHttpError(400, 'internalNotes must be a string.');
    }
    const trimmedNotes = payload.internalNotes.trim();
    if (trimmedNotes.length > 2000) {
      throw createHttpError(400, 'internalNotes cannot exceed 2000 characters.');
    }
    doc.internalNotes = trimmedNotes;
    hasChanges = true;
  }

  if (!hasChanges) {
    throw createHttpError(400, 'No valid feedback fields provided for update.');
  }

  await doc.save();

  if (statusChanged) {
    await logFeedbackEvent({
      scope: 'PLATFORM',
      firmId: null,
      user: { ...superAdmin, role: 'SUPER_ADMIN' },
      action: `Updated feedback status from ${prevStatus} to ${doc.status}`,
      actionType: 'FEEDBACK_STATUS_UPDATED',
      metadata: {
        feedbackId: doc._id.toString(),
        firmId: doc.firmId.toString(),
        previousStatus: prevStatus,
        newStatus: doc.status,
      },
    });
  }

  if (responseChanged) {
    await logFeedbackEvent({
      scope: 'PLATFORM',
      firmId: null,
      user: { ...superAdmin, role: 'SUPER_ADMIN' },
      action: `Updated Super Admin response for feedback ${doc._id.toString()}`,
      actionType: 'FEEDBACK_RESPONSE_UPDATED',
      metadata: {
        feedbackId: doc._id.toString(),
        firmId: doc.firmId.toString(),
      },
    });
  }

  const populated = await Feedback.findById(doc._id)
    .populate('firmId', 'firmCode firmName email')
    .populate('submittedBy', 'name email')
    .lean();

  return toSuperAdminFeedbackDTO(populated);
}

