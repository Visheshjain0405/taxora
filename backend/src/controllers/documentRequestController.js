import { cleanupTempFile } from '../middleware/uploadMiddleware.js';
import {
  approveSubmission,
  cancelAdminDocumentRequest,
  createDocumentRequest,
  getAdminDocumentRequestById,
  getAdminSubmissionAccess,
  getClientDocumentRequestById,
  getClientSubmissionAccess,
  getDocumentRequestTemplates,
  listAdminDocumentRequests,
  listClientDocumentRequests,
  listRequestSubmissions,
  rejectSubmission,
  submitRequestFile,
} from '../services/documentRequestService.js';
import {
  getAdminReminderSummary,
  getRequestReminderHistory,
  sendManualReminder,
} from '../services/reminderService.js';

export function getTemplatesHandler(_req, res) {
  const data = getDocumentRequestTemplates();
  return res.json({ success: true, ...data });
}

export async function createDocumentRequestHandler(req, res, next) {
  try {
    const request = await createDocumentRequest({
      user: req.user,
      payload: req.body || {},
    });
    return res.status(201).json({
      success: true,
      message: 'Document request created successfully.',
      request,
    });
  } catch (error) {
    return next(error);
  }
}

export async function listAdminDocumentRequestsHandler(req, res, next) {
  try {
    const result = await listAdminDocumentRequests({
      user: req.user,
      query: req.query,
    });
    return res.json({ success: true, ...result });
  } catch (error) {
    return next(error);
  }
}

export async function getAdminDocumentRequestHandler(req, res, next) {
  try {
    const request = await getAdminDocumentRequestById({
      user: req.user,
      requestId: req.params.requestId,
    });
    return res.json({ success: true, request });
  } catch (error) {
    return next(error);
  }
}

export async function listRequestSubmissionsHandler(req, res, next) {
  try {
    const submissions = await listRequestSubmissions({
      user: req.user,
      requestId: req.params.requestId,
    });
    return res.json({ success: true, submissions });
  } catch (error) {
    return next(error);
  }
}

export async function cancelDocumentRequestHandler(req, res, next) {
  try {
    const request = await cancelAdminDocumentRequest({
      user: req.user,
      requestId: req.params.requestId,
    });
    return res.json({
      success: true,
      message: 'Document request cancelled.',
      request,
    });
  } catch (error) {
    return next(error);
  }
}

export async function previewAdminSubmissionHandler(req, res, next) {
  try {
    const data = await getAdminSubmissionAccess({
      user: req.user,
      requestId: req.params.requestId,
      submissionId: req.params.submissionId,
      disposition: 'inline',
    });
    return res.json({ success: true, ...data });
  } catch (error) {
    return next(error);
  }
}

export async function downloadAdminSubmissionHandler(req, res, next) {
  try {
    const data = await getAdminSubmissionAccess({
      user: req.user,
      requestId: req.params.requestId,
      submissionId: req.params.submissionId,
      disposition: 'attachment',
    });
    return res.json({ success: true, ...data });
  } catch (error) {
    return next(error);
  }
}

export async function approveSubmissionHandler(req, res, next) {
  try {
    const result = await approveSubmission({
      user: req.user,
      requestId: req.params.requestId,
      submissionId: req.params.submissionId,
    });
    return res.json({
      success: true,
      message: 'Submission approved and added to client documents.',
      ...result,
    });
  } catch (error) {
    return next(error);
  }
}

export async function rejectSubmissionHandler(req, res, next) {
  try {
    const result = await rejectSubmission({
      user: req.user,
      requestId: req.params.requestId,
      submissionId: req.params.submissionId,
      reason: req.body?.reason,
    });
    return res.json({
      success: true,
      message: 'Submission rejected and corrected document requested.',
      ...result,
    });
  } catch (error) {
    return next(error);
  }
}

// ---------------- CLIENT PORTAL HANDLERS ----------------

export async function listClientDocumentRequestsHandler(req, res, next) {
  try {
    const result = await listClientDocumentRequests({
      user: req.user,
      query: req.query,
    });
    return res.json({ success: true, ...result });
  } catch (error) {
    return next(error);
  }
}

export async function getClientDocumentRequestHandler(req, res, next) {
  try {
    const request = await getClientDocumentRequestById({
      user: req.user,
      requestId: req.params.requestId,
    });
    return res.json({ success: true, request });
  } catch (error) {
    return next(error);
  }
}

export async function submitClientRequestFileHandler(req, res, next) {
  try {
    const result = await submitRequestFile({
      user: req.user,
      requestId: req.params.requestId,
      file: req.file,
    });
    return res.status(201).json({
      success: true,
      message: 'File submitted successfully.',
      ...result,
    });
  } catch (error) {
    return next(error);
  } finally {
    await cleanupTempFile(req.file?.path);
  }
}

export async function previewClientSubmissionHandler(req, res, next) {
  try {
    const data = await getClientSubmissionAccess({
      user: req.user,
      requestId: req.params.requestId,
      submissionId: req.params.submissionId,
      disposition: 'inline',
    });
    return res.json({ success: true, ...data });
  } catch (error) {
    return next(error);
  }
}

export async function downloadClientSubmissionHandler(req, res, next) {
  try {
    const data = await getClientSubmissionAccess({
      user: req.user,
      requestId: req.params.requestId,
      submissionId: req.params.submissionId,
      disposition: 'attachment',
    });
    return res.json({ success: true, ...data });
  } catch (error) {
    return next(error);
  }
}

export async function sendManualReminderHandler(req, res, next) {
  try {
    const reminder = await sendManualReminder({
      user: req.user,
      requestId: req.params.requestId,
    });
    return res.status(201).json({
      success: true,
      message:
        reminder?.deliveryStatus === 'SENT'
          ? 'Manual reminder sent successfully.'
          : 'Manual reminder recorded. Check delivery status for channel details.',
      reminder,
    });
  } catch (error) {
    return next(error);
  }
}

export async function getRequestReminderHistoryHandler(req, res, next) {
  try {
    const reminders = await getRequestReminderHistory({
      firmId: req.user.firmId,
      requestId: req.params.requestId,
    });
    return res.json({ success: true, reminders });
  } catch (error) {
    return next(error);
  }
}

export async function getAdminReminderSummaryHandler(req, res, next) {
  try {
    const summary = await getAdminReminderSummary({ firmId: req.user.firmId });
    return res.json({ success: true, summary });
  } catch (error) {
    return next(error);
  }
}
