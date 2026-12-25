import mongoose from 'mongoose';
import { ActivityLog, ACTIVITY_ACTION_TYPES } from '../models/ActivityLog.js';

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function toActivityDTO(doc) {
  return {
    id: doc._id.toString(),
    userId: doc.userId?.toString() || '',
    userName: doc.userName,
    userEmail: doc.userEmail || '',
    userRole: doc.userRole,
    action: doc.action,
    actionType: doc.actionType,
    clientId: doc.clientId?.toString() || null,
    clientName: doc.clientName || '—',
    documentId: doc.documentId?.toString() || null,
    documentRefId: doc.documentRefId || '',
    details: doc.details || '',
    createdAt: doc.createdAt,
  };
}

export async function logAuthActivity({ user, action, actionType, details = '' }) {
  try {
    if (!user?.id || !user?.firmId) return;
    await ActivityLog.create({
      firmId: user.firmId,
      userId: user.id,
      userName: user.name,
      userEmail: user.email || '',
      userRole: user.role,
      action,
      actionType,
      details,
    });
  } catch (error) {
    console.error('[ActivityLog Error]', error.message);
  }
}

export async function logClientActivity({
  firmId,
  user,
  action,
  actionType,
  client,
  details = '',
}) {
  try {
    await ActivityLog.create({
      firmId,
      userId: user.id,
      userName: user.name,
      userEmail: user.email || '',
      userRole: user.role,
      action,
      actionType,
      clientId: client._id,
      clientName: client.fullName,
      details,
    });
  } catch (error) {
    console.error('[ActivityLog Error]', error.message);
  }
}

export async function logDocumentActivity({
  firmId,
  user,
  action,
  actionType,
  document,
  client,
  details = '',
}) {
  try {
    await ActivityLog.create({
      firmId,
      userId: user.id,
      userName: user.name,
      userEmail: user.email || '',
      userRole: user.role,
      action,
      actionType,
      documentId: document?._id || null,
      documentRefId: document?.documentId || '',
      clientId: client?._id || document?.clientId || null,
      clientName: client?.fullName || '—',
      details,
    });
  } catch (error) {
    console.error('[ActivityLog Error]', error.message);
  }
}

export async function logRequestActivity({
  firmId,
  user,
  action,
  actionType,
  client,
  request,
  submissionId = null,
  details = '',
}) {
  try {
    await ActivityLog.create({
      firmId,
      userId: user.id,
      userName: user.name,
      userEmail: user.email || '',
      userRole: user.role,
      action,
      actionType,
      clientId: client?._id || request?.clientId || null,
      clientName: client?.fullName || '—',
      requestId: request?._id || null,
      submissionId: submissionId || null,
      details,
    });
  } catch (error) {
    console.error('[ActivityLog Error]', error.message);
  }
}

export async function getClientRecentActivity({ firmId, clientObjectId, limit = 10 }) {
  return ActivityLog.find({ firmId, clientId: clientObjectId })
    .sort({ createdAt: -1 })
    .limit(limit)
    .lean();
}

export async function listActivityLogs({ user, query = {} }) {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, parseInt(query.limit, 10) || 12));
  const search = typeof query.search === 'string' ? query.search.trim() : '';
  const actionType =
    typeof query.actionType === 'string' ? query.actionType.trim().toUpperCase() : '';
  const userId = typeof query.userId === 'string' ? query.userId.trim() : '';
  const clientId = typeof query.clientId === 'string' ? query.clientId.trim() : '';
  const documentId = typeof query.documentId === 'string' ? query.documentId.trim() : '';
  const startDate = typeof query.startDate === 'string' ? query.startDate.trim() : '';
  const endDate = typeof query.endDate === 'string' ? query.endDate.trim() : '';

  const firmObjectId = new mongoose.Types.ObjectId(user.firmId);
  const filter = { firmId: firmObjectId, scope: { $ne: 'PLATFORM' } };

  if (actionType && actionType !== 'ALL') {
    if (!ACTIVITY_ACTION_TYPES.includes(actionType)) {
      const err = new Error('Invalid action type filter.');
      err.statusCode = 400;
      throw err;
    }
    filter.actionType = actionType;
  }

  if (userId && userId !== 'all') {
    if (!mongoose.Types.ObjectId.isValid(userId)) {
      const err = new Error('Invalid user filter.');
      err.statusCode = 400;
      throw err;
    }
    filter.userId = new mongoose.Types.ObjectId(userId);
  }

  if (clientId && clientId !== 'all') {
    if (!mongoose.Types.ObjectId.isValid(clientId)) {
      const err = new Error('Invalid client filter.');
      err.statusCode = 400;
      throw err;
    }
    filter.clientId = new mongoose.Types.ObjectId(clientId);
  }

  if (documentId && documentId !== 'all') {
    if (!mongoose.Types.ObjectId.isValid(documentId)) {
      const err = new Error('Invalid document filter.');
      err.statusCode = 400;
      throw err;
    }
    filter.documentId = new mongoose.Types.ObjectId(documentId);
  }

  if (startDate || endDate) {
    filter.createdAt = {};
    if (startDate) {
      const start = /^\d{4}-\d{2}-\d{2}$/.test(startDate)
        ? new Date(`${startDate}T00:00:00`)
        : new Date(startDate);
      if (!Number.isNaN(start.getTime())) {
        start.setHours(0, 0, 0, 0);
        filter.createdAt.$gte = start;
      }
    }
    if (endDate) {
      const end = /^\d{4}-\d{2}-\d{2}$/.test(endDate)
        ? new Date(`${endDate}T23:59:59.999`)
        : new Date(endDate);
      if (!Number.isNaN(end.getTime())) {
        end.setHours(23, 59, 59, 999);
        filter.createdAt.$lte = end;
      }
    }
    if (Object.keys(filter.createdAt).length === 0) {
      delete filter.createdAt;
    }
  }

  if (search) {
    const regex = new RegExp(escapeRegex(search), 'i');
    filter.$or = [
      { userName: regex },
      { userEmail: regex },
      { action: regex },
      { clientName: regex },
      { documentRefId: regex },
      { details: regex },
    ];
  }

  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);

  const [items, total, totalEvents, todayEvents, uploadEvents, authEvents, actors] =
    await Promise.all([
      ActivityLog.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      ActivityLog.countDocuments(filter),
      ActivityLog.countDocuments({ firmId: firmObjectId }),
      ActivityLog.countDocuments({ firmId: firmObjectId, createdAt: { $gte: startOfToday } }),
      ActivityLog.countDocuments({
        firmId: firmObjectId,
        actionType: { $in: ['UPLOAD_DOCUMENT_FILE', 'VIEW_DOCUMENT', 'DOWNLOAD_DOCUMENT_FILE'] },
      }),
      ActivityLog.countDocuments({
        firmId: firmObjectId,
        actionType: { $in: ['ADMIN_LOGIN', 'ADMIN_LOGOUT'] },
      }),
      ActivityLog.aggregate([
        { $match: { firmId: firmObjectId } },
        {
          $group: {
            _id: '$userId',
            name: { $first: '$userName' },
            email: { $first: '$userEmail' },
          },
        },
        { $sort: { name: 1 } },
      ]),
    ]);

  return {
    logs: items.map(toActivityDTO),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
    summary: {
      totalEvents,
      todayEvents,
      uploadEvents,
      authEvents,
    },
    actors: actors.map((a) => ({
      id: a._id.toString(),
      name: a.name,
      email: a.email || '',
    })),
  };
}
