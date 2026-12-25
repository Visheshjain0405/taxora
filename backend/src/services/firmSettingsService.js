import mongoose from 'mongoose';
import { FirmSettings, DEFAULT_FIRM_PROFILE } from '../models/FirmSettings.js';
import { User } from '../models/User.js';
import { Client } from '../models/Client.js';
import { Document } from '../models/Document.js';
import { checkStorageConfiguration } from './storageService.js';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isValidHttpUrl(value) {
  if (!value) return true;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function sanitizeString(val, maxLen = 500) {
  if (val === undefined || val === null) return undefined;
  return String(val).trim().slice(0, maxLen);
}

function toAdminFirmProfileDTO(settingsDoc) {
  const profile = settingsDoc?.firmProfile || {};
  return {
    firmName: profile.firmName || DEFAULT_FIRM_PROFILE.firmName,
    logoUrl: profile.logoUrl || '',
    email: profile.email || '',
    phone: profile.phone || '',
    address: profile.address || '',
    website: profile.website || '',
    frnNumber: profile.frnNumber || '',
    gstin: profile.gstin || '',
    updatedAt: settingsDoc?.updatedAt || null,
  };
}

function toClientFirmInfoDTO(settingsDoc) {
  const profile = settingsDoc?.firmProfile || {};
  return {
    firmName: profile.firmName || DEFAULT_FIRM_PROFILE.firmName,
    logoUrl: profile.logoUrl || '',
    email: profile.email || '',
    phone: profile.phone || '',
    address: profile.address || '',
    website: profile.website || '',
  };
}

export async function getAdminFirmProfile(firmId) {
  const settings = await FirmSettings.findOne({ firmId }).lean();
  return toAdminFirmProfileDTO(settings);
}

export async function updateAdminFirmProfile({ firmId, userId, payload = {} }) {
  const updates = {};

  if (payload.firmName !== undefined) {
    const firmName = sanitizeString(payload.firmName, 150);
    if (!firmName || firmName.length < 2) {
      const err = new Error('Firm name must be at least 2 characters.');
      err.statusCode = 400;
      throw err;
    }
    updates['firmProfile.firmName'] = firmName;
  }

  if (payload.email !== undefined) {
    const email = sanitizeString(payload.email, 150).toLowerCase();
    if (email && !EMAIL_REGEX.test(email)) {
      const err = new Error('Please provide a valid firm contact email.');
      err.statusCode = 400;
      throw err;
    }
    updates['firmProfile.email'] = email;
  }

  if (payload.phone !== undefined) {
    updates['firmProfile.phone'] = sanitizeString(payload.phone, 30);
  }

  if (payload.address !== undefined) {
    updates['firmProfile.address'] = sanitizeString(payload.address, 500);
  }

  if (payload.website !== undefined) {
    const website = sanitizeString(payload.website, 250);
    if (website && !isValidHttpUrl(website)) {
      const err = new Error('Website must be a valid http:// or https:// URL.');
      err.statusCode = 400;
      throw err;
    }
    updates['firmProfile.website'] = website;
  }

  if (payload.logoUrl !== undefined) {
    const logoUrl = sanitizeString(payload.logoUrl, 500);
    if (logoUrl && !isValidHttpUrl(logoUrl)) {
      const err = new Error('Logo URL must be a valid http:// or https:// URL.');
      err.statusCode = 400;
      throw err;
    }
    updates['firmProfile.logoUrl'] = logoUrl;
  }

  if (payload.frnNumber !== undefined) {
    updates['firmProfile.frnNumber'] = sanitizeString(payload.frnNumber, 50);
  }

  if (payload.gstin !== undefined) {
    updates['firmProfile.gstin'] = sanitizeString(payload.gstin, 20).toUpperCase();
  }

  const updated = await FirmSettings.findOneAndUpdate(
    { firmId },
    {
      $set: {
        ...updates,
        updatedBy: userId,
      },
      $setOnInsert: { firmId },
    },
    { upsert: true, new: true }
  ).lean();

  return toAdminFirmProfileDTO(updated);
}

export async function getClientFirmInfo({ firmId, clientId }) {
  if (!clientId || !mongoose.Types.ObjectId.isValid(clientId)) {
    const err = new Error('Client relationship not found.');
    err.statusCode = 403;
    throw err;
  }

  const client = await Client.findOne({
    _id: clientId,
    firmId,
    isDeleted: false,
  })
    .select('_id firmId')
    .lean();

  if (!client) {
    const err = new Error('Client relationship not found.');
    err.statusCode = 404;
    throw err;
  }

  const settings = await FirmSettings.findOne({ firmId: client.firmId }).lean();
  return toClientFirmInfoDTO(settings);
}

export async function getAdminAccountProfile(userId) {
  const user = await User.findById(userId)
    .select('name email role designation phone lastLoginAt createdAt')
    .lean();
  if (!user) {
    const err = new Error('Account not found.');
    err.statusCode = 404;
    throw err;
  }
  return {
    id: user._id.toString(),
    name: user.name || '',
    email: user.email || '',
    role: user.role,
    designation: user.designation || '',
    phone: user.phone || '',
    lastLoginAt: user.lastLoginAt || null,
    createdAt: user.createdAt,
  };
}

export async function updateAdminAccountProfile({ userId, payload = {} }) {
  const updates = {};

  if (payload.name !== undefined) {
    const name = sanitizeString(payload.name, 100);
    if (!name || name.length < 2) {
      const err = new Error('Full name must be at least 2 characters.');
      err.statusCode = 400;
      throw err;
    }
    updates.name = name;
  }

  if (payload.designation !== undefined) {
    updates.designation = sanitizeString(payload.designation, 100);
  }

  if (payload.phone !== undefined) {
    updates.phone = sanitizeString(payload.phone, 30);
  }

  const updated = await User.findByIdAndUpdate(
    userId,
    { $set: updates },
    { new: true, runValidators: true }
  )
    .select('name email role designation phone lastLoginAt createdAt')
    .lean();

  if (!updated) {
    const err = new Error('Account not found.');
    err.statusCode = 404;
    throw err;
  }

  return {
    id: updated._id.toString(),
    name: updated.name || '',
    email: updated.email || '',
    role: updated.role,
    designation: updated.designation || '',
    phone: updated.phone || '',
    lastLoginAt: updated.lastLoginAt || null,
    createdAt: updated.createdAt,
  };
}

export async function getFirmStorageStatus(firmId) {
  const firmObjectId = new mongoose.Types.ObjectId(firmId);

  const [storageCheck, stats] = await Promise.all([
    checkStorageConfiguration(),
    Document.aggregate([
      {
        $match: {
          firmId: firmObjectId,
          uploadStatus: 'UPLOADED',
        },
      },
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 },
          bytes: { $sum: { $ifNull: ['$fileSize', 0] } },
        },
      },
    ]),
  ]);

  let activeFiles = 0;
  let archivedFiles = 0;
  let totalBytes = 0;

  for (const row of stats) {
    if (row._id === 'ACTIVE') {
      activeFiles = row.count;
      totalBytes += row.bytes;
    } else if (row._id === 'ARCHIVED') {
      archivedFiles = row.count;
      totalBytes += row.bytes;
    }
  }

  return {
    provider: 'GOOGLE_CLOUD_STORAGE',
    configured: storageCheck.configured,
    reachable: storageCheck.reachable,
    totalFiles: activeFiles + archivedFiles,
    activeFiles,
    archivedFiles,
    totalBytes,
  };
}
