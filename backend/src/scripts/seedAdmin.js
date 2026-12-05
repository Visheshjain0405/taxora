import dotenv from 'dotenv';
import mongoose from 'mongoose';
import { connectDatabase } from '../config/database.js';
import { User } from '../models/User.js';

dotenv.config({ path: new URL('../../.env', import.meta.url) });

async function seedAdmin() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  const name = process.env.ADMIN_NAME?.trim() || 'Taxora Administrator';

  if (!email || !password) {
    console.error('Error: ADMIN_EMAIL and ADMIN_PASSWORD must be set in .env before seeding.');
    process.exit(1);
  }

  if (password.length < 8) {
    console.error('Error: ADMIN_PASSWORD must be at least 8 characters long.');
    process.exit(1);
  }

  try {
    await connectDatabase();

    const existingAdmin = await User.findOne({ role: 'ADMIN' });
    if (existingAdmin) {
      console.log(`Seed skipped: An ADMIN account already exists (${existingAdmin.email}).`);
      return;
    }

    const existingEmail = await User.findOne({ email });
    if (existingEmail) {
      console.log(`Seed skipped: A user with email ${email} already exists.`);
      return;
    }

    const admin = await User.create({
      name,
      email,
      password,
      role: 'ADMIN',
      status: 'ACTIVE',
    });

    console.log(`Initial ADMIN account created successfully for ${admin.email} (status: ${admin.status}).`);
  } catch (error) {
    console.error('Failed to seed admin account:', error.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

seedAdmin();
