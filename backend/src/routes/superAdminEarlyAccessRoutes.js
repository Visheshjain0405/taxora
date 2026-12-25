import { Router } from 'express';
import {
  getEarlyAccessEnquiryByIdHandler,
  getEarlyAccessOverviewHandler,
  listEarlyAccessEnquiriesHandler,
  updateEarlyAccessEnquiryHandler,
} from '../controllers/superAdminEarlyAccessController.js';
import { csrfProtection } from '../middleware/csrfProtection.js';
import { requireSuperAdmin } from '../middleware/requireSuperAdmin.js';

const router = Router();

router.use(requireSuperAdmin);
router.use(csrfProtection);

router.get('/overview', getEarlyAccessOverviewHandler);
router.get('/', listEarlyAccessEnquiriesHandler);
router.get('/:id', getEarlyAccessEnquiryByIdHandler);
router.patch('/:id', updateEarlyAccessEnquiryHandler);

export default router;
