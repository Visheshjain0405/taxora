import { listActivityLogs } from '../services/activityService.js';

export async function listActivityLogsHandler(req, res, next) {
  try {
    const result = await listActivityLogs({
      user: req.user,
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
