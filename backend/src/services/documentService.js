import mongoose from 'mongoose';
import { Document, DOCUMENT_CATEGORIES } from '../models/Document.js';
import { DocumentRequestSubmission } from '../models/DocumentRequestSubmission.js';
import { Client } from '../models/Client.js';
import { logDocumentActivity } from './activityService.js';
import * as storageService from './storageService.js';
import { getPresignedUrlExpiry } from '../config/storage.js';
import { validateUploadedFile } from '../utils/fileValidation.js';
import {
  notifyDocumentArchived,
  notifyDocumentRestored,
  notifyDocumentUpdated,
  notifyDocumentUploaded,
} from './notificationService.js';

function assertValidObjectId(id, label = 'identifier') {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    const err = new Error(`Invalid ${label}.`);
    err.statusCode = 400;
    throw err;
  }
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function toDocumentDTO(doc) {
  const clientObj =
    doc.clientId && typeof doc.clientId === 'object' && doc.clientId.fullName
      ? {
          id: doc.clientId._id.toString(),
          clientId: doc.clientId.clientId,
          fullName: doc.clientId.fullName,
          companyName: doc.clientId.companyName || '',
          clientType: doc.clientId.clientType,
          status: doc.clientId.status,
        }
      : null;

  const uploaderObj =
    doc.uploadedBy && typeof doc.uploadedBy === 'object' && doc.uploadedBy.name
      ? {
          id: doc.uploadedBy._id.toString(),
          name: doc.uploadedBy.name,
          role: doc.uploadedBy.role,
        }
      : null;

  return {
    id: doc._id.toString(),
    documentId: doc.documentId,
    title: doc.title,
    category: doc.category,
    financialYear: doc.financialYear || '',
    assessmentYear: doc.assessmentYear || '',
    description: doc.description || '',
    storageProvider: doc.storageProvider || null,
    fileName: doc.fileName || null,
    fileType: doc.fileType || null,
    contentType: doc.contentType || null,
    fileSize: doc.fileSize || null,
    checksum: doc.checksum || null,
    uploadedAt: doc.uploadedAt || null,
    uploadStatus: doc.uploadStatus || 'PENDING',
    status: doc.status,
    clientId: clientObj ? clientObj.id : doc.clientId?.toString(),
    client: clientObj,
    uploadedBy: uploaderObj,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

export async function createDocument({ user, payload = {} }) {
  const { clientId, title, category, financialYear, assessmentYear, description } = payload;

  assertValidObjectId(clientId, 'client ID');

  const client = await Client.findOne({
    _id: clientId,
    firmId: user.firmId,
    isDeleted: false,
  });

  if (!client) {
    const err = new Error('Referenced client not found in your firm.');
    err.statusCode = 404;
    throw err;
  }

  if (client.status !== 'ACTIVE') {
    const err = new Error('Cannot create document metadata for an inactive client.');
    err.statusCode = 400;
    throw err;
  }

  const doc = await Document.create({
    firmId: user.firmId,
    clientId: client._id,
    title: typeof title === 'string' ? title.trim() : title,
    category: typeof category === 'string' ? category.trim().toUpperCase() : category,
    financialYear: typeof financialYear === 'string' ? financialYear.trim() : '',
    assessmentYear: typeof assessmentYear === 'string' ? assessmentYear.trim() : '',
    description: typeof description === 'string' ? description.trim() : '',
    status: 'ACTIVE',
    uploadedBy: user.id,
  });

  await Client.updateOne({ _id: client._id }, { $inc: { totalDocuments: 1 } });

  await logDocumentActivity({
    firmId: user.firmId,
    user,
    action: 'Created document metadata',
    actionType: 'CREATE_DOCUMENT',
    document: doc,
    client,
    details: `${doc.documentId} · ${doc.category}`,
  });

  await doc.populate('clientId', 'clientId fullName companyName clientType status');
  await doc.populate('uploadedBy', 'name role');
  return toDocumentDTO(doc);
}

export async function listDocuments({ user, query = {} }) {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, parseInt(query.limit, 10) || 10));
  const search = typeof query.search === 'string' ? query.search.trim() : '';
  const category = typeof query.category === 'string' ? query.category.trim().toUpperCase() : '';
  const financialYear =
    typeof query.financialYear === 'string' ? query.financialYear.trim() : '';
  const assessmentYear =
    typeof query.assessmentYear === 'string' ? query.assessmentYear.trim() : '';
  const requestedStatus =
    typeof query.status === 'string' ? query.status.trim().toUpperCase() : '';
  const clientId = typeof query.clientId === 'string' ? query.clientId.trim() : '';

  const filter = {
    firmId: user.firmId,
    status: requestedStatus === 'ARCHIVED' ? 'ARCHIVED' : 'ACTIVE',
  };

  if (clientId && clientId !== 'all') {
    assertValidObjectId(clientId, 'client ID');
    filter.clientId = new mongoose.Types.ObjectId(clientId);
  }

  if (category && category !== 'ALL') {
    if (!DOCUMENT_CATEGORIES.includes(category)) {
      const err = new Error('Invalid category filter.');
      err.statusCode = 400;
      throw err;
    }
    filter.category = category;
  }

  if (financialYear && financialYear !== 'all') {
    filter.financialYear = financialYear;
  }

  if (assessmentYear && assessmentYear !== 'all') {
    filter.assessmentYear = assessmentYear;
  }

  if (search) {
    const regex = new RegExp(escapeRegex(search), 'i');
    const matchingClients = await Client.find({
      firmId: user.firmId,
      isDeleted: false,
      $or: [{ fullName: regex }, { companyName: regex }, { clientId: regex }],
    })
      .select('_id')
      .lean();

    const matchingClientIds = matchingClients.map((c) => c._id);
    filter.$or = [
      { title: regex },
      { documentId: regex },
      ...(matchingClientIds.length > 0 ? [{ clientId: { $in: matchingClientIds } }] : []),
    ];
  }

  const startOfMonth = new Date();
  startOfMonth.setDate(1);
  startOfMonth.setHours(0, 0, 0, 0);

  const firmObjectId = new mongoose.Types.ObjectId(user.firmId);

  const [
    items,
    total,
    totalActiveDocs,
    createdThisMonth,
    uploadedThisMonth,
    pendingUploads,
    archivedDocuments,
    categoryAgg,
  ] = await Promise.all([
    Document.find(filter)
      .populate('clientId', 'clientId fullName companyName clientType status')
      .populate('uploadedBy', 'name role')
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Document.countDocuments(filter),
    Document.countDocuments({ firmId: firmObjectId, status: 'ACTIVE' }),
    Document.countDocuments({
      firmId: firmObjectId,
      status: 'ACTIVE',
      createdAt: { $gte: startOfMonth },
    }),
    Document.countDocuments({
      firmId: firmObjectId,
      status: 'ACTIVE',
      uploadStatus: 'UPLOADED',
      uploadedAt: { $gte: startOfMonth },
    }),
    Document.countDocuments({
      firmId: firmObjectId,
      status: 'ACTIVE',
      uploadStatus: { $in: ['PENDING', 'FAILED'] },
    }),
    Document.countDocuments({ firmId: firmObjectId, status: 'ARCHIVED' }),
    Document.aggregate([
      { $match: { firmId: firmObjectId, status: 'ACTIVE' } },
      { $group: { _id: '$category', count: { $sum: 1 } } },
    ]),
  ]);

  const categoryDistribution = categoryAgg.reduce((acc, row) => {
    acc[row._id] = row.count;
    return acc;
  }, {});

  return {
    documents: items.map(toDocumentDTO),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
    summary: {
      totalDocuments: totalActiveDocs,
      createdThisMonth,
      uploadedThisMonth,
      pendingUploads,
      archivedDocuments,
      categoryDistribution,
    },
  };
}

export async function getDocumentById({ user, id }) {
  assertValidObjectId(id, 'document ID');

  const doc = await Document.findOne({
    _id: id,
    firmId: user.firmId,
  })
    .populate('clientId', 'clientId fullName companyName clientType status')
    .populate('uploadedBy', 'name role');

  if (!doc) {
    const err = new Error('Document not found.');
    err.statusCode = 404;
    throw err;
  }

  return toDocumentDTO(doc);
}

export async function updateDocumentById({ user, id, payload = {} }) {
  assertValidObjectId(id, 'document ID');

  const doc = await Document.findOne({
    _id: id,
    firmId: user.firmId,
  });

  if (!doc) {
    const err = new Error('Document not found.');
    err.statusCode = 404;
    throw err;
  }

  const writableFields = ['title', 'category', 'financialYear', 'assessmentYear', 'description'];
  let hasMeaningfulChange = false;
  for (const field of writableFields) {
    if (payload[field] !== undefined) {
      let value = typeof payload[field] === 'string' ? payload[field].trim() : payload[field];
      if (field === 'category' && typeof value === 'string') {
        value = value.toUpperCase();
      }
      if ((doc[field] ?? '') !== (value ?? '')) {
        hasMeaningfulChange = true;
      }
      doc[field] = value;
    }
  }

  await doc.save();

  const client = await Client.findOne({ _id: doc.clientId, firmId: user.firmId }).select(
    '_id fullName'
  );

  await logDocumentActivity({
    firmId: user.firmId,
    user,
    action: 'Updated document metadata',
    actionType: 'UPDATE_DOCUMENT',
    document: doc,
    client,
    details: `${doc.documentId}`,
  });

  if (hasMeaningfulChange && doc.status === 'ACTIVE') {
    await notifyDocumentUpdated({
      firmId: user.firmId,
      clientId: doc.clientId,
      document: doc,
      eventKey: `update:${doc._id}:${doc.updatedAt.getTime()}`,
    });
  }

  await doc.populate('clientId', 'clientId fullName companyName clientType status');
  await doc.populate('uploadedBy', 'name role');
  return toDocumentDTO(doc);
}

export async function archiveDocumentById({ user, id }) {
  assertValidObjectId(id, 'document ID');

  const doc = await Document.findOne({
    _id: id,
    firmId: user.firmId,
  });

  if (!doc) {
    const err = new Error('Document not found.');
    err.statusCode = 404;
    throw err;
  }

  if (doc.status !== 'ARCHIVED') {
    doc.status = 'ARCHIVED';
    await doc.save();
    await Client.updateOne(
      { _id: doc.clientId, totalDocuments: { $gt: 0 } },
      { $inc: { totalDocuments: -1 } }
    );

    const client = await Client.findOne({ _id: doc.clientId, firmId: user.firmId }).select(
      '_id fullName'
    );
    await logDocumentActivity({
      firmId: user.firmId,
      user,
      action: 'Archived document',
      actionType: 'ARCHIVE_DOCUMENT',
      document: doc,
      client,
      details: `${doc.documentId}`,
    });

    await notifyDocumentArchived({
      firmId: user.firmId,
      clientId: doc.clientId,
      document: doc,
      eventKey: `archive:${doc._id}:${doc.updatedAt.getTime()}`,
    });
  }

  await doc.populate('clientId', 'clientId fullName companyName clientType status');
  await doc.populate('uploadedBy', 'name role');
  return toDocumentDTO(doc);
}

export async function restoreDocumentById({ user, id }) {
  assertValidObjectId(id, 'document ID');

  const doc = await Document.findOne({
    _id: id,
    firmId: user.firmId,
  });

  if (!doc) {
    const err = new Error('Document not found.');
    err.statusCode = 404;
    throw err;
  }

  if (doc.status !== 'ACTIVE') {
    doc.status = 'ACTIVE';
    await doc.save();
    await Client.updateOne({ _id: doc.clientId }, { $inc: { totalDocuments: 1 } });

    const client = await Client.findOne({ _id: doc.clientId, firmId: user.firmId }).select(
      '_id fullName'
    );
    await logDocumentActivity({
      firmId: user.firmId,
      user,
      action: 'Restored document',
      actionType: 'RESTORE_DOCUMENT',
      document: doc,
      client,
      details: `${doc.documentId}`,
    });

    await notifyDocumentRestored({
      firmId: user.firmId,
      clientId: doc.clientId,
      document: doc,
      eventKey: `restore:${doc._id}:${doc.updatedAt.getTime()}`,
    });
  }

  await doc.populate('clientId', 'clientId fullName companyName clientType status');
  await doc.populate('uploadedBy', 'name role');
  return toDocumentDTO(doc);
}

export async function listClientDocuments({ user, clientId, query = {} }) {
  assertValidObjectId(clientId, 'client ID');

  const client = await Client.findOne({
    _id: clientId,
    firmId: user.firmId,
    isDeleted: false,
  }).select('_id clientId fullName companyName clientType status');

  if (!client) {
    const err = new Error('Client not found.');
    err.statusCode = 404;
    throw err;
  }

  return listDocuments({
    user,
    query: { ...query, clientId },
  });
}

export async function uploadDocumentFile({ user, id, file, storage = storageService }) {
  assertValidObjectId(id, 'document ID');

  if (!file) {
    const err = new Error('Please select a file to upload.');
    err.statusCode = 400;
    throw err;
  }

  const doc = await Document.findOne({ _id: id, firmId: user.firmId }).select('+storageKey');
  if (!doc) {
    const err = new Error('Document not found.');
    err.statusCode = 404;
    throw err;
  }

  if (doc.status === 'ARCHIVED') {
    const err = new Error('Cannot upload a file to an archived document.');
    err.statusCode = 400;
    throw err;
  }

  if (doc.uploadStatus === 'UPLOADED' && doc.storageKey) {
    const err = new Error('Document already has an attached file. Delete the existing file first.');
    err.statusCode = 409;
    throw err;
  }

  const client = await Client.findOne({
    _id: doc.clientId,
    firmId: user.firmId,
    isDeleted: false,
  });

  if (!client) {
    const err = new Error('Associated client not found or has been deleted.');
    err.statusCode = 404;
    throw err;
  }

  let validated;
  let uploadedKey = null;

  try {
    validated = await validateUploadedFile(file.path, file.originalname, file.size);

    const uploadRes = await storage.uploadFile({
      filePath: file.path,
      contentType: validated.contentType,
      firmId: user.firmId,
      clientId: client._id.toString(),
      documentId: doc._id.toString(),
      extension: validated.extension,
    });
    uploadedKey = uploadRes.storageKey;

    doc.storageProvider = uploadRes.storageProvider;
    doc.storageKey = uploadRes.storageKey;
    doc.fileName = validated.sanitizedName;
    doc.fileType = validated.extension;
    doc.contentType = validated.contentType;
    doc.fileSize = file.size;
    doc.checksum = validated.checksum;
    doc.uploadedAt = new Date();
    doc.uploadStatus = 'UPLOADED';
    doc.uploadedBy = user.id;

    try {
      await doc.save();
    } catch (dbErr) {
      // Roll back B2 object if MongoDB save fails
      await storage.deleteFile(uploadedKey).catch(() => {});
      throw dbErr;
    }

    await logDocumentActivity({
      firmId: user.firmId,
      user,
      action: 'Uploaded document file',
      actionType: 'UPLOAD_DOCUMENT_FILE',
      document: doc,
      client,
      details: `${doc.documentId} · ${validated.sanitizedName} (${file.size} bytes)`,
    });

    await notifyDocumentUploaded({
      firmId: user.firmId,
      clientId: client._id,
      document: doc,
      eventKey: `upload:${doc._id}:${doc.checksum || doc.uploadedAt.getTime()}`,
    });

    await doc.populate('clientId', 'clientId fullName companyName clientType status');
    await doc.populate('uploadedBy', 'name role');
    return toDocumentDTO(doc);
  } catch (err) {
    if (!uploadedKey) {
      doc.uploadStatus = 'FAILED';
      await doc.save().catch(() => {});
    }
    await logDocumentActivity({
      firmId: user.firmId,
      user,
      action: 'Document file upload failed',
      actionType: 'DOCUMENT_UPLOAD_FAILED',
      document: doc,
      client,
      details: `${doc.documentId} · ${err.message}`,
    });
    throw err;
  }
}

export async function getDocumentDownloadUrl({ user, id, storage = storageService }) {
  assertValidObjectId(id, 'document ID');

  const doc = await Document.findOne({ _id: id, firmId: user.firmId }).select('+storageKey');
  if (!doc) {
    const err = new Error('Document not found.');
    err.statusCode = 404;
    throw err;
  }

  if (doc.uploadStatus !== 'UPLOADED' || !doc.storageKey) {
    const err = new Error('No file is attached to this document.');
    err.statusCode = 404;
    throw err;
  }

  const client = await Client.findOne({
    _id: doc.clientId,
    firmId: user.firmId,
    isDeleted: false,
  }).select('_id fullName');

  if (!client) {
    const err = new Error('Associated client not found.');
    err.statusCode = 404;
    throw err;
  }

  const { downloadUrl, expiresIn } = await storage.createDownloadUrl({
    storageKey: doc.storageKey,
    fileName: doc.fileName,
    contentType: doc.contentType,
    expiresInSeconds: getPresignedUrlExpiry(),
    expectedFirmId: user.firmId,
  });

  await logDocumentActivity({
    firmId: user.firmId,
    user,
    action: 'Issued secure download link',
    actionType: 'DOWNLOAD_DOCUMENT_FILE',
    document: doc,
    client,
    details: `${doc.documentId} · ${doc.fileName}`,
  });

  return {
    downloadUrl,
    fileName: doc.fileName,
    contentType: doc.contentType,
    fileSize: doc.fileSize,
    expiresIn,
  };
}

function parseCsvRows(text, maxRows = 100) {
  const lines = text.split(/\r?\n/).filter((line) => line.trim().length > 0).slice(0, maxRows);
  return lines.map((line) => {
    const cells = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i += 1) {
      const ch = line[i];
      if (ch === '"') {
        inQuotes = !inQuotes;
      } else if (ch === ',' && !inQuotes) {
        cells.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    cells.push(current.trim());
    return cells;
  });
}

export async function getDocumentPreview({ user, id, storage = storageService }) {
  assertValidObjectId(id, 'document ID');

  const doc = await Document.findOne({ _id: id, firmId: user.firmId }).select('+storageKey');
  if (!doc) {
    const err = new Error('Document not found.');
    err.statusCode = 404;
    throw err;
  }

  if (doc.uploadStatus !== 'UPLOADED' || !doc.storageKey) {
    const err = new Error('No uploaded file is available for preview.');
    err.statusCode = 404;
    throw err;
  }

  const client = await Client.findOne({
    _id: doc.clientId,
    firmId: user.firmId,
    isDeleted: false,
  }).select('_id fullName');

  if (!client) {
    const err = new Error('Associated client not found.');
    err.statusCode = 404;
    throw err;
  }

  const ext = (doc.fileType || '').toLowerCase();
  const previewableExts = new Set(['pdf', 'jpg', 'jpeg', 'png', 'csv']);
  const previewSupported = previewableExts.has(ext);

  const { downloadUrl: previewUrl, expiresIn } = await storage.createDownloadUrl({
    storageKey: doc.storageKey,
    fileName: doc.fileName,
    contentType: doc.contentType,
    expiresInSeconds: getPresignedUrlExpiry(),
    disposition: previewSupported ? 'inline' : 'attachment',
    expectedFirmId: user.firmId,
  });

  let csvRows = null;
  if (ext === 'csv' && typeof storage.getFileTextPreview === 'function') {
    try {
      const text = await storage.getFileTextPreview(doc.storageKey, 256 * 1024, user.firmId);
      csvRows = parseCsvRows(text, 100);
    } catch {
      csvRows = null;
    }
  }

  await logDocumentActivity({
    firmId: user.firmId,
    user,
    action: 'Previewed document',
    actionType: 'VIEW_DOCUMENT',
    document: doc,
    client,
    details: `${doc.documentId} · ${doc.fileName}`,
  });

  return {
    previewUrl,
    previewSupported,
    previewType: ext,
    fileName: doc.fileName,
    contentType: doc.contentType,
    fileSize: doc.fileSize,
    expiresIn,
    ...(csvRows ? { csvRows } : {}),
  };
}

export async function deleteDocumentFile({ user, id, storage = storageService }) {
  assertValidObjectId(id, 'document ID');

  const doc = await Document.findOne({ _id: id, firmId: user.firmId }).select('+storageKey');
  if (!doc) {
    const err = new Error('Document not found.');
    err.statusCode = 404;
    throw err;
  }

  if (!doc.storageKey && !doc.fileName) {
    const err = new Error('No file is attached to this document.');
    err.statusCode = 404;
    throw err;
  }

  const previousFileName = doc.fileName;
  if (doc.storageKey) {
    const [otherDocRef, submissionRef] = await Promise.all([
      Document.exists({ _id: { $ne: doc._id }, storageKey: doc.storageKey }),
      DocumentRequestSubmission.exists({ storageKey: doc.storageKey }),
    ]);
    if (!otherDocRef && !submissionRef) {
      await storage.deleteFile(doc.storageKey, user.firmId);
    }
  }

  doc.storageProvider = null;
  doc.storageKey = null;
  doc.fileName = null;
  doc.fileType = null;
  doc.contentType = null;
  doc.fileSize = null;
  doc.checksum = null;
  doc.uploadedAt = null;
  doc.uploadStatus = 'PENDING';
  await doc.save();

  const client = await Client.findOne({
    _id: doc.clientId,
    firmId: user.firmId,
  }).select('_id fullName');

  await logDocumentActivity({
    firmId: user.firmId,
    user,
    action: 'Deleted document file',
    actionType: 'DELETE_DOCUMENT_FILE',
    document: doc,
    client,
    details: `${doc.documentId} · ${previousFileName || 'file'}`,
  });

  await doc.populate('clientId', 'clientId fullName companyName clientType status');
  await doc.populate('uploadedBy', 'name role');
  return toDocumentDTO(doc);
}
