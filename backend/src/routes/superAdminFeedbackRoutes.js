import { Router } from 'express';
import {
  getSuperAdminFeedbackByIdHandler,
  getSuperAdminFeedbackOverviewHandler,
  listSuperAdminFeedbackHandler,
  updateSuperAdminFeedbackHandler,
} from '../controllers/superAdminFeedbackController.js';
import { csrfProtection } from '../middleware/csrfProtection.js';
import { requireSuperAdmin } from '../middleware/requireSuperAdmin.js';

const router = Router();

router.use(requireSuperAdmin);
router.use(csrfProtection);

router.get('/overview', getSuperAdminFeedbackOverviewHandler);
router.get('/', listSuperAdminFeedbackHandler);
router.get('/:id', getSuperAdminFeedbackByIdHandler);
router.patch('/:id', updateSuperAdminFeedbackHandler);

export default router;

