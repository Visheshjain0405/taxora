import mongoose from 'mongoose';
import { Firm } from '../models/Firm.js';
import { Client } from '../models/Client.js';
import { Document } from '../models/Document.js';
import { DocumentRequest } from '../models/DocumentRequest.js';
import { DocumentRequestSubmission } from '../models/DocumentRequestSubmission.js';
import { ActivityLog } from '../models/ActivityLog.js';
import { parsePaginationParams } from './superAdminDashboardService.js';

const MONTH_LABELS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const VALID_PRESETS = new Set(['7d', '30d', '90d', 'year', 'all', 'custom']);
const VALID_FIRM_STATUSES = new Set(['ALL', 'ACTIVE', 'TRIAL', 'SUSPENDED', 'DISABLED']);

const SAFE_FILE_SIZE_EXPR = {
  $cond: [
    { $and: [{ $isNumber: '$fileSize' }, { $gt: ['$fileSize', 0] }] },
    '$fileSize',
    0,
  ],
};

function createHttpError(statusCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function parseAnalyticsDateRange(query = {}) {
  const rawPreset = typeof query.preset === 'string' ? query.preset.trim().toLowerCase() : '30d';
  const preset = rawPreset || '30d';

  if (!VALID_PRESETS.has(preset)) {
    throw createHttpError(
      400,
      'Invalid date preset. Allowed values: 7d, 30d, 90d, year, all, custom.'
    );
  }

  const now = new Date();
  const endOfTodayUtc = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 23, 59, 59, 999)
  );

  if (preset === 'all') {
    return { preset: 'all', startDate: null, endDate: null };
  }

  if (preset === '7d' || preset === '30d' || preset === '90d') {
    const days = preset === '7d' ? 7 : preset === '30d' ? 30 : 90;
    const startDate = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - (days - 1), 0, 0, 0, 0)
    );
    return { preset, startDate, endDate: endOfTodayUtc };
  }

  if (preset === 'year') {
    const startDate = new Date(Date.UTC(now.getUTCFullYear(), 0, 1, 0, 0, 0, 0));
    return { preset: 'year', startDate, endDate: endOfTodayUtc };
  }

  // Custom date range
  if (!query.startDate || !query.endDate) {
    throw createHttpError(400, 'Both startDate and endDate are required for custom date range.');
  }

  const parsedStart = new Date(query.startDate);
  const parsedEnd = new Date(query.endDate);
  if (Number.isNaN(parsedStart.getTime()) || Number.isNaN(parsedEnd.getTime())) {
    throw createHttpError(400, 'Invalid startDate or endDate.');
  }

  const startDate = new Date(
    Date.UTC(
      parsedStart.getUTCFullYear(),
      parsedStart.getUTCMonth(),
      parsedStart.getUTCDate(),
      0,
      0,
      0,
      0
    )
  );
  const endDate = new Date(
    Date.UTC(
      parsedEnd.getUTCFullYear(),
      parsedEnd.getUTCMonth(),
      parsedEnd.getUTCDate(),
      23,
      59,
      59,
      999
    )
  );

  if (startDate.getTime() > endDate.getTime()) {
    throw createHttpError(400, 'startDate cannot be after endDate.');
  }

  return { preset: 'custom', startDate, endDate };
}

function buildCreatedAtMatch(dateRange, field = 'createdAt') {
  if (!dateRange?.startDate || !dateRange?.endDate) return {};
  return {
    [field]: {
      $gte: dateRange.startDate,
      $lte: dateRange.endDate,
    },
  };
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

export async function getAnalyticsOverview(query = {}) {
  const dateRange = parseAnalyticsDateRange(query);
  const periodCreatedAtMatch = buildCreatedAtMatch(dateRange, 'createdAt');
  const periodDocTimestampMatch =
    dateRange.startDate && dateRange.endDate
      ? {
          $or: [
            { uploadedAt: { $gte: dateRange.startDate, $lte: dateRange.endDate } },
            {
              uploadedAt: null,
              createdAt: { $gte: dateRange.startDate, $lte: dateRange.endDate },
            },
          ],
        }
      : {};

  const [
    firmStatusRows,
    totalClients,
    docAllTimeRows,
    totalDocumentRequests,
    totalSubmissions,
    periodClients,
    periodDocRows,
    periodRequests,
    periodSubmissions,
  ] = await Promise.all([
    Firm.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    Client.countDocuments({ isDeleted: false }),
    Document.aggregate([
      { $match: { uploadStatus: 'UPLOADED' } },
      {
        $group: {
          _id: null,
          totalDocuments: { $sum: 1 },
          totalStoredBytes: { $sum: SAFE_FILE_SIZE_EXPR },
        },
      },
    ]),
    DocumentRequest.countDocuments({}),
    DocumentRequestSubmission.countDocuments({}),
    Client.countDocuments({ isDeleted: false, ...periodCreatedAtMatch }),
    Document.aggregate([
      { $match: { uploadStatus: 'UPLOADED', ...periodDocTimestampMatch } },
      {
        $group: {
          _id: null,
          documentsUploaded: { $sum: 1 },
          uploadedBytes: { $sum: SAFE_FILE_SIZE_EXPR },
        },
      },
    ]),
    DocumentRequest.countDocuments(periodCreatedAtMatch),
    DocumentRequestSubmission.countDocuments(periodCreatedAtMatch),
  ]);

  const statusMap = new Map(firmStatusRows.map((r) => [r._id, r.count]));
  const activeFirms = statusMap.get('ACTIVE') || 0;
  const trialFirms = statusMap.get('TRIAL') || 0;
  const suspendedFirms = statusMap.get('SUSPENDED') || 0;
  const disabledFirms = statusMap.get('DISABLED') || 0;
  const totalFirms = activeFirms + trialFirms + suspendedFirms + disabledFirms;

  const docSummary = docAllTimeRows[0] || { totalDocuments: 0, totalStoredBytes: 0 };
  const periodDocSummary = periodDocRows[0] || { documentsUploaded: 0, uploadedBytes: 0 };

  return {
    dateRange: {
      preset: dateRange.preset,
      startDate: dateRange.startDate ? dateRange.startDate.toISOString() : null,
      endDate: dateRange.endDate ? dateRange.endDate.toISOString() : null,
    },
    allTimeTotals: {
      totalFirms,
      activeFirms,
      trialFirms,
      suspendedFirms,
      disabledFirms,
      inactiveFirms: suspendedFirms + disabledFirms,
      totalClients,
      totalDocuments: docSummary.totalDocuments || 0,
      totalDocumentRequests,
      totalSubmissions,
      totalStoredBytes: docSummary.totalStoredBytes || 0,
      measurementSource: 'DATABASE_METADATA',
      storageProvider: 'GOOGLE_CLOUD_STORAGE',
    },
    periodTotals: {
      clientsCreated: periodClients,
      documentsUploaded: periodDocSummary.documentsUploaded || 0,
      uploadedBytes: periodDocSummary.uploadedBytes || 0,
      requestsCreated: periodRequests,
      submissionsCreated: periodSubmissions,
    },
  };
}

export async function getFirmUsageList(query = {}) {
  const { page, limit, skip } = parsePaginationParams(query, {
    defaultLimit: 10,
    maxLimit: 100,
  });

  const status = typeof query.status === 'string' ? query.status.trim().toUpperCase() : 'ALL';
  if (!VALID_FIRM_STATUSES.has(status)) {
    throw createHttpError(400, 'Invalid firm status filter.');
  }

  const firmMatch = {};
  if (status !== 'ALL') {
    firmMatch.status = status;
  }

  const search = typeof query.search === 'string' ? query.search.trim() : '';
  if (search) {
    const regex = new RegExp(escapeRegex(search), 'i');
    firmMatch.$or = [{ firmName: regex }, { firmCode: regex }, { email: regex }];
  }

  const sortFieldMap = {
    storageBytes: 'storageBytes',
    documentCount: 'documentCount',
    clientCount: 'clientCount',
    requestCount: 'requestCount',
    submissionCount: 'submissionCount',
    lastActivityAt: 'lastActivityAt',
    firmName: 'firmName',
    createdAt: 'createdAt',
  };
  const sortField = sortFieldMap[query.sortBy] || 'storageBytes';
  const sortDir = query.sortOrder === 'asc' ? 1 : -1;

  const pipeline = [
    { $match: firmMatch },
    {
      $lookup: {
        from: 'clients',
        let: { fid: '$_id' },
        pipeline: [
          { $match: { $expr: { $eq: ['$firmId', '$$fid'] }, isDeleted: false } },
          { $count: 'count' },
        ],
        as: 'clientAgg',
      },
    },
    {
      $lookup: {
        from: 'documents',
        let: { fid: '$_id' },
        pipeline: [
          { $match: { $expr: { $eq: ['$firmId', '$$fid'] }, uploadStatus: 'UPLOADED' } },
          {
            $group: {
              _id: null,
              count: { $sum: 1 },
              storageBytes: { $sum: SAFE_FILE_SIZE_EXPR },
            },
          },
        ],
        as: 'docAgg',
      },
    },
    {
      $lookup: {
        from: 'documentrequests',
        let: { fid: '$_id' },
        pipeline: [
          { $match: { $expr: { $eq: ['$firmId', '$$fid'] } } },
          { $count: 'count' },
        ],
        as: 'reqAgg',
      },
    },
    {
      $lookup: {
        from: 'documentrequestsubmissions',
        let: { fid: '$_id' },
        pipeline: [
          { $match: { $expr: { $eq: ['$firmId', '$$fid'] } } },
          { $count: 'count' },
        ],
        as: 'subAgg',
      },
    },
    {
      $lookup: {
        from: 'activitylogs',
        let: { fid: '$_id' },
        pipeline: [
          { $match: { $expr: { $eq: ['$firmId', '$$fid'] }, scope: 'FIRM' } },
          { $sort: { createdAt: -1 } },
          { $limit: 1 },
          { $project: { _id: 0, createdAt: 1 } },
        ],
        as: 'actAgg',
      },
    },
    {
      $addFields: {
        clientCount: { $ifNull: [{ $arrayElemAt: ['$clientAgg.count', 0] }, 0] },
        documentCount: { $ifNull: [{ $arrayElemAt: ['$docAgg.count', 0] }, 0] },
        storageBytes: { $ifNull: [{ $arrayElemAt: ['$docAgg.storageBytes', 0] }, 0] },
        requestCount: { $ifNull: [{ $arrayElemAt: ['$reqAgg.count', 0] }, 0] },
        submissionCount: { $ifNull: [{ $arrayElemAt: ['$subAgg.count', 0] }, 0] },
        lastActivityAt: { $ifNull: [{ $arrayElemAt: ['$actAgg.createdAt', 0] }, null] },
      },
    },
    {
      $project: {
        _id: 0,
        id: { $toString: '$_id' },
        firmName: 1,
        firmCode: 1,
        status: 1,
        createdAt: 1,
        clientCount: 1,
        documentCount: 1,
        storageBytes: 1,
        requestCount: 1,
        submissionCount: 1,
        lastActivityAt: 1,
      },
    },
    { $sort: { [sortField]: sortDir, createdAt: -1 } },
    {
      $facet: {
        items: [{ $skip: skip }, { $limit: limit }],
        totalCount: [{ $count: 'total' }],
      },
    },
  ];

  const [result] = await Firm.aggregate(pipeline);
  const items = result?.items || [];
  const total = result?.totalCount?.[0]?.total || 0;

  return {
    firms: items,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

export async function getFirmUsageDetails(firmId, query = {}) {
  if (!firmId || !mongoose.Types.ObjectId.isValid(firmId)) {
    throw createHttpError(400, 'Invalid Firm ID');
  }

  const dateRange = parseAnalyticsDateRange(query);
  const firmObjectId = new mongoose.Types.ObjectId(firmId);

  const firm = await Firm.findById(firmObjectId)
    .select('firmCode firmName email status createdAt')
    .lean();

  if (!firm) {
    throw createHttpError(404, 'Firm not found');
  }

  const months = getLastSixUtcMonths();
  const sixMonthsStart = new Date(Date.UTC(months[0].year, months[0].month - 1, 1));
  const periodCreatedAtMatch = buildCreatedAtMatch(dateRange, 'createdAt');

  const [
    clientCount,
    docSummaryRows,
    requestCount,
    submissionCount,
    monthlyDocRows,
    recentLogs,
  ] = await Promise.all([
    Client.countDocuments({ firmId: firmObjectId, isDeleted: false }),
    Document.aggregate([
      { $match: { firmId: firmObjectId, uploadStatus: 'UPLOADED' } },
      {
        $group: {
          _id: null,
          documentCount: { $sum: 1 },
          storageBytes: { $sum: SAFE_FILE_SIZE_EXPR },
        },
      },
    ]),
    DocumentRequest.countDocuments({ firmId: firmObjectId }),
    DocumentRequestSubmission.countDocuments({ firmId: firmObjectId }),
    Document.aggregate([
      {
        $match: {
          firmId: firmObjectId,
          uploadStatus: 'UPLOADED',
          createdAt: { $gte: sixMonthsStart },
        },
      },
      {
        $group: {
          _id: {
            year: { $year: { date: '$createdAt', timezone: 'UTC' } },
            month: { $month: { date: '$createdAt', timezone: 'UTC' } },
          },
          documentCount: { $sum: 1 },
          storageBytes: { $sum: SAFE_FILE_SIZE_EXPR },
        },
      },
    ]),
    ActivityLog.find({ scope: 'FIRM', firmId: firmObjectId, ...periodCreatedAtMatch })
      .sort({ createdAt: -1 })
      .limit(15)
      .select('action actionType userRole createdAt')
      .lean(),
  ]);

  const docSummary = docSummaryRows[0] || { documentCount: 0, storageBytes: 0 };
  const monthLookup = new Map(
    monthlyDocRows.map((r) => [`${r._id.year}-${r._id.month}`, r])
  );

  return {
    firm: {
      id: firm._id.toString(),
      firmCode: firm.firmCode,
      firmName: firm.firmName,
      email: firm.email,
      status: firm.status,
      createdAt: firm.createdAt,
    },
    usageSummary: {
      clientCount,
      documentCount: docSummary.documentCount || 0,
      storageBytes: docSummary.storageBytes || 0,
      requestCount,
      submissionCount,
      measurementSource: 'DATABASE_METADATA',
    },
    monthlyTrend: months.map((m) => {
      const match = monthLookup.get(`${m.year}-${m.month}`);
      return {
        month: m.label,
        documentCount: match?.documentCount || 0,
        storageBytes: match?.storageBytes || 0,
      };
    }),
    recentActivity: recentLogs.map((log) => ({
      id: log._id.toString(),
      action: log.action,
      actionType: log.actionType,
      actorRole: log.userRole,
      createdAt: log.createdAt,
    })),
  };
}

export async function getStorageAnalytics(query = {}) {
  const { limit } = parsePaginationParams({ limit: query.limit || 10 }, { defaultLimit: 10, maxLimit: 50 });

  const [overallRows, firmStorageRows] = await Promise.all([
    Document.aggregate([
      { $match: { uploadStatus: 'UPLOADED' } },
      {
        $group: {
          _id: null,
          totalStoredBytes: { $sum: SAFE_FILE_SIZE_EXPR },
          totalUploadedDocuments: { $sum: 1 },
        },
      },
    ]),
    Firm.aggregate([
      {
        $lookup: {
          from: 'documents',
          let: { fid: '$_id' },
          pipeline: [
            { $match: { $expr: { $eq: ['$firmId', '$$fid'] }, uploadStatus: 'UPLOADED' } },
            {
              $group: {
                _id: null,
                documentCount: { $sum: 1 },
                storageBytes: { $sum: SAFE_FILE_SIZE_EXPR },
              },
            },
          ],
          as: 'docAgg',
        },
      },
      {
        $project: {
          _id: 0,
          firmId: { $toString: '$_id' },
          firmCode: 1,
          firmName: 1,
          status: 1,
          documentCount: { $ifNull: [{ $arrayElemAt: ['$docAgg.documentCount', 0] }, 0] },
          storageBytes: { $ifNull: [{ $arrayElemAt: ['$docAgg.storageBytes', 0] }, 0] },
        },
      },
      { $sort: { storageBytes: -1, documentCount: -1, firmName: 1 } },
      { $limit: limit },
    ]),
  ]);

  const totalStoredBytes = overallRows[0]?.totalStoredBytes || 0;
  const totalUploadedDocuments = overallRows[0]?.totalUploadedDocuments || 0;

  return {
    measurementSource: 'DATABASE_METADATA',
    storageProvider: 'GOOGLE_CLOUD_STORAGE',
    totalStoredBytes,
    totalUploadedDocuments,
    topFirms: firmStorageRows.map((row) => ({
      ...row,
      percentageOfTotal:
        totalStoredBytes > 0
          ? Number(((row.storageBytes / totalStoredBytes) * 100).toFixed(2))
          : 0,
    })),
  };
}

export async function getDocumentAnalytics(query = {}) {
  const dateRange = parseAnalyticsDateRange(query);
  const months = getLastSixUtcMonths();
  const sixMonthsStart = new Date(Date.UTC(months[0].year, months[0].month - 1, 1));

  const periodMatch =
    dateRange.startDate && dateRange.endDate
      ? {
          uploadStatus: 'UPLOADED',
          $or: [
            { uploadedAt: { $gte: dateRange.startDate, $lte: dateRange.endDate } },
            {
              uploadedAt: null,
              createdAt: { $gte: dateRange.startDate, $lte: dateRange.endDate },
            },
          ],
        }
      : { uploadStatus: 'UPLOADED' };

  const [totalDocuments, periodDocuments, monthlyRows, categoryRows, firmComparisonRows] =
    await Promise.all([
      Document.countDocuments({ uploadStatus: 'UPLOADED' }),
      Document.countDocuments(periodMatch),
      Document.aggregate([
        { $match: { uploadStatus: 'UPLOADED', createdAt: { $gte: sixMonthsStart } } },
        {
          $group: {
            _id: {
              year: { $year: { date: '$createdAt', timezone: 'UTC' } },
              month: { $month: { date: '$createdAt', timezone: 'UTC' } },
            },
            count: { $sum: 1 },
            storageBytes: { $sum: SAFE_FILE_SIZE_EXPR },
          },
        },
      ]),
      Document.aggregate([
        { $match: periodMatch },
        {
          $group: {
            _id: '$category',
            count: { $sum: 1 },
            storageBytes: { $sum: SAFE_FILE_SIZE_EXPR },
          },
        },
        { $sort: { count: -1 } },
      ]),
      Firm.aggregate([
        {
          $lookup: {
            from: 'documents',
            let: { fid: '$_id' },
            pipeline: [
              { $match: { $expr: { $eq: ['$firmId', '$$fid'] }, ...periodMatch } },
              {
                $group: {
                  _id: null,
                  documentCount: { $sum: 1 },
                  storageBytes: { $sum: SAFE_FILE_SIZE_EXPR },
                },
              },
            ],
            as: 'docAgg',
          },
        },
        {
          $project: {
            _id: 0,
            firmId: { $toString: '$_id' },
            firmCode: 1,
            firmName: 1,
            documentCount: { $ifNull: [{ $arrayElemAt: ['$docAgg.documentCount', 0] }, 0] },
            storageBytes: { $ifNull: [{ $arrayElemAt: ['$docAgg.storageBytes', 0] }, 0] },
          },
        },
        { $sort: { documentCount: -1, firmName: 1 } },
        { $limit: 10 },
      ]),
    ]);

  const monthLookup = new Map(monthlyRows.map((r) => [`${r._id.year}-${r._id.month}`, r]));

  return {
    dateRange: {
      preset: dateRange.preset,
      startDate: dateRange.startDate ? dateRange.startDate.toISOString() : null,
      endDate: dateRange.endDate ? dateRange.endDate.toISOString() : null,
    },
    totalDocuments,
    periodDocuments,
    monthlyTrend: months.map((m) => {
      const match = monthLookup.get(`${m.year}-${m.month}`);
      return {
        month: m.label,
        documentCount: match?.count || 0,
        storageBytes: match?.storageBytes || 0,
      };
    }),
    categoryDistribution: categoryRows.map((row) => ({
      category: row._id || 'OTHER',
      count: row.count,
      storageBytes: row.storageBytes || 0,
    })),
    firmComparison: firmComparisonRows,
  };
}

export async function getRequestAndSubmissionAnalytics(query = {}) {
  const dateRange = parseAnalyticsDateRange(query);
  const periodCreatedAtMatch = buildCreatedAtMatch(dateRange, 'createdAt');

  const [reqRows, subRows, periodRequestsCreated, periodSubmissionsCreated] = await Promise.all([
    DocumentRequest.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    DocumentRequestSubmission.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    DocumentRequest.countDocuments(periodCreatedAtMatch),
    DocumentRequestSubmission.countDocuments(periodCreatedAtMatch),
  ]);

  const reqMap = new Map(reqRows.map((r) => [r._id, r.count]));
  const subMap = new Map(subRows.map((r) => [r._id, r.count]));

  const pending = reqMap.get('PENDING') || 0;
  const submitted = reqMap.get('SUBMITTED') || 0;
  const underReview = reqMap.get('UNDER_REVIEW') || 0;
  const revisionRequested = reqMap.get('REVISION_REQUESTED') || 0;
  const approved = reqMap.get('APPROVED') || 0;
  const cancelled = reqMap.get('CANCELLED') || 0;
  const overdue = reqMap.get('OVERDUE') || 0;
  const totalRequests =
    pending + submitted + underReview + revisionRequested + approved + cancelled + overdue;

  const subSubmitted = subMap.get('SUBMITTED') || 0;
  const subUnderReview = subMap.get('UNDER_REVIEW') || 0;
  const subApproved = subMap.get('APPROVED') || 0;
  const subRejected = subMap.get('REJECTED') || 0;
  const subSuperseded = subMap.get('SUPERSEDED') || 0;
  const totalSubmissions =
    subSubmitted + subUnderReview + subApproved + subRejected + subSuperseded;

  return {
    dateRange: {
      preset: dateRange.preset,
      startDate: dateRange.startDate ? dateRange.startDate.toISOString() : null,
      endDate: dateRange.endDate ? dateRange.endDate.toISOString() : null,
    },
    requests: {
      total: totalRequests,
      pending,
      submitted,
      underReview,
      revisionRequested,
      completed: approved,
      cancelled,
      overdue,
      awaitingClientAction: pending + revisionRequested + overdue,
    },
    submissions: {
      total: totalSubmissions,
      submitted: subSubmitted,
      underReview: subUnderReview,
      approved: subApproved,
      rejected: subRejected,
      superseded: subSuperseded,
    },
    period: {
      requestsCreated: periodRequestsCreated,
      submissionsCreated: periodSubmissionsCreated,
    },
  };
}

export async function getActivityAnalytics(query = {}) {
  const dateRange = parseAnalyticsDateRange(query);
  const { page, limit, skip } = parsePaginationParams(query, {
    defaultLimit: 15,
    maxLimit: 50,
  });

  const periodMatch = buildCreatedAtMatch(dateRange, 'createdAt');
  const filter = { scope: 'FIRM', ...periodMatch };

  const [logs, total, breakdownRows] = await Promise.all([
    ActivityLog.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .select('firmId action actionType userRole createdAt')
      .lean(),
    ActivityLog.countDocuments(filter),
    ActivityLog.aggregate([
      {
        $match: {
          ...filter,
          actionType: {
            $in: [
              'UPLOAD_DOCUMENT_FILE',
              'CREATE_CLIENT',
              'DOCUMENT_REQUEST_CREATED',
              'DOCUMENT_REQUEST_SUBMITTED',
            ],
          },
        },
      },
      { $group: { _id: '$actionType', count: { $sum: 1 } } },
    ]),
  ]);

  const firmIds = [
    ...new Set(logs.map((l) => (l.firmId ? l.firmId.toString() : null)).filter(Boolean)),
  ];
  const firms = firmIds.length
    ? await Firm.find({ _id: { $in: firmIds } })
        .select('firmCode firmName')
        .lean()
    : [];
  const firmMap = new Map(firms.map((f) => [f._id.toString(), f]));
  const breakdownMap = new Map(breakdownRows.map((r) => [r._id, r.count]));

  return {
    dateRange: {
      preset: dateRange.preset,
      startDate: dateRange.startDate ? dateRange.startDate.toISOString() : null,
      endDate: dateRange.endDate ? dateRange.endDate.toISOString() : null,
    },
    breakdown: {
      documentUploads: breakdownMap.get('UPLOAD_DOCUMENT_FILE') || 0,
      clientsCreated: breakdownMap.get('CREATE_CLIENT') || 0,
      requestsCreated: breakdownMap.get('DOCUMENT_REQUEST_CREATED') || 0,
      submissionsRecorded: breakdownMap.get('DOCUMENT_REQUEST_SUBMITTED') || 0,
    },
    items: logs.map((log) => {
      const f = log.firmId ? firmMap.get(log.firmId.toString()) : null;
      return {
        id: log._id.toString(),
        firmId: log.firmId ? log.firmId.toString() : null,
        firmCode: f?.firmCode || '—',
        firmName: f?.firmName || 'Unknown Firm',
        action: log.action,
        actionType: log.actionType,
        actorRole: log.userRole,
        createdAt: log.createdAt,
      };
    }),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}
