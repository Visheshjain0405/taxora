import { User } from '../models/User.js';
import { Client } from '../models/Client.js';
import { Firm } from '../models/Firm.js';
import { signAuthToken } from '../utils/jwt.js';
import { sanitizeUser } from '../utils/validation.js';

async function assertActiveFirmForUser(user) {
  if (!user?.firmId) {
    const err = new Error('Your account is missing a valid firm association.');
    err.statusCode = 403;
    throw err;
  }
  const firm = await Firm.findById(user.firmId).select('_id status').lean();
  if (!firm) {
    const err = new Error('Associated firm does not exist.');
    err.statusCode = 403;
    throw err;
  }
  if (firm.status === 'SUSPENDED') {
    const err = new Error('Your firm account is currently suspended.');
    err.statusCode = 403;
    throw err;
  }
  if (firm.status === 'DISABLED') {
    const err = new Error('Your firm account is disabled.');
    err.statusCode = 403;
    throw err;
  }
  if (!['ACTIVE', 'TRIAL'].includes(firm.status)) {
    const err = new Error('Your firm account is not active.');
    err.statusCode = 403;
    throw err;
  }
}

export async function isInitialSetupRequired() {
  return false;
}

export async function createInitialAdmin() {
  const err = new Error(
    'Public administrator setup is disabled. New firms must be provisioned by a Super Admin.'
  );
  err.statusCode = 403;
  throw err;
}

export async function authenticateAdmin({ email, password }) {
  const normalizedEmail = email.trim().toLowerCase();
  const user = await User.findOne({ email: normalizedEmail }).select('+password');

  if (!user) {
    const err = new Error('Invalid email or password.');
    err.statusCode = 401;
    throw err;
  }

  if (user.role === 'CLIENT') {
    const err = new Error('Please sign in through the Client Portal login.');
    err.statusCode = 403;
    throw err;
  }

  const isPasswordValid = await user.comparePassword(password);
  if (!isPasswordValid) {
    const err = new Error('Invalid email or password.');
    err.statusCode = 401;
    throw err;
  }

  if (user.status !== 'ACTIVE' || user.accountStatus === 'DISABLED') {
    const err = new Error('Your account is inactive. Contact an administrator.');
    err.statusCode = 403;
    throw err;
  }

  await assertActiveFirmForUser(user);

  const now = new Date();
  user.lastLogin = now;
  user.lastLoginAt = now;
  await user.save();

  const token = signAuthToken({
    userId: user._id.toString(),
    role: user.role,
  });

  return {
    token,
    user: sanitizeUser(user),
  };
}

export async function authenticateClient({ email, password }) {
  const normalizedEmail = email.trim().toLowerCase();
  const user = await User.findOne({ email: normalizedEmail }).select('+password');

  if (!user || user.role !== 'CLIENT') {
    const err = new Error('Invalid email or password.');
    err.statusCode = 401;
    throw err;
  }

  if (user.accountStatus === 'INVITED') {
    const err = new Error(
      'Your portal account has not been activated yet. Please use your invitation link.'
    );
    err.statusCode = 403;
    throw err;
  }

  if (user.accountStatus === 'DISABLED' || user.status !== 'ACTIVE') {
    const err = new Error(
      'Your portal account is disabled. Please contact your CA firm administrator.'
    );
    err.statusCode = 403;
    throw err;
  }

  const isPasswordValid = await user.comparePassword(password);
  if (!isPasswordValid) {
    const err = new Error('Invalid email or password.');
    err.statusCode = 401;
    throw err;
  }

  const linkedClient = await Client.findOne({
    _id: user.clientId,
    firmId: user.firmId,
    isDeleted: false,
  });

  if (!linkedClient) {
    const err = new Error('Associated client record is unavailable.');
    err.statusCode = 403;
    throw err;
  }

  await assertActiveFirmForUser(user);

  const now = new Date();
  user.lastLogin = now;
  user.lastLoginAt = now;
  await user.save();

  const token = signAuthToken({
    userId: user._id.toString(),
    role: 'CLIENT',
    clientId: linkedClient._id.toString(),
  });

  return {
    token,
    user: sanitizeUser(user),
    client: {
      id: linkedClient._id.toString(),
      clientId: linkedClient.clientId,
      fullName: linkedClient.fullName,
    },
  };
}
