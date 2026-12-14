import {
  acceptClientInvitation,
  disableClientPortal,
  enableClientPortal,
  getClientPortalStatus,
  inviteClientToPortal,
  validateClientInvitation,
} from '../services/clientPortalService.js';
import {
  getClientDashboardData,
  getMyDocumentById,
  getMyDocumentDownload,
  getMyDocumentPreview,
  getMyProfile,
  listMyDocuments,
} from '../services/clientPortalDocumentService.js';
import {
  getUnreadNotificationCount,
  getUserNotifications,
  markAllNotificationsAsRead,
  markNotificationAsRead,
} from '../services/notificationService.js';
import { issueCsrfToken } from '../utils/cookies.js';
import { getClientFirmInfo } from '../services/firmSettingsService.js';

export async function getPortalStatusHandler(req, res, next) {
  try {
    const status = await getClientPortalStatus({
      user: req.user,
      clientId: req.params.clientId,
    });
    return res.json({ success: true, ...status });
  } catch (error) {
    return next(error);
  }
}

export async function inviteClientHandler(req, res, next) {
  try {
    const result = await inviteClientToPortal({
      user: req.user,
      clientId: req.params.clientId,
    });
    return res.status(201).json({ success: true, ...result });
  } catch (error) {
    return next(error);
  }
}

export async function disablePortalHandler(req, res, next) {
  try {
    const result = await disableClientPortal({
      user: req.user,
      clientId: req.params.clientId,
    });
    return res.json({ success: true, ...result });
  } catch (error) {
    return next(error);
  }
}

export async function enablePortalHandler(req, res, next) {
  try {
    const result = await enableClientPortal({
      user: req.user,
      clientId: req.params.clientId,
    });
    return res.json({ success: true, ...result });
  } catch (error) {
    return next(error);
  }
}

export async function validateInvitationHandler(req, res, next) {
  try {
    issueCsrfToken(res);
    const result = await validateClientInvitation(req.params.token);
    return res.json({ success: true, ...result });
  } catch (error) {
    return next(error);
  }
}

export async function acceptInvitationHandler(req, res, next) {
  try {
    const { token, password, confirmPassword } = req.body || {};
    const result = await acceptClientInvitation({ token, password, confirmPassword });
    return res.json({ success: true, ...result });
  } catch (error) {
    return next(error);
  }
}

export async function getClientDashboardHandler(req, res, next) {
  try {
    const result = await getClientDashboardData({ user: req.user });
    return res.json({ success: true, ...result });
  } catch (error) {
    return next(error);
  }
}

export async function listClientPortalDocumentsHandler(req, res, next) {
  try {
    const result = await listMyDocuments({ user: req.user, query: req.query });
    return res.json({ success: true, ...result });
  } catch (error) {
    return next(error);
  }
}

export async function getClientPortalDocumentHandler(req, res, next) {
  try {
    const document = await getMyDocumentById({
      user: req.user,
      documentId: req.params.documentId,
    });
    return res.json({ success: true, document });
  } catch (error) {
    return next(error);
  }
}

export async function previewClientPortalDocumentHandler(req, res, next) {
  try {
    const result = await getMyDocumentPreview({
      user: req.user,
      documentId: req.params.documentId,
    });
    return res.json({ success: true, ...result });
  } catch (error) {
    return next(error);
  }
}

export async function downloadClientPortalDocumentHandler(req, res, next) {
  try {
    const result = await getMyDocumentDownload({
      user: req.user,
      documentId: req.params.documentId,
    });
    return res.json({ success: true, ...result });
  } catch (error) {
    return next(error);
  }
}

export async function getClientPortalProfileHandler(req, res, next) {
  try {
    const profile = await getMyProfile({ user: req.user });
    return res.json({ success: true, profile });
  } catch (error) {
    return next(error);
  }
}

export async function listClientNotificationsHandler(req, res, next) {
  try {
    const result = await getUserNotifications({
      firmId: req.user.firmId,
      recipientUserId: req.user.id,
      page: req.query.page,
      limit: req.query.limit,
      status: req.query.status,
      type: req.query.type,
    });
    return res.json({ success: true, ...result });
  } catch (error) {
    return next(error);
  }
}

export async function getClientUnreadNotificationCountHandler(req, res, next) {
  try {
    const data = await getUnreadNotificationCount({
      firmId: req.user.firmId,
      recipientUserId: req.user.id,
    });
    return res.json({ success: true, data });
  } catch (error) {
    return next(error);
  }
}

export async function markClientNotificationReadHandler(req, res, next) {
  try {
    const notification = await markNotificationAsRead({
      firmId: req.user.firmId,
      recipientUserId: req.user.id,
      notificationId: req.params.notificationId,
    });
    return res.json({ success: true, notification });
  } catch (error) {
    return next(error);
  }
}

export async function markAllClientNotificationsReadHandler(req, res, next) {
  try {
    const result = await markAllNotificationsAsRead({
      firmId: req.user.firmId,
      recipientUserId: req.user.id,
    });
    return res.json({ success: true, ...result });
  } catch (error) {
    return next(error);
  }
}

export async function getClientFirmInfoHandler(req, res, next) {
  try {
    const firm = await getClientFirmInfo({
      firmId: req.user.firmId,
      clientId: req.user.clientId,
    });
    return res.json({ success: true, firm });
  } catch (error) {
    return next(error);
  }
}
