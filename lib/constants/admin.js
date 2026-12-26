/**
 * Authorized administrator email allowlist.
 * Always compare against the cryptographically verified JWT email on the server —
 * NEVER trust an email supplied from client state or form inputs.
 */
export const PRIMARY_ADMIN_EMAIL = 'sajjadjim15@gmail.com';

export function getAdminEmailAllowlist() {
  const extra = (process.env.ADMIN_EMAIL_ALLOWLIST || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return Array.from(new Set([PRIMARY_ADMIN_EMAIL.toLowerCase(), ...extra]));
}

export function isEmailInAdminAllowlist(email) {
  if (!email || typeof email !== 'string') return false;
  return getAdminEmailAllowlist().includes(email.trim().toLowerCase());
}
