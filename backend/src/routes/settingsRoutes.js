import { Router } from 'express';
import { authenticate } from '../middleware/authenticate.js';
import { authorize } from '../middleware/authorize.js';
import { csrfProtection } from '../middleware/csrfProtection.js';
import {
  isSmtpConfigured,
  mapSmtpError,
  verifySmtpConnection,
} from '../services/emailService.js';
import {
  getAdminNotificationDeliveryLogs,
  getFirmNotificationPreferences,
  updateFirmNotificationPreferences,
} from '../services/notificationService.js';
import {
  getAdminAccountProfile,
  getAdminFirmProfile,
  getFirmStorageStatus,
  updateAdminAccountProfile,
  updateAdminFirmProfile,
} from '../services/firmSettingsService.js';
import {
  getFirmReminderPreferences,
  updateFirmReminderPreferences,
} from '../services/reminderService.js';

const router = Router();

router.use(authenticate);
router.use(authorize('ADMIN'));
router.use(csrfProtection);

router.get('/email-status', async (_req, res) => {
  if (!isSmtpConfigured()) {
    return res.json({
      configured: false,
      connected: false,
      message:
        'SMTP is not configured. Please configure SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, and SMTP_FROM_EMAIL.',
    });
  }

  try {
    await verifySmtpConnection();
    return res.json({
      configured: true,
      connected: true,
      message: 'SMTP connection verified successfully.',
    });
  } catch (err) {
    const safeError = mapSmtpError(err);
    return res.json({
      configured: true,
      connected: false,
      message: safeError.message,
    });
  }
});

router.get('/notifications', async (req, res, next) => {
  try {
    const preferences = await getFirmNotificationPreferences(req.user.firmId);
    return res.json({ success: true, preferences });
  } catch (error) {
    return next(error);
  }
});

router.patch('/notifications', async (req, res, next) => {
  try {
    const preferences = await updateFirmNotificationPreferences({
      firmId: req.user.firmId,
      userId: req.user.id,
      preferences: req.body?.preferences || req.body || {},
    });
    return res.json({ success: true, preferences });
  } catch (error) {
    return next(error);
  }
});

router.get('/notification-deliveries', async (req, res, next) => {
  try {
    const deliveries = await getAdminNotificationDeliveryLogs({
      firmId: req.user.firmId,
      limit: req.query.limit,
    });
    return res.json({ success: true, deliveries });
  } catch (error) {
    return next(error);
  }
});

router.get('/firm-profile', async (req, res, next) => {
  try {
    const firmProfile = await getAdminFirmProfile(req.user.firmId);
    return res.json({ success: true, firmProfile });
  } catch (error) {
    return next(error);
  }
});

router.patch('/firm-profile', async (req, res, next) => {
  try {
    const firmProfile = await updateAdminFirmProfile({
      firmId: req.user.firmId,
      userId: req.user.id,
      payload: req.body?.firmProfile || req.body || {},
    });
    return res.json({ success: true, firmProfile });
  } catch (error) {
    return next(error);
  }
});

router.get('/account', async (req, res, next) => {
  try {
    const account = await getAdminAccountProfile(req.user.id);
    return res.json({ success: true, account });
  } catch (error) {
    return next(error);
  }
});

router.patch('/account', async (req, res, next) => {
  try {
    const account = await updateAdminAccountProfile({
      userId: req.user.id,
      payload: req.body || {},
    });
    return res.json({ success: true, account });
  } catch (error) {
    return next(error);
  }
});

router.get('/storage-status', async (req, res, next) => {
  try {
    const storage = await getFirmStorageStatus(req.user.firmId);
    return res.json({ success: true, storage });
  } catch (error) {
    return next(error);
  }
});

router.get('/reminders', async (req, res, next) => {
  try {
    const reminderPreferences = await getFirmReminderPreferences(req.user.firmId);
    return res.json({ success: true, reminderPreferences });
  } catch (error) {
    return next(error);
  }
});

router.patch('/reminders', async (req, res, next) => {
  try {
    const reminderPreferences = await updateFirmReminderPreferences({
      firmId: req.user.firmId,
      user: req.user,
      payload: req.body?.reminderPreferences || req.body || {},
    });
    return res.json({ success: true, reminderPreferences });
  } catch (error) {
    return next(error);
  }
});

export default router;
