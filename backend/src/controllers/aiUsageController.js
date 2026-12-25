import {
  getPlatformAiConfig,
  getPlatformAiUsageFirms,
  getPlatformAiUsageOverview,
  getPlatformAiUsageRecords,
  getPlatformAiUsageTrends,
  updatePlatformAiConfig,
} from '../services/aiUsageService.js';

export async function getSuperAdminAiUsageOverviewHandler(req, res, next) {
  try {
    const overview = await getPlatformAiUsageOverview({ query: req.query || {} });
    return res.json({ success: true, ...overview });
  } catch (error) {
    return next(error);
  }
}

export async function getSuperAdminAiUsageRecordsHandler(req, res, next) {
  try {
    const records = await getPlatformAiUsageRecords({ query: req.query || {} });
    return res.json({ success: true, ...records });
  } catch (error) {
    return next(error);
  }
}

export async function getSuperAdminAiUsageFirmsHandler(req, res, next) {
  try {
    const data = await getPlatformAiUsageFirms({ query: req.query || {} });
    return res.json({ success: true, ...data });
  } catch (error) {
    return next(error);
  }
}

export async function getSuperAdminAiUsageTrendsHandler(req, res, next) {
  try {
    const data = await getPlatformAiUsageTrends({ query: req.query || {} });
    return res.json({ success: true, ...data });
  } catch (error) {
    return next(error);
  }
}

export async function getSuperAdminAiConfigHandler(_req, res, next) {
  try {
    const config = await getPlatformAiConfig();
    return res.json({ success: true, ...config });
  } catch (error) {
    return next(error);
  }
}

export async function updateSuperAdminAiConfigHandler(req, res, next) {
  try {
    const config = await updatePlatformAiConfig({
      superAdminId: req.superAdmin?.id,
      payload: req.body || {},
    });
    return res.json({
      success: true,
      message: 'Global Gemini AI configuration updated.',
      ...config,
    });
  } catch (error) {
    return next(error);
  }
}
