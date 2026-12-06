import { User } from '../models/User.js';
import { Client } from '../models/Client.js';
import { signAuthToken } from '../utils/jwt.js';
import { sanitizeUser } from '../utils/validation.js';

export async function isInitialSetupRequired() {
  const existingAdmin = await User.exists({ role: 'ADMIN' });
  return !existingAdmin;
}

export async function createInitialAdmin({ name, email, password }) {
  const existingAdmin = await User.exists({ role: 'ADMIN' });
  if (existingAdmin) {
    const err = new Error('Initial administrator setup is already completed.');
    err.statusCode = 403;
    throw err;
  }

  const user = await User.create({
    name: name.trim(),
    email: email.trim().toLowerCase(),
    password,
    role: 'ADMIN',
    status: 'ACTIVE',
    accountStatus: 'ACTIVE',
  });

  return sanitizeUser(user);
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
