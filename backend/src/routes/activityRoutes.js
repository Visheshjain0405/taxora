import { Router } from 'express';
import { listActivityLogsHandler } from '../controllers/activityController.js';
import { authenticate } from '../middleware/authenticate.js';
import { authorize } from '../middleware/authorize.js';

const router = Router();

router.use(authenticate);
router.use(authorize('ADMIN', 'STAFF'));

router.get('/', listActivityLogsHandler);

export default router;
