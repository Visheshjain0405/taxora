import crypto from 'node:crypto';
import path from 'node:path';
import mongoose from 'mongoose';
import { BulkUploadBatch } from '../models/BulkUploadBatch.js';
import { Client } from '../models/Client.js';
import { Document, DOCUMENT_CATEGORIES } from '../models/Document.js';
import { getMaxUploadSizeBytes } from '../config/storage.js';
import { EXTENSION_MIME_MAP, sanitizeFileName, validateUploadedFile } from '../utils/fileValidation.js';
import { logDocumentActivity } from './activityService.js';
import { notifyDocumentUploaded } from './notificationService.js';
import * as storageService from './storageService.js';

export const MAX_BULK_BATCH_FILES = 500;
const YEAR_FORMAT_REGEX = /^\d{4}-\d{2}$/;

function createBatchId() {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const randPart = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `TXB-${datePart}-${randPart}`;
}

function deriveDefaultTitle(fileName) {
  const base = path.basename(String(fileName || 'Document'), path.extname(String(fileName || '')));
  const cleaned = base.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
  return (cleaned || 'Uploaded Document').slice(0, 180);
}

function toBatchDTO(batch) {
  return {
    id: batch._id.toString(),
    batchId: batch.batchId,
    status: batch.status,
    totalFiles: batch.totalFiles,
    successCount: batch.successCount,
    failedCount: batch.failedCount,
    pendingCount: batch.pendingCount,
    cancelledCount: batch.cancelledCount || 0,
    completedAt: batch.completedAt || null,
    createdAt: batch.createdAt,
    updatedAt: batch.updatedAt,
    items: (batch.items || []).map((item) => ({
      itemKey: item.itemKey,
      originalFileName: item.originalFileName,
      sanitizedFileName: item.sanitizedFileName,
      fileSize: item.fileSize,
      contentType: item.contentType || '',
      clientId: item.clientId ? item.clientId.toString() : null,
      category: item.category,
      financialYear: item.financialYear || '',
      assessmentYear: item.assessmentYear || '',
      title: item.title,
      description: item.description || '',
      status: item.status,
      documentId: item.documentId ? item.documentId.toString() : null,
      errorMessage: item.errorMessage || '',
      attempts: item.attempts || 0,
      updatedAt: item.updatedAt,
    })),
  };
}

async function recalculateBatchSummary(batchId, firmId) {
  const fresh = await BulkUploadBatch.findOne({ batchId, firmId }).lean();
  if (!fresh) return null;

  let successCount = 0;
  let failedCount = 0;
  let pendingCount = 0;
  let cancelledCount = 0;

  for (const item of fresh.items || []) {
    if (item.status === 'UPLOADED') successCount += 1;
    else if (item.status === 'FAILED') failedCount += 1;
    else if (item.status === 'CANCELLED') cancelledCount += 1;
    else pendingCount += 1;
  }

  let status = 'IN_PROGRESS';
  let completedAt = null;

  if (pendingCount === 0) {
    completedAt = new Date();
    if (cancelledCount > 0 && successCount === 0 && failedCount === 0) {
      status = 'CANCELLED';
    } else if (failedCount > 0 || cancelledCount > 0) {
      status = 'COMPLETED_WITH_ERRORS';
    } else {
      status = 'COMPLETED';
    }
  } else if (successCount === 0 && failedCount === 0 && cancelledCount === 0) {
    status = 'CREATED';
  }

  const updated = await BulkUploadBatch.findOneAndUpdate(
    { batchId, firmId },
    {
      $set: {
        successCount,
        failedCount,
        pendingCount,
        cancelledCount,
        status,
        completedAt,
      },
    },
    { new: true }
  ).lean();

  return updated;
}

export async function validateBulkItems({ firmId, items }) {
  if (!Array.isArray(items) || items.length === 0) {
    const err = new Error('At least one file item is required for bulk upload.');
    err.statusCode = 400;
    throw err;
  }

  if (items.length > MAX_BULK_BATCH_FILES) {
    const err = new Error(`Bulk upload supports at most ${MAX_BULK_BATCH_FILES} files per batch.`);
    err.statusCode = 400;
    throw err;
  }

  const maxBytes = getMaxUploadSizeBytes();
  const maxMb = Math.round(maxBytes / (1024 * 1024));

  // Collect valid ObjectIds to verify firm ownership in a single query
  const candidateClientIds = [
    ...new Set(
      items
        .map((it) => String(it?.clientId || '').trim())
        .filter((id) => mongoose.Types.ObjectId.isValid(id))
    ),
  ];

  const ownedClients =
    candidateClientIds.length > 0
      ? await Client.find({
          _id: { $in: candidateClientIds },
          firmId,
          isDeleted: false,
        })
          .select('_id status fullName clientId')
          .lean()
      : [];

  const clientMap = new Map(ownedClients.map((c) => [c._id.toString(), c]));

  const seenKeys = new Set();
  const seenFileSignatures = new Set();
  const results = [];
  const normalizedItems = [];

  for (let i = 0; i < items.length; i += 1) {
    const raw = items[i] || {};
    const errors = [];

    const itemKey = String(raw.itemKey || `item-${i + 1}`).trim();
    if (!itemKey || itemKey.length > 120) {
      errors.push('Invalid item identifier.');
    } else if (seenKeys.has(itemKey)) {
      errors.push('Duplicate item identifier in batch.');
    } else {
      seenKeys.add(itemKey);
    }

    const originalFileName = String(raw.fileName || raw.originalFileName || '').trim();
    const sanitizedFileName = sanitizeFileName(originalFileName);
    const ext = path.extname(sanitizedFileName).replace('.', '').toLowerCase();
    const fileSize = Number(raw.fileSize || 0);

    if (!originalFileName) {
      errors.push('File name is required.');
    } else if (!ext || !EXTENSION_MIME_MAP[ext]) {
      errors.push('Unsupported file format.');
    }

    if (!Number.isFinite(fileSize) || fileSize <= 0) {
      errors.push('File is empty or has an invalid size.');
    } else if (fileSize > maxBytes) {
      errors.push(`File exceeds maximum allowed size of ${maxMb} MB.`);
    }

    const fileSig = `${originalFileName.toLowerCase()}::${fileSize}`;
    if (originalFileName && fileSize > 0) {
      if (seenFileSignatures.has(fileSig)) {
        errors.push('Duplicate file detected in batch.');
      } else {
        seenFileSignatures.add(fileSig);
      }
    }

    const clientIdStr = String(raw.clientId || '').trim();
    if (!clientIdStr) {
      errors.push('Client assignment is required.');
    } else if (!mongoose.Types.ObjectId.isValid(clientIdStr)) {
      errors.push('Invalid client identifier.');
    } else {
      const client = clientMap.get(clientIdStr);
      if (!client) {
        errors.push('Assigned client was not found in your firm.');
      } else if (client.status !== 'ACTIVE') {
        errors.push('Assigned client is inactive.');
      }
    }

    const category = String(raw.category || '').trim().toUpperCase();
    if (!category || !DOCUMENT_CATEGORIES.includes(category)) {
      errors.push('Invalid document category.');
    }

    const financialYear = String(raw.financialYear || '').trim();
    if (financialYear && !YEAR_FORMAT_REGEX.test(financialYear)) {
      errors.push('Financial year must follow YYYY-YY format.');
    }

    const assessmentYear = String(raw.assessmentYear || '').trim();
    if (assessmentYear && !YEAR_FORMAT_REGEX.test(assessmentYear)) {
      errors.push('Assessment year must follow YYYY-YY format.');
    }

    const title = String(raw.title || '').trim() || deriveDefaultTitle(originalFileName);
    const description = String(raw.description || '').trim().slice(0, 1000);

    const isValid = errors.length === 0;
    results.push({
      itemKey,
      fileName: originalFileName,
      valid: isValid,
      errors,
    });

    if (isValid) {
      normalizedItems.push({
        itemKey,
        originalFileName: originalFileName.slice(0, 255),
        sanitizedFileName: sanitizedFileName.slice(0, 255),
        fileSize,
        contentType: EXTENSION_MIME_MAP[ext] || '',
        clientId: new mongoose.Types.ObjectId(clientIdStr),
        category,
        financialYear,
        assessmentYear,
        title: title.slice(0, 180),
        description,
        status: 'PENDING',
        documentId: null,
        errorMessage: '',
        attempts: 0,
        updatedAt: new Date(),
      });
    }
  }

  const invalidCount = results.filter((r) => !r.valid).length;
  return {
    valid: invalidCount === 0,
    summary: {
      total: results.length,
      validCount: results.length - invalidCount,
      invalidCount,
    },
    results,
    normalizedItems,
  };
}

export async function createBulkBatch({ user, items }) {
  const validation = await validateBulkItems({ firmId: user.firmId, items });

  if (!validation.valid) {
    const firstInvalid = validation.results.find((r) => !r.valid);
    const err = new Error(
      firstInvalid?.errors?.[0] || 'One or more files in the batch failed validation.'
    );
    err.statusCode = 400;
    err.validationResults = validation.results;
    throw err;
  }

  const batchId = createBatchId();
  const batch = await BulkUploadBatch.create({
    batchId,
    firmId: user.firmId,
    createdBy: user.id,
    status: 'CREATED',
    totalFiles: validation.normalizedItems.length,
    successCount: 0,
    failedCount: 0,
    pendingCount: validation.normalizedItems.length,
    cancelledCount: 0,
    items: validation.normalizedItems,
  });

  await logDocumentActivity({
    firmId: user.firmId,
    user,
    action: 'Created bulk document upload batch',
    actionType: 'BULK_UPLOAD_BATCH_CREATED',
    details: `${batchId} · ${batch.totalFiles} files`,
  });

  return toBatchDTO(batch);
}

export async function getBulkBatchStatus({ user, batchId }) {
  const normalizedBatchId = String(batchId || '').trim().toUpperCase();
  const batch = await BulkUploadBatch.findOne({
    batchId: normalizedBatchId,
    firmId: user.firmId,
  }).lean();

  if (!batch) {
    const err = new Error('Bulk upload batch not found.');
    err.statusCode = 404;
    throw err;
  }

  return toBatchDTO(batch);
}

export async function uploadBulkBatchItem({
  user,
  batchId,
  itemKey,
  file,
  storage = storageService,
}) {
  const normalizedBatchId = String(batchId || '').trim().toUpperCase();
  const normalizedItemKey = String(itemKey || '').trim();

  if (!normalizedItemKey) {
    const err = new Error('itemKey is required.');
    err.statusCode = 400;
    throw err;
  }

  if (!file || !file.path) {
    const err = new Error('No file was provided in the upload request.');
    err.statusCode = 400;
    throw err;
  }

  const batch = await BulkUploadBatch.findOne({
    batchId: normalizedBatchId,
    firmId: user.firmId,
  }).lean();

  if (!batch) {
    const err = new Error('Bulk upload batch not found.');
    err.statusCode = 404;
    throw err;
  }

  const item = (batch.items || []).find((it) => it.itemKey === normalizedItemKey);
  if (!item) {
    const err = new Error('Batch item not found.');
    err.statusCode = 404;
    throw err;
  }

  // Idempotency: never duplicate already-uploaded documents
  if (item.status === 'UPLOADED' && item.documentId) {
    const updatedBatch = await recalculateBatchSummary(normalizedBatchId, user.firmId);
    return {
      alreadyUploaded: true,
      item: (updatedBatch?.items || []).find((it) => it.itemKey === normalizedItemKey) || item,
      batch: toBatchDTO(updatedBatch || batch),
    };
  }

  if (item.status === 'CANCELLED') {
    const err = new Error('This batch item was cancelled.');
    err.statusCode = 409;
    throw err;
  }

  let uploadedStorageKey = null;

  try {
    // Re-verify client ownership in the authenticated firm
    const client = await Client.findOne({
      _id: item.clientId,
      firmId: user.firmId,
      isDeleted: false,
    }).select('_id fullName status');

    if (!client) {
      const err = new Error('Assigned client not found in your firm.');
      err.statusCode = 404;
      throw err;
    }

    if (client.status !== 'ACTIVE') {
      const err = new Error('Cannot upload documents for an inactive client.');
      err.statusCode = 400;
      throw err;
    }

    const validation = await validateUploadedFile(
      file.path,
      item.originalFileName || file.originalname,
      file.size
    );

    const docObjectId = new mongoose.Types.ObjectId();

    const uploadRes = await storage.uploadFile({
      filePath: file.path,
      contentType: validation.contentType,
      firmId: user.firmId,
      clientId: client._id.toString(),
      documentId: docObjectId.toString(),
      extension: validation.extension,
    });
    uploadedStorageKey = uploadRes.storageKey;

    const doc = await Document.create({
      _id: docObjectId,
      firmId: user.firmId,
      clientId: client._id,
      title: item.title,
      category: item.category,
      financialYear: item.financialYear || '',
      assessmentYear: item.assessmentYear || '',
      description: item.description || '',
      status: 'ACTIVE',
      uploadedBy: user.id,
      storageProvider: uploadRes.storageProvider,
      storageKey: uploadRes.storageKey,
      fileName: validation.sanitizedName,
      fileType: validation.extension.toUpperCase(),
      contentType: validation.contentType,
      fileSize: file.size,
      checksum: validation.checksum,
      uploadedAt: new Date(),
      uploadStatus: 'UPLOADED',
    });

    await Client.updateOne({ _id: client._id }, { $inc: { totalDocuments: 1 } });

    await BulkUploadBatch.findOneAndUpdate(
      {
        batchId: normalizedBatchId,
        firmId: user.firmId,
        'items.itemKey': normalizedItemKey,
      },
      {
        $set: {
          'items.$.status': 'UPLOADED',
          'items.$.documentId': doc._id,
          'items.$.contentType': validation.contentType,
          'items.$.errorMessage': '',
          'items.$.updatedAt': new Date(),
        },
        $inc: {
          'items.$.attempts': 1,
        },
      }
    );

    await logDocumentActivity({
      firmId: user.firmId,
      user,
      action: 'Uploaded document via bulk upload',
      actionType: 'UPLOAD_DOCUMENT_FILE',
      document: doc,
      client,
      details: `${normalizedBatchId} · ${doc.documentId}`,
    });

    notifyDocumentUploaded({
      firmId: user.firmId,
      clientId: client._id,
      document: doc,
      eventKey: `upload:${doc._id}:${doc.checksum || doc.uploadedAt.getTime()}`,
    }).catch(() => {});

    const updatedBatch = await recalculateBatchSummary(normalizedBatchId, user.firmId);
    if (updatedBatch?.status === 'COMPLETED' || updatedBatch?.status === 'COMPLETED_WITH_ERRORS') {
      await logDocumentActivity({
        firmId: user.firmId,
        user,
        action: 'Completed bulk document upload batch',
        actionType: 'BULK_UPLOAD_BATCH_COMPLETED',
        details: `${normalizedBatchId} · ${updatedBatch.successCount}/${updatedBatch.totalFiles} uploaded`,
      });
    }

    return {
      alreadyUploaded: false,
      documentId: doc._id.toString(),
      documentCode: doc.documentId,
      item: (updatedBatch?.items || []).find((it) => it.itemKey === normalizedItemKey),
      batch: toBatchDTO(updatedBatch),
    };
  } catch (error) {
    // Clean up orphaned GCS object if MongoDB persistence failed
    if (uploadedStorageKey) {
      await storage.deleteFile(uploadedStorageKey, user.firmId).catch(() => {});
    }

    const safeMessage = String(error?.message || 'Upload failed.').slice(0, 300);

    await BulkUploadBatch.findOneAndUpdate(
      {
        batchId: normalizedBatchId,
        firmId: user.firmId,
        'items.itemKey': normalizedItemKey,
      },
      {
        $set: {
          'items.$.status': 'FAILED',
          'items.$.errorMessage': safeMessage,
          'items.$.updatedAt': new Date(),
        },
        $inc: {
          'items.$.attempts': 1,
        },
      }
    );

    await recalculateBatchSummary(normalizedBatchId, user.firmId);

    await logDocumentActivity({
      firmId: user.firmId,
      user,
      action: 'Bulk upload item failed',
      actionType: 'BULK_UPLOAD_ITEM_FAILED',
      details: `${normalizedBatchId} · ${normalizedItemKey}`,
    }).catch(() => {});

    throw error;
  }
}

export async function prepareBulkBatchRetry({ user, batchId, itemKeys = null }) {
  const normalizedBatchId = String(batchId || '').trim().toUpperCase();
  const batch = await BulkUploadBatch.findOne({
    batchId: normalizedBatchId,
    firmId: user.firmId,
  });

  if (!batch) {
    const err = new Error('Bulk upload batch not found.');
    err.statusCode = 404;
    throw err;
  }

  const keyFilter = Array.isArray(itemKeys) && itemKeys.length > 0 ? new Set(itemKeys) : null;
  let resetCount = 0;

  for (const item of batch.items) {
    if (item.status === 'FAILED' && (!keyFilter || keyFilter.has(item.itemKey))) {
      item.status = 'PENDING';
      item.errorMessage = '';
      item.updatedAt = new Date();
      resetCount += 1;
    }
  }

  if (resetCount === 0) {
    const err = new Error('No failed items are eligible for retry in this batch.');
    err.statusCode = 400;
    throw err;
  }

  batch.status = 'IN_PROGRESS';
  batch.completedAt = null;
  await batch.save();

  const updated = await recalculateBatchSummary(normalizedBatchId, user.firmId);
  return toBatchDTO(updated);
}

export async function cancelBulkBatch({ user, batchId }) {
  const normalizedBatchId = String(batchId || '').trim().toUpperCase();
  const batch = await BulkUploadBatch.findOne({
    batchId: normalizedBatchId,
    firmId: user.firmId,
  });

  if (!batch) {
    const err = new Error('Bulk upload batch not found.');
    err.statusCode = 404;
    throw err;
  }

  for (const item of batch.items) {
    if (item.status === 'PENDING') {
      item.status = 'CANCELLED';
      item.updatedAt = new Date();
    }
  }

  await batch.save();
  const updated = await recalculateBatchSummary(normalizedBatchId, user.firmId);
  return toBatchDTO(updated);
}
