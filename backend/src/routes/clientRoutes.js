import { Router } from 'express';
import {
  archiveClientHandler,
  createClientHandler,
  getClientByIdHandler,
  listClientsHandler,
  updateClientHandler,
  updateClientStatusHandler,
} from '../controllers/clientController.js';
import { listClientDocumentsHandler } from '../controllers/documentController.js';
import { authenticate } from '../middleware/authenticate.js';
import { authorize } from '../middleware/authorize.js';
import { csrfProtection } from '../middleware/csrfProtection.js';

const router = Router();

router.use(authenticate);
router.use(authorize('ADMIN', 'STAFF'));
router.use(csrfProtection);

router.post('/', createClientHandler);
router.get('/', listClientsHandler);
router.get('/:clientId/documents', listClientDocumentsHandler);
router.get('/:id', getClientByIdHandler);
router.put('/:id', updateClientHandler);
router.patch('/:id/status', updateClientStatusHandler);
router.delete('/:id', archiveClientHandler);

export default router;
