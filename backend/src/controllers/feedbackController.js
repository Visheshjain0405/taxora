import {
  createFirmFeedback,
  getFirmFeedbackById,
  listFirmFeedback,
} from '../services/feedbackService.js';

export async function createFirmFeedbackHandler(req, res, next) {
  try {
    const feedback = await createFirmFeedback({
      firmId: req.user.firmId,
      user: req.user,
      payload: req.body || {},
    });
    res.status(201).json({
      success: true,
      message: 'Feedback submitted successfully.',
      feedback,
    });
  } catch (error) {
    next(error);
  }
}

export async function listFirmFeedbackHandler(req, res, next) {
  try {
    const result = await listFirmFeedback({
      firmId: req.user.firmId,
      query: req.query,
    });
    res.json({ success: true, ...result });
  } catch (error) {
    next(error);
  }
}

export async function getFirmFeedbackByIdHandler(req, res, next) {
  try {
    const feedback = await getFirmFeedbackById({
      firmId: req.user.firmId,
      feedbackId: req.params.id,
    });
    res.json({ success: true, feedback });
  } catch (error) {
    next(error);
  }
}

