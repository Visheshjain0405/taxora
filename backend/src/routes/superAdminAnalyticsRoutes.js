import { Router } from 'express';
import {
  getActivityAnalyticsHandler,
  getAnalyticsOverviewHandler,
  getDocumentAnalyticsHandler,
  getFirmUsageDetailsHandler,
  getFirmUsageListHandler,
  getRequestAndSubmissionAnalyticsHandler,
  getStorageAnalyticsHandler,
} from '../controllers/superAdminAnalyticsController.js';
import { requireSuperAdmin } from '../middleware/requireSuperAdmin.js';

const router = Router();

router.use(requireSuperAdmin);

router.get('/overview', getAnalyticsOverviewHandler);
router.get('/firms', getFirmUsageListHandler);
router.get('/firms/:firmId', getFirmUsageDetailsHandler);
router.get('/storage', getStorageAnalyticsHandler);
router.get('/documents', getDocumentAnalyticsHandler);
router.get('/requests', getRequestAndSubmissionAnalyticsHandler);
router.get('/activity', getActivityAnalyticsHandler);

export default router;
