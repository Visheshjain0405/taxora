export function getAllowedOrigins() {
  const combined = [
    process.env.CLIENT_URL,
    process.env.FRONTEND_URL,
    process.env.SUPER_ADMIN_URL,
  ]
    .filter(Boolean)
    .join(',');

  const origins = combined
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  if (origins.length === 0) {
    return ['http://localhost:5173', 'http://localhost:5174', 'http://localhost:5175'];
  }

  return Array.from(new Set(origins));
}

export function isOriginAllowed(origin) {
  if (!origin) return true;
  const normalized = String(origin).trim().replace(/\/+$/, '');
  return getAllowedOrigins().includes(normalized);
}
