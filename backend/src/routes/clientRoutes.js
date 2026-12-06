import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import {
  archiveClientHandler,
  createClientHandler,
  getClientByIdHandler,
  listClientsHandler,
  updateClientHandler,
  updateClientStatusHandler,
} from '../controllers/clientController.js';
import { listClientDocumentsHandler } from '../controllers/documentController.js';
import {
  disablePortalHandler,
  enablePortalHandler,
  getPortalStatusHandler,
  inviteClientHandler,
} from '../controllers/clientPortalController.js';
import { authenticate } from '../middleware/authenticate.js';
import { authorize } from '../middleware/authorize.js';
import { csrfProtection } from '../middleware/csrfProtection.js';

const router = Router();

const inviteLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many invitation requests. Please wait a few minutes and try again.' },
});

router.use(authenticate);
router.use(authorize('ADMIN', 'STAFF'));
router.use(csrfProtection);

router.post('/', createClientHandler);
router.get('/', listClientsHandler);
router.get('/:clientId/documents', listClientDocumentsHandler);
router.get('/:clientId/portal-status', getPortalStatusHandler);
router.post('/:clientId/invite', authorize('ADMIN'), inviteLimiter, inviteClientHandler);
router.post('/:clientId/disable-portal', authorize('ADMIN'), disablePortalHandler);
router.post('/:clientId/enable-portal', authorize('ADMIN'), enablePortalHandler);
router.get('/:id', getClientByIdHandler);
router.put('/:id', updateClientHandler);
router.patch('/:id/status', updateClientStatusHandler);
router.delete('/:id', archiveClientHandler);

export default router;
