import {
  getSuperAdminFeedbackById,
  getSuperAdminFeedbackOverview,
  listSuperAdminFeedback,
  updateSuperAdminFeedback,
} from '../services/feedbackService.js';

export async function getSuperAdminFeedbackOverviewHandler(_req, res, next) {
  try {
    const overview = await getSuperAdminFeedbackOverview();
    res.json({ success: true, overview });
  } catch (error) {
    next(error);
  }
}

export async function listSuperAdminFeedbackHandler(req, res, next) {
  try {
    const result = await listSuperAdminFeedback(req.query);
    res.json({ success: true, ...result });
  } catch (error) {
    next(error);
  }
}

export async function getSuperAdminFeedbackByIdHandler(req, res, next) {
  try {
    const feedback = await getSuperAdminFeedbackById(req.params.id);
    res.json({ success: true, feedback });
  } catch (error) {
    next(error);
  }
}

export async function updateSuperAdminFeedbackHandler(req, res, next) {
  try {
    const feedback = await updateSuperAdminFeedback({
      feedbackId: req.params.id,
      payload: req.body || {},
      superAdmin: req.superAdmin,
    });
    res.json({
      success: true,
      message: 'Feedback updated successfully.',
      feedback,
    });
  } catch (error) {
    next(error);
  }
}

