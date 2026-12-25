import dotenv from 'dotenv';
import mongoose from 'mongoose';
import { connectDatabase } from '../config/database.js';
import { SuperAdmin } from '../models/SuperAdmin.js';

dotenv.config({ path: new URL('../../.env', import.meta.url) });

export async function seedSuperAdminAccount({
  name = process.env.SUPER_ADMIN_NAME,
  email = process.env.SUPER_ADMIN_EMAIL,
  password = process.env.SUPER_ADMIN_PASSWORD,
} = {}) {
  const normalizedName = name?.trim();
  const normalizedEmail = email?.trim().toLowerCase();

  if (!normalizedName || !normalizedEmail || !password) {
    throw new Error(
      'SUPER_ADMIN_NAME, SUPER_ADMIN_EMAIL, and SUPER_ADMIN_PASSWORD must be configured.'
    );
  }

  if (password.length < 8) {
    throw new Error('SUPER_ADMIN_PASSWORD must be at least 8 characters long.');
  }

  const existingSuperAdmin = await SuperAdmin.findOne({ role: 'SUPER_ADMIN' }).lean();
  if (existingSuperAdmin) {
    return {
      created: false,
      reason: 'SUPER_ADMIN_EXISTS',
      email: existingSuperAdmin.email,
    };
  }

  const existingEmail = await SuperAdmin.findOne({ email: normalizedEmail }).lean();
  if (existingEmail) {
    return {
      created: false,
      reason: 'EMAIL_EXISTS',
      email: existingEmail.email,
    };
  }

  const account = await SuperAdmin.create({
    name: normalizedName,
    email: normalizedEmail,
    password,
    role: 'SUPER_ADMIN',
    status: 'ACTIVE',
  });

  return {
    created: true,
    id: account._id.toString(),
    email: account.email,
    status: account.status,
  };
}

async function runCli() {
  try {
    await connectDatabase();
    const result = await seedSuperAdminAccount();
    if (!result.created) {
      console.log(
        `Seed skipped: A SUPER_ADMIN account already exists (${result.email}). No password or account was overwritten.`
      );
      return;
    }
    console.log(
      `Initial SUPER_ADMIN account created for ${result.email} (status: ${result.status}).`
    );
  } catch (error) {
    console.error('Failed to seed Super Admin account:', error.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

const isDirectExecution =
  process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href;

if (isDirectExecution) {
  runCli();
}
