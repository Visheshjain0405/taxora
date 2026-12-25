import {
  getActivityAnalytics,
  getAnalyticsOverview,
  getDocumentAnalytics,
  getFirmUsageDetails,
  getFirmUsageList,
  getRequestAndSubmissionAnalytics,
  getStorageAnalytics,
} from '../services/superAdminAnalyticsService.js';

export async function getAnalyticsOverviewHandler(req, res, next) {
  try {
    const overview = await getAnalyticsOverview(req.query);
    res.json({ success: true, ...overview });
  } catch (error) {
    next(error);
  }
}

export async function getFirmUsageListHandler(req, res, next) {
  try {
    const result = await getFirmUsageList(req.query);
    res.json({ success: true, ...result });
  } catch (error) {
    next(error);
  }
}

export async function getFirmUsageDetailsHandler(req, res, next) {
  try {
    const result = await getFirmUsageDetails(req.params.firmId, req.query);
    res.json({ success: true, ...result });
  } catch (error) {
    next(error);
  }
}

export async function getStorageAnalyticsHandler(req, res, next) {
  try {
    const result = await getStorageAnalytics(req.query);
    res.json({ success: true, ...result });
  } catch (error) {
    next(error);
  }
}

export async function getDocumentAnalyticsHandler(req, res, next) {
  try {
    const result = await getDocumentAnalytics(req.query);
    res.json({ success: true, ...result });
  } catch (error) {
    next(error);
  }
}

export async function getRequestAndSubmissionAnalyticsHandler(req, res, next) {
  try {
    const result = await getRequestAndSubmissionAnalytics(req.query);
    res.json({ success: true, ...result });
  } catch (error) {
    next(error);
  }
}

export async function getActivityAnalyticsHandler(req, res, next) {
  try {
    const result = await getActivityAnalytics(req.query);
    res.json({ success: true, ...result });
  } catch (error) {
    next(error);
  }
}
