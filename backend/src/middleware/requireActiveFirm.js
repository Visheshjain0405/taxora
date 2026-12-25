import mongoose from 'mongoose';
import { Firm } from '../models/Firm.js';

const ALLOWED_FIRM_STATUSES = new Set(['ACTIVE', 'TRIAL']);

/**
 * Resolves and validates the trusted Firm context from req.user.firmId.
 * Never trusts firmId from request body, query, params, or headers.
 */
export async function requireActiveFirm(req, res, next) {
  try {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required.',
      });
    }

    const firmId = req.user.firmId;
    if (!firmId || !mongoose.Types.ObjectId.isValid(firmId)) {
      return res.status(403).json({
        success: false,
        message: 'User account is missing a valid firm association.',
      });
    }

    const firm = await Firm.findById(firmId)
      .select('_id firmCode firmName status')
      .lean();

    if (!firm) {
      return res.status(403).json({
        success: false,
        message: 'Associated firm does not exist.',
      });
    }

    if (firm.status === 'SUSPENDED') {
      return res.status(403).json({
        success: false,
        message: 'Your firm account is currently suspended.',
      });
    }

    if (firm.status === 'DISABLED') {
      return res.status(403).json({
        success: false,
        message: 'Your firm account is disabled.',
      });
    }

    if (!ALLOWED_FIRM_STATUSES.has(firm.status)) {
      return res.status(403).json({
        success: false,
        message: 'Your firm account is not active.',
      });
    }

    req.firm = {
      id: firm._id.toString(),
      firmCode: firm.firmCode,
      firmName: firm.firmName,
      status: firm.status,
    };

    return next();
  } catch {
    return res.status(403).json({
      success: false,
      message: 'Unable to verify firm access.',
    });
  }
}
