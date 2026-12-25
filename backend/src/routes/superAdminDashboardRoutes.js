import { Router } from 'express';
import { requireSuperAdmin } from '../middleware/requireSuperAdmin.js';
import {
  getDashboardOverview,
  getFirmGrowthAnalytics,
  getRecentFirms,
  getRecentPlatformActivity,
  getRevenueAnalytics,
  getStorageMonthlyTrend,
} from '../services/superAdminDashboardService.js';

const router = Router();

router.use(requireSuperAdmin);

router.get('/overview', async (req, res, next) => {
  try {
    const overview = await getDashboardOverview(req.superAdmin);
    res.json(overview);
  } catch (error) {
    next(error);
  }
});

router.get('/firm-growth', (_req, res) => {
  res.json({ success: true, ...getFirmGrowthAnalytics() });
});

router.get('/revenue', (_req, res) => {
  res.json({ success: true, ...getRevenueAnalytics() });
});

router.get('/storage', async (_req, res, next) => {
  try {
    const storage = await getStorageMonthlyTrend();
    res.json({ success: true, ...storage });
  } catch (error) {
    next(error);
  }
});

router.get('/recent-firms', (req, res, next) => {
  try {
    const result = getRecentFirms(req.query);
    res.json({ success: true, ...result });
  } catch (error) {
    next(error);
  }
});

router.get('/recent-activity', async (req, res, next) => {
  try {
    const result = await getRecentPlatformActivity(req.query);
    res.json({ success: true, ...result });
  } catch (error) {
    next(error);
  }
});

export default router;
