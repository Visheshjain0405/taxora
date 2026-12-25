import { EarlyAccessEnquiry } from '../models/EarlyAccessEnquiry.js';
import { isValidEmail } from '../utils/validation.js';

const DUPLICATE_ENQUIRY_WINDOW_MS = 10 * 60 * 1000;

function createHttpError(statusCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

export function normalizeIndianPhone(rawPhone) {
  if (typeof rawPhone !== 'string') return '';
  const digits = rawPhone.replace(/[\s\-().+]/g, '');
  // Accept 10-digit Indian mobile (6-9xxxxxxxxx), or with leading 0, or 91 country code
  if (/^[6-9]\d{9}$/.test(digits)) {
    return `+91${digits}`;
  }
  if (/^0[6-9]\d{9}$/.test(digits)) {
    return `+91${digits.slice(1)}`;
  }
  if (/^91[6-9]\d{9}$/.test(digits)) {
    return `+${digits}`;
  }
  return '';
}

export async function submitEarlyAccessEnquiry(payload = {}) {
  // Basic honeypot spam protection
  if (typeof payload.website === 'string' && payload.website.trim().length > 0) {
    throw createHttpError(400, 'Invalid enquiry submission.');
  }

  const firmName = typeof payload.firmName === 'string' ? payload.firmName.trim() : '';
  if (firmName.length < 2 || firmName.length > 150) {
    throw createHttpError(400, 'CA firm name must be between 2 and 150 characters.');
  }

  const contactPerson =
    typeof payload.contactPerson === 'string' ? payload.contactPerson.trim() : '';
  if (contactPerson.length < 2 || contactPerson.length > 120) {
    throw createHttpError(400, 'Contact person name must be between 2 and 120 characters.');
  }

  const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '';
  if (!isValidEmail(email) || email.length > 150) {
    throw createHttpError(400, 'Please enter a valid email address.');
  }

  const phone = normalizeIndianPhone(payload.phone);
  if (!phone) {
    throw createHttpError(400, 'Please enter a valid 10-digit Indian mobile number.');
  }

  const city = typeof payload.city === 'string' ? payload.city.trim() : '';
  if (city.length < 2 || city.length > 100) {
    throw createHttpError(400, 'City must be between 2 and 100 characters.');
  }

  let teamSize = null;
  if (payload.teamSize !== undefined && payload.teamSize !== null && payload.teamSize !== '') {
    const parsed = Number(payload.teamSize);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 10000) {
      throw createHttpError(400, 'Team size must be a whole number between 1 and 10000.');
    }
    teamSize = parsed;
  }

  const message = typeof payload.message === 'string' ? payload.message.trim() : '';
  if (message.length > 1500) {
    throw createHttpError(400, 'Message cannot exceed 1500 characters.');
  }

  const recentCutoff = new Date(Date.now() - DUPLICATE_ENQUIRY_WINDOW_MS);
  const recentDuplicate = await EarlyAccessEnquiry.findOne({
    email,
    createdAt: { $gte: recentCutoff },
  })
    .select('_id')
    .lean();

  if (recentDuplicate) {
    throw createHttpError(
      429,
      'An early access enquiry from this email was already received recently. Our team will reach out shortly.'
    );
  }

  const enquiry = await EarlyAccessEnquiry.create({
    firmName,
    contactPerson,
    email,
    phone,
    city,
    teamSize,
    message,
    status: 'NEW',
  });

  return {
    id: enquiry._id.toString(),
    firmName: enquiry.firmName,
    status: enquiry.status,
    createdAt: enquiry.createdAt,
  };
}
