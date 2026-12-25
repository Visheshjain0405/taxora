import { Document } from '../models/Document.js';
import { ActivityLog } from '../models/ActivityLog.js';

const BYTES_PER_GB = 1024 * 1024 * 1024;
const MONTH_LABELS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function parsePaginationParams(query = {}, { defaultLimit = 10, maxLimit = 50 } = {}) {
  const rawPage = query.page ?? '1';
  const rawLimit = query.limit ?? String(defaultLimit);

  const page = Number(rawPage);
  const limit = Number(rawLimit);

  if (!Number.isInteger(page) || page < 1 || page > 10000) {
    const err = new Error('Invalid page query parameter. Must be a positive integer.');
    err.statusCode = 400;
    throw err;
  }

  if (!Number.isInteger(limit) || limit < 1 || limit > maxLimit) {
    const err = new Error(`Invalid limit query parameter. Must be an integer between 1 and ${maxLimit}.`);
    err.statusCode = 400;
    throw err;
  }

  return { page, limit, skip: (page - 1) * limit };
}

function getLastSixUtcMonths() {
  const now = new Date();
  const months = [];
  for (let offset = 5; offset >= 0; offset -= 1) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - offset, 1));
    months.push({
      year: d.getUTCFullYear(),
      month: d.getUTCMonth() + 1,
      label: `${MONTH_LABELS[d.getUTCMonth()]} ${String(d.getUTCFullYear()).slice(-2)}`,
    });
  }
  return months;
}

export async function getStorageOverviewMetrics() {
  const [summary] = await Document.aggregate([
    { $match: { uploadStatus: 'UPLOADED' } },
    {
      $group: {
        _id: null,
        totalUploadedDocuments: { $sum: 1 },
        totalBytes: { $sum: { $ifNull: ['$fileSize', 0] } },
      },
    },
    {
      $project: {
        _id: 0,
        totalUploadedDocuments: 1,
        totalBytes: 1,
      },
    },
  ]);

  const totalUploadedDocuments = summary?.totalUploadedDocuments || 0;
  const totalBytes = summary?.totalBytes || 0;
  const totalGB = Number((totalBytes / BYTES_PER_GB).toFixed(4));

  return {
    available: true,
    status: 'AVAILABLE',
    measurementSource: 'DATABASE_METADATA',
    storageProvider: 'GOOGLE_CLOUD_STORAGE',
    totalUploadedDocuments,
    totalBytes,
    totalGB,
    aggregatedAt: new Date().toISOString(),
  };
}

export async function getStorageMonthlyTrend() {
  const months = getLastSixUtcMonths();
  const startDate = new Date(Date.UTC(months[0].year, months[0].month - 1, 1));

  const rows = await Document.aggregate([
    {
      $match: {
        uploadStatus: 'UPLOADED',
        createdAt: { $gte: startDate },
      },
    },
    {
      $group: {
        _id: {
          year: { $year: { date: '$createdAt', timezone: 'UTC' } },
          month: { $month: { date: '$createdAt', timezone: 'UTC' } },
        },
        documentCount: { $sum: 1 },
        totalBytes: { $sum: { $ifNull: ['$fileSize', 0] } },
      },
    },
    {
      $project: {
        _id: 0,
        year: '$_id.year',
        month: '$_id.month',
        documentCount: 1,
        totalBytes: 1,
      },
    },
  ]);

  const lookup = new Map(rows.map((r) => [`${r.year}-${r.month}`, r]));
  const series = months.map((m) => {
    const match = lookup.get(`${m.year}-${m.month}`);
    const bytes = match?.totalBytes || 0;
    return {
      month: m.label,
      documentCount: match?.documentCount || 0,
      totalBytes: bytes,
      totalMB: Number((bytes / (1024 * 1024)).toFixed(2)),
    };
  });

  return {
    available: true,
    status: 'AVAILABLE',
    measurementSource: 'DATABASE_METADATA',
    timezone: 'UTC',
    data: series,
  };
}

export async function getDashboardOverview(superAdmin) {
  const storage = await getStorageOverviewMetrics();

  return {
    success: true,
    authenticated: true,
    superAdmin,
    platformStatus: 'OPERATIONAL',
    metrics: {
      firms: {
        available: false,
        status: 'NOT_CONFIGURED',
        value: null,
        reason: 'Multi-tenant Firm collection is not implemented yet.',
      },
      payments: {
        available: false,
        status: 'NOT_CONFIGURED',
        value: null,
        reason: 'Payment records module is not implemented yet.',
      },
      storage,
    },
    timestamp: new Date().toISOString(),
  };
}

export function getFirmGrowthAnalytics() {
  return {
    available: false,
    status: 'NOT_CONFIGURED',
    data: null,
    reason: 'Multi-tenant Firm collection is not implemented yet.',
  };
}

export function getRevenueAnalytics() {
  return {
    available: false,
    status: 'NOT_CONFIGURED',
    data: null,
    reason: 'Payment records module is not implemented yet.',
  };
}

export function getRecentFirms(query) {
  const { page, limit } = parsePaginationParams(query, { defaultLimit: 5, maxLimit: 50 });
  return {
    available: false,
    status: 'NOT_CONFIGURED',
    items: null,
    pagination: { page, limit, total: 0, totalPages: 0 },
    reason: 'Multi-tenant Firm collection is not implemented yet.',
  };
}

export async function getRecentPlatformActivity(query) {
  const { page, limit, skip } = parsePaginationParams(query, { defaultLimit: 10, maxLimit: 50 });
  const filter = { scope: 'PLATFORM' };

  const [logs, total] = await Promise.all([
    ActivityLog.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .select('action actionType userName userEmail userRole createdAt metadata.reason')
      .lean(),
    ActivityLog.countDocuments(filter),
  ]);

  const items = logs.map((log) => ({
    id: log._id.toString(),
    action: log.action,
    actionType: log.actionType,
    actorName: log.userName,
    actorEmail: log.userEmail || '',
    actorRole: log.userRole,
    reason: log.metadata?.reason || null,
    createdAt: log.createdAt,
  }));

  return {
    available: true,
    status: 'AVAILABLE',
    items,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}
