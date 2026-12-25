import mongoose from 'mongoose';
import { Client } from '../models/Client.js';
import { Document, DOCUMENT_CATEGORIES } from '../models/Document.js';
import { User } from '../models/User.js';
import * as storageService from './storageService.js';
import { getPresignedUrlExpiry } from '../config/storage.js';
import { logClientActivity, logDocumentActivity } from './activityService.js';
import { sanitizeFileName } from '../utils/fileValidation.js';

const PREVIEWABLE_EXTENSIONS = new Set(['pdf', 'jpg', 'jpeg', 'png']);

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function maskPan(pan) {
  if (!pan) return '';
  if (pan.length < 4) return 'XXXX';
  return `${'X'.repeat(pan.length - 4)}${pan.slice(-4)}`;
}

function toSafeClientDocumentDTO(doc) {
  const ext = (doc.fileType || '').toLowerCase();
  const hasFile = doc.uploadStatus === 'UPLOADED' && Boolean(doc.fileName);
  return {
    id: doc._id.toString(),
    documentId: doc.documentId,
    title: doc.title,
    category: doc.category,
    financialYear: doc.financialYear || '',
    assessmentYear: doc.assessmentYear || '',
    description: doc.description || '',
    fileName: hasFile ? doc.fileName : null,
    fileType: hasFile ? doc.fileType : null,
    fileSize: hasFile ? doc.fileSize : null,
    uploadedAt: hasFile ? doc.uploadedAt : null,
    uploadStatus: doc.uploadStatus || 'PENDING',
    previewSupported: hasFile && PREVIEWABLE_EXTENSIONS.has(ext),
    createdAt: doc.createdAt,
  };
}

/**
 * Resolves and verifies the active Client record strictly from req.user.clientId & req.user.firmId.
 * Never trusts any clientId from request params, query, or body.
 */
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

export async function getClientDashboardData({ user }) {
  const client = await resolveAuthenticatedClient(user);

  const baseFilter = {
    firmId: client.firmId,
    clientId: client._id,
    status: 'ACTIVE',
  };

  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

  const [totalDocuments, availableDocuments, recentDocumentsCount, financialYears, recentDocs] =
    await Promise.all([
      Document.countDocuments(baseFilter),
      Document.countDocuments({
        ...baseFilter,
        uploadStatus: 'UPLOADED',
        fileName: { $ne: null },
      }),
      Document.countDocuments({
        ...baseFilter,
        createdAt: { $gte: thirtyDaysAgo },
      }),
      Document.distinct('financialYear', {
        ...baseFilter,
        financialYear: { $ne: '' },
      }),
      Document.find(baseFilter)
        .sort({ createdAt: -1 })
        .limit(5)
        .select('-storageKey -storageProvider -checksum -uploadedBy -__v')
        .lean(),
    ]);

  const sortedYears = financialYears.filter(Boolean).sort((a, b) => b.localeCompare(a));

  return {
    client: {
      clientId: client.clientId,
      fullName: client.fullName,
      companyName: client.companyName || '',
      clientType: client.clientType,
      email: client.email,
    },
    summary: {
      totalDocuments,
      availableDocuments,
      recentDocumentsCount,
      financialYearsCount: sortedYears.length,
      financialYears: sortedYears,
    },
    recentDocuments: recentDocs.map(toSafeClientDocumentDTO),
  };
}

export async function listMyDocuments({ user, query = {} }) {
  const client = await resolveAuthenticatedClient(user);

  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, parseInt(query.limit, 10) || 10));
  const search = typeof query.search === 'string' ? query.search.trim() : '';
  const category = typeof query.category === 'string' ? query.category.trim().toUpperCase() : '';
  const financialYear =
    typeof query.financialYear === 'string' ? query.financialYear.trim() : '';
  const sortOrder = query.sort === 'oldest' ? 1 : -1;

  const filter = {
    firmId: client.firmId,
    clientId: client._id,
    status: 'ACTIVE',
  };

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

  if (search) {
    const regex = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ title: regex }, { documentId: regex }];
  }

  const [items, total] = await Promise.all([
    Document.find(filter)
      .sort({ createdAt: sortOrder })
      .skip((page - 1) * limit)
      .limit(limit)
      .select('-storageKey -storageProvider -checksum -uploadedBy -__v')
      .lean(),
    Document.countDocuments(filter),
  ]);

  return {
    documents: items.map(toSafeClientDocumentDTO),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

export async function getMyDocumentById({ user, documentId }) {
  const client = await resolveAuthenticatedClient(user);

  if (!mongoose.Types.ObjectId.isValid(documentId)) {
    const err = new Error('Document not found.');
    err.statusCode = 404;
    throw err;
  }

  const doc = await Document.findOne({
    _id: documentId,
    firmId: client.firmId,
    clientId: client._id,
    status: 'ACTIVE',
  })
    .select('-storageKey -storageProvider -checksum -uploadedBy -__v')
    .lean();

  if (!doc) {
    const err = new Error('Document not found.');
    err.statusCode = 404;
    throw err;
  }

  await logDocumentActivity({
    firmId: client.firmId,
    user,
    action: 'Client viewed document details',
    actionType: 'CLIENT_PORTAL_DOCUMENT_VIEWED',
    document: doc,
    client,
    details: `${doc.documentId}`,
  });

  return toSafeClientDocumentDTO(doc);
}

export async function getMyDocumentPreview({ user, documentId, storage = storageService }) {
  const client = await resolveAuthenticatedClient(user);

  if (!mongoose.Types.ObjectId.isValid(documentId)) {
    const err = new Error('Document not found.');
    err.statusCode = 404;
    throw err;
  }

  const doc = await Document.findOne({
    _id: documentId,
    firmId: client.firmId,
    clientId: client._id,
    status: 'ACTIVE',
  }).select('+storageKey');

  if (!doc) {
    const err = new Error('Document not found.');
    err.statusCode = 404;
    throw err;
  }

  if (doc.uploadStatus !== 'UPLOADED' || !doc.storageKey || !doc.fileName) {
    const err = new Error('No file is available for this document.');
    err.statusCode = 404;
    throw err;
  }

  const ext = (doc.fileType || '').toLowerCase();
  const previewSupported = PREVIEWABLE_EXTENSIONS.has(ext);

  if (!previewSupported) {
    return {
      previewSupported: false,
      previewType: ext,
      fileName: sanitizeFileName(doc.fileName),
      contentType: doc.contentType,
      fileSize: doc.fileSize,
      previewUrl: null,
      expiresIn: 0,
      message: `Inline preview is not supported for .${ext.toUpperCase()} files. Please download the file to view it.`,
    };
  }

  const expirySeconds = Math.min(60, getPresignedUrlExpiry());
  const { downloadUrl: previewUrl, expiresIn } = await storage.createDownloadUrl({
    storageKey: doc.storageKey,
    fileName: sanitizeFileName(doc.fileName),
    contentType: doc.contentType,
    expiresInSeconds: expirySeconds,
    disposition: 'inline',
    expectedFirmId: client.firmId,
  });

  await logDocumentActivity({
    firmId: client.firmId,
    user,
    action: 'Client previewed document',
    actionType: 'CLIENT_PORTAL_DOCUMENT_PREVIEWED',
    document: doc,
    client,
    details: `${doc.documentId} · ${doc.fileName}`,
  });

  return {
    previewSupported: true,
    previewType: ext,
    previewUrl,
    fileName: sanitizeFileName(doc.fileName),
    contentType: doc.contentType,
    fileSize: doc.fileSize,
    expiresIn,
  };
}

export async function getMyDocumentDownload({ user, documentId, storage = storageService }) {
  const client = await resolveAuthenticatedClient(user);

  if (!mongoose.Types.ObjectId.isValid(documentId)) {
    const err = new Error('Document not found.');
    err.statusCode = 404;
    throw err;
  }

  const doc = await Document.findOne({
    _id: documentId,
    firmId: client.firmId,
    clientId: client._id,
    status: 'ACTIVE',
  }).select('+storageKey');

  if (!doc) {
    const err = new Error('Document not found.');
    err.statusCode = 404;
    throw err;
  }

  if (doc.uploadStatus !== 'UPLOADED' || !doc.storageKey || !doc.fileName) {
    const err = new Error('No file is available for download.');
    err.statusCode = 404;
    throw err;
  }

  const safeName = sanitizeFileName(doc.fileName);
  const expirySeconds = Math.min(60, getPresignedUrlExpiry());

  const { downloadUrl, expiresIn } = await storage.createDownloadUrl({
    storageKey: doc.storageKey,
    fileName: safeName,
    contentType: doc.contentType,
    expiresInSeconds: expirySeconds,
    disposition: 'attachment',
    expectedFirmId: client.firmId,
  });

  await logDocumentActivity({
    firmId: client.firmId,
    user,
    action: 'Client downloaded document',
    actionType: 'CLIENT_PORTAL_DOCUMENT_DOWNLOADED',
    document: doc,
    client,
    details: `${doc.documentId} · ${safeName}`,
  });

  return {
    downloadUrl,
    fileName: safeName,
    contentType: doc.contentType,
    fileSize: doc.fileSize,
    expiresIn,
  };
}

export async function getMyProfile({ user }) {
  const client = await resolveAuthenticatedClient(user);
  const portalUser = await User.findById(user.id).select('accountStatus lastLoginAt').lean();

  await logClientActivity({
    firmId: client.firmId,
    user,
    action: 'Client viewed profile',
    actionType: 'CLIENT_PORTAL_PROFILE_VIEWED',
    client,
    details: `${client.clientId}`,
  });

  return {
    clientId: client.clientId,
    fullName: client.fullName,
    email: client.email,
    phone: client.phone,
    companyName: client.companyName || '',
    clientType: client.clientType,
    city: client.city,
    state: client.state,
    panMasked: maskPan(client.panNumber),
    accountStatus: portalUser?.accountStatus || user.accountStatus || 'ACTIVE',
    lastLoginAt: portalUser?.lastLoginAt || user.lastLoginAt || null,
  };
}
