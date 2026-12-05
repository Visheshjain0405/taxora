import {
  archiveDocumentById,
  createDocument,
  deleteDocumentFile,
  getDocumentById,
  getDocumentDownloadUrl,
  getDocumentPreview,
  listClientDocuments,
  listDocuments,
  restoreDocumentById,
  updateDocumentById,
  uploadDocumentFile,
} from '../services/documentService.js';
import { cleanupTempFile } from '../middleware/uploadMiddleware.js';

function handleValidationError(error, res, next) {
  if (error?.name === 'ValidationError') {
    const firstMsg = Object.values(error.errors)[0]?.message || 'Validation failed.';
    return res.status(400).json({
      success: false,
      message: firstMsg,
    });
  }
  return next(error);
}

export async function createDocumentHandler(req, res, next) {
  try {
    const document = await createDocument({ user: req.user, payload: req.body });
    return res.status(201).json({
      success: true,
      document,
    });
  } catch (error) {
    return handleValidationError(error, res, next);
  }
}

export async function listDocumentsHandler(req, res, next) {
  try {
    const result = await listDocuments({ user: req.user, query: req.query });
    return res.json({
      success: true,
      ...result,
    });
  } catch (error) {
    return next(error);
  }
}

export async function getDocumentByIdHandler(req, res, next) {
  try {
    const document = await getDocumentById({ user: req.user, id: req.params.id });
    return res.json({
      success: true,
      document,
    });
  } catch (error) {
    return next(error);
  }
}

export async function updateDocumentHandler(req, res, next) {
  try {
    const document = await updateDocumentById({
      user: req.user,
      id: req.params.id,
      payload: req.body,
    });
    return res.json({
      success: true,
      document,
    });
  } catch (error) {
    return handleValidationError(error, res, next);
  }
}

export async function archiveDocumentHandler(req, res, next) {
  try {
    const document = await archiveDocumentById({ user: req.user, id: req.params.id });
    return res.json({
      success: true,
      document,
    });
  } catch (error) {
    return next(error);
  }
}

export async function restoreDocumentHandler(req, res, next) {
  try {
    const document = await restoreDocumentById({ user: req.user, id: req.params.id });
    return res.json({
      success: true,
      document,
    });
  } catch (error) {
    return next(error);
  }
}

export async function listClientDocumentsHandler(req, res, next) {
  try {
    const result = await listClientDocuments({
      user: req.user,
      clientId: req.params.clientId,
      query: req.query,
    });
    return res.json({
      success: true,
      ...result,
    });
  } catch (error) {
    return next(error);
  }
}

export async function uploadDocumentFileHandler(req, res, next) {
  try {
    const document = await uploadDocumentFile({
      user: req.user,
      id: req.params.id,
      file: req.file,
    });
    return res.json({
      success: true,
      document,
    });
  } catch (error) {
    return next(error);
  } finally {
    await cleanupTempFile(req.file?.path);
  }
}

export async function previewDocumentFileHandler(req, res, next) {
  try {
    const result = await getDocumentPreview({
      user: req.user,
      id: req.params.id,
    });
    return res.json({
      success: true,
      ...result,
    });
  } catch (error) {
    return next(error);
  }
}

export async function downloadDocumentFileHandler(req, res, next) {
  try {
    const result = await getDocumentDownloadUrl({
      user: req.user,
      id: req.params.id,
    });
    return res.json({
      success: true,
      ...result,
    });
  } catch (error) {
    return next(error);
  }
}

export async function deleteDocumentFileHandler(req, res, next) {
  try {
    const document = await deleteDocumentFile({
      user: req.user,
      id: req.params.id,
    });
    return res.json({
      success: true,
      document,
    });
  } catch (error) {
    return next(error);
  }
}
