export function isValidEmail(email) {
  return typeof email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export function validatePasswordStrength(password) {
  if (typeof password !== 'string' || password.length < 8) {
    return 'Password must be at least 8 characters long.';
  }
  return null;
}

export function sanitizeUser(userDoc) {
  if (!userDoc) return null;
  const accountStatus =
    userDoc.accountStatus || (userDoc.status === 'ACTIVE' ? 'ACTIVE' : 'DISABLED');
  return {
    id: userDoc._id.toString(),
    firmId: (userDoc.firmId || userDoc._id).toString(),
    clientId: userDoc.clientId ? userDoc.clientId.toString() : null,
    name: userDoc.name,
    email: userDoc.email,
    role: userDoc.role,
    status: userDoc.status,
    accountStatus,
    lastLogin: userDoc.lastLoginAt || userDoc.lastLogin || null,
    lastLoginAt: userDoc.lastLoginAt || userDoc.lastLogin || null,
    createdAt: userDoc.createdAt,
    updatedAt: userDoc.updatedAt,
  };
}
