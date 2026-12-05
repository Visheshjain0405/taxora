import { User } from '../models/User.js';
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

  const isPasswordValid = await user.comparePassword(password);
  if (!isPasswordValid) {
    const err = new Error('Invalid email or password.');
    err.statusCode = 401;
    throw err;
  }

  if (user.status !== 'ACTIVE') {
    const err = new Error('Your account is inactive. Contact an administrator.');
    err.statusCode = 403;
    throw err;
  }

  user.lastLogin = new Date();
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
