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
  return {
    id: userDoc._id,
    firmId: (userDoc.firmId || userDoc._id).toString(),
    name: userDoc.name,
    email: userDoc.email,
    role: userDoc.role,
    status: userDoc.status,
    lastLogin: userDoc.lastLogin,
    createdAt: userDoc.createdAt,
    updatedAt: userDoc.updatedAt,
  };
}
