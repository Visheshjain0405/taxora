import { Router } from 'express';
import {
  getSuperAdminAiConfigHandler,
  getSuperAdminAiUsageFirmsHandler,
  getSuperAdminAiUsageOverviewHandler,
  getSuperAdminAiUsageRecordsHandler,
  getSuperAdminAiUsageTrendsHandler,
  updateSuperAdminAiConfigHandler,
} from '../controllers/aiUsageController.js';
import { csrfProtection } from '../middleware/csrfProtection.js';
import { requireSuperAdmin } from '../middleware/requireSuperAdmin.js';

const router = Router();

router.use(requireSuperAdmin);
router.use(csrfProtection);

router.get('/overview', getSuperAdminAiUsageOverviewHandler);
router.get('/firms', getSuperAdminAiUsageFirmsHandler);
router.get('/trends', getSuperAdminAiUsageTrendsHandler);
router.get('/records', getSuperAdminAiUsageRecordsHandler);
router.get('/config', getSuperAdminAiConfigHandler);
router.patch('/config', updateSuperAdminAiConfigHandler);

export default router;
