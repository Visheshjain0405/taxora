import {
  createFirmWithAdmin,
  getFirmDetails,
  getFirmUsageSummary,
  listFirms,
  resendFirmAdminInvitation,
  updateFirmProfile,
  updateFirmStatus,
} from '../services/superAdminFirmService.js';

export async function listFirmsHandler(req, res, next) {
  try {
    const result = await listFirms({ query: req.query });
    res.json({ success: true, ...result });
  } catch (error) {
    next(error);
  }
}

export async function createFirmHandler(req, res, next) {
  try {
    const result = await createFirmWithAdmin({
      payload: req.body || {},
      superAdmin: req.superAdmin,
    });
    res.status(201).json({
      success: true,
      message: 'Firm and initial administrator provisioned successfully.',
      ...result,
    });
  } catch (error) {
    next(error);
  }
}

export async function getFirmDetailsHandler(req, res, next) {
  try {
    const result = await getFirmDetails(req.params.firmId);
    res.json({ success: true, ...result });
  } catch (error) {
    next(error);
  }
}

export async function updateFirmProfileHandler(req, res, next) {
  try {
    const firm = await updateFirmProfile({
      firmId: req.params.firmId,
      payload: req.body || {},
      superAdmin: req.superAdmin,
    });
    res.json({
      success: true,
      message: 'Firm profile updated successfully.',
      firm,
    });
  } catch (error) {
    next(error);
  }
}

export async function updateFirmStatusHandler(req, res, next) {
  try {
    const { status, reason } = req.body || {};
    const firm = await updateFirmStatus({
      firmId: req.params.firmId,
      status,
      reason,
      superAdmin: req.superAdmin,
    });
    res.json({
      success: true,
      message: `Firm status updated to ${firm.status}.`,
      firm,
    });
  } catch (error) {
    next(error);
  }
}

export async function getFirmUsageHandler(req, res, next) {
  try {
    const usage = await getFirmUsageSummary(req.params.firmId);
    res.json({ success: true, usage });
  } catch (error) {
    next(error);
  }
}

export async function resendFirmInviteHandler(req, res, next) {
  try {
    const invitation = await resendFirmAdminInvitation({
      firmId: req.params.firmId,
      superAdmin: req.superAdmin,
    });
    res.json({
      success: true,
      message: 'Administrator invitation processed.',
      invitation,
    });
  } catch (error) {
    next(error);
  }
}
