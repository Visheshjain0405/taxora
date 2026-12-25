import mongoose from 'mongoose';
import { EarlyAccessEnquiry, ENQUIRY_STATUSES } from '../models/EarlyAccessEnquiry.js';
import { ActivityLog } from '../models/ActivityLog.js';
import { parsePaginationParams } from './superAdminDashboardService.js';

const PROTECTED_ORIGINAL_FIELDS = [
  'firmName',
  'contactPerson',
  'email',
  'phone',
  'city',
  'teamSize',
  'message',
];

function createHttpError(statusCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function assertValidObjectId(id, label = 'Enquiry ID') {
  if (!id || !mongoose.Types.ObjectId.isValid(id)) {
    throw createHttpError(400, `Invalid ${label}`);
  }
}

function toSuperAdminEnquiryDTO(doc) {
  return {
    id: doc._id.toString(),
    firmName: doc.firmName,
    contactPerson: doc.contactPerson,
    email: doc.email,
    phone: doc.phone,
    city: doc.city,
    teamSize: doc.teamSize ?? null,
    message: doc.message || '',
    status: doc.status,
    internalNotes: doc.internalNotes || '',
    reviewedBy: doc.reviewedBy ? doc.reviewedBy.toString() : null,
    reviewedAt: doc.reviewedAt || null,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

async function logEarlyAccessEvent({ superAdmin, action, actionType, metadata = {} }) {
  try {
    await ActivityLog.create({
      scope: 'PLATFORM',
      firmId: null,
      userId: superAdmin?.id || null,
      userName: superAdmin?.name || 'Super Admin',
      userEmail: superAdmin?.email || '',
      userRole: 'SUPER_ADMIN',
      action,
      actionType,
      metadata,
    });
  } catch (err) {
    console.error('[EarlyAccessActivityLog Error]', err.message);
  }
}

export async function listEarlyAccessEnquiries(query = {}) {
  const { page, limit, skip } = parsePaginationParams(query, {
    defaultLimit: 10,
    maxLimit: 50,
  });

  const filter = {};

  if (query.status && query.status !== 'ALL') {
    const status = String(query.status).trim().toUpperCase();
    if (!ENQUIRY_STATUSES.includes(status)) {
      throw createHttpError(400, 'Invalid enquiry status filter.');
    }
    filter.status = status;
  }

  if (query.startDate || query.endDate) {
    const createdAt = {};
    if (query.startDate) {
      const start = new Date(query.startDate);
      if (Number.isNaN(start.getTime())) {
        throw createHttpError(400, 'Invalid startDate.');
      }
      createdAt.$gte = new Date(
        Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate(), 0, 0, 0, 0)
      );
    }
    if (query.endDate) {
      const end = new Date(query.endDate);
      if (Number.isNaN(end.getTime())) {
        throw createHttpError(400, 'Invalid endDate.');
      }
      createdAt.$lte = new Date(
        Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate(), 23, 59, 59, 999)
      );
    }
    if (createdAt.$gte && createdAt.$lte && createdAt.$gte.getTime() > createdAt.$lte.getTime()) {
      throw createHttpError(400, 'startDate cannot be after endDate.');
    }
    filter.createdAt = createdAt;
  }

  const search = typeof query.search === 'string' ? query.search.trim() : '';
  if (search) {
    const regex = new RegExp(escapeRegex(search), 'i');
    filter.$or = [
      { firmName: regex },
      { contactPerson: regex },
      { email: regex },
      { phone: regex },
      { city: regex },
    ];
  }

  const sortOrder = query.sortOrder === 'asc' ? 1 : -1;

  const [items, total] = await Promise.all([
    EarlyAccessEnquiry.find(filter)
      .sort({ createdAt: sortOrder })
      .skip(skip)
      .limit(limit)
      .lean(),
    EarlyAccessEnquiry.countDocuments(filter),
  ]);

  return {
    enquiries: items.map(toSuperAdminEnquiryDTO),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

export async function getEarlyAccessOverview() {
  const now = new Date();
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0, 0));

  const [statusRows, currentMonth] = await Promise.all([
    EarlyAccessEnquiry.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    EarlyAccessEnquiry.countDocuments({ createdAt: { $gte: monthStart } }),
  ]);

  const map = new Map(statusRows.map((r) => [r._id, r.count]));
  const newCount = map.get('NEW') || 0;
  const contacted = map.get('CONTACTED') || 0;
  const approved = map.get('APPROVED') || 0;
  const declined = map.get('DECLINED') || 0;

  return {
    total: newCount + contacted + approved + declined,
    new: newCount,
    contacted,
    approved,
    declined,
    currentMonth,
  };
}

export async function getEarlyAccessEnquiryById(id) {
  assertValidObjectId(id);

  const doc = await EarlyAccessEnquiry.findById(id).lean();
  if (!doc) {
    throw createHttpError(404, 'Early access enquiry not found.');
  }

  return toSuperAdminEnquiryDTO(doc);
}

export async function updateEarlyAccessEnquiry({ id, payload = {}, superAdmin = null }) {
  assertValidObjectId(id);

  for (const field of PROTECTED_ORIGINAL_FIELDS) {
    if (payload[field] !== undefined) {
      throw createHttpError(400, `Original enquiry field "${field}" cannot be modified.`);
    }
  }

  const hasStatus = payload.status !== undefined;
  const hasNotes = payload.internalNotes !== undefined;

  if (!hasStatus && !hasNotes) {
    throw createHttpError(400, 'status or internalNotes is required.');
  }

  const existing = await EarlyAccessEnquiry.findById(id);
  if (!existing) {
    throw createHttpError(404, 'Early access enquiry not found.');
  }

  const updateSet = {
    reviewedBy: superAdmin?.id || null,
    reviewedAt: new Date(),
  };

  let statusChanged = false;
  let notesChanged = false;
  const previousStatus = existing.status;

  if (hasStatus) {
    const nextStatus = String(payload.status).trim().toUpperCase();
    if (!ENQUIRY_STATUSES.includes(nextStatus)) {
      throw createHttpError(
        400,
        `Status must be one of: ${ENQUIRY_STATUSES.join(', ')}.`
      );
    }
    if (nextStatus !== previousStatus) {
      updateSet.status = nextStatus;
      statusChanged = true;
    }
  }

  if (hasNotes) {
    if (typeof payload.internalNotes !== 'string') {
      throw createHttpError(400, 'internalNotes must be a string.');
    }
    const trimmedNotes = payload.internalNotes.trim();
    if (trimmedNotes.length > 2000) {
      throw createHttpError(400, 'internalNotes cannot exceed 2000 characters.');
    }
    if (trimmedNotes !== (existing.internalNotes || '')) {
      updateSet.internalNotes = trimmedNotes;
      notesChanged = true;
    }
  }

  const atomicFilter = { _id: existing._id };
  if (payload.expectedUpdatedAt) {
    const expectedDate = new Date(payload.expectedUpdatedAt);
    if (Number.isNaN(expectedDate.getTime())) {
      throw createHttpError(400, 'Invalid expectedUpdatedAt.');
    }
    atomicFilter.updatedAt = expectedDate;
  }

  const updated = await EarlyAccessEnquiry.findOneAndUpdate(
    atomicFilter,
    { $set: updateSet },
    { new: true, runValidators: true }
  ).lean();

  if (!updated) {
    throw createHttpError(
      409,
      'This enquiry was updated by another session. Please refresh and try again.'
    );
  }

  if (statusChanged) {
    await logEarlyAccessEvent({
      superAdmin,
      action: `Updated early access enquiry status from ${previousStatus} to ${updated.status}`,
      actionType: 'EARLY_ACCESS_STATUS_UPDATED',
      metadata: {
        enquiryId: updated._id.toString(),
        previousStatus,
        newStatus: updated.status,
      },
    });
  }

  if (notesChanged) {
    await logEarlyAccessEvent({
      superAdmin,
      action: `Updated internal notes on early access enquiry ${updated._id.toString()}`,
      actionType: 'EARLY_ACCESS_NOTE_UPDATED',
      metadata: {
        enquiryId: updated._id.toString(),
      },
    });
  }

  return toSuperAdminEnquiryDTO(updated);
}
