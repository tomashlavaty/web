import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

// Admin password, stored only as a scrypt hash so the repository never holds
// the password itself. It cannot be changed from the app. In production set the
// ADMIN_PASSWORD_HASH environment variable (generate it with
// `npm run hash-password`); the constant below is only the local default.
const DEFAULT_ADMIN_PASSWORD_HASH = 'scrypt:NH0ApMoW59Zbld_AQEplVw:0lzCnOrTvhCnC8cM160BZ_LsFKMfmqcZGjzRkKb1CXY';
export const ADMIN_PASSWORD_HASH = process.env.ADMIN_PASSWORD_HASH?.trim() || DEFAULT_ADMIN_PASSWORD_HASH;

export function hashPassword(password, salt = randomBytes(16)) {
  return `scrypt:${salt.toString('base64url')}:${scryptSync(String(password), salt, 32).toString('base64url')}`;
}

export function checkPassword(password, stored) {
  const [kind, salt, hash] = String(stored).split(':');
  if (kind !== 'scrypt' || !salt || !hash || typeof password !== 'string' || !password) return false;
  const expected = Buffer.from(hash, 'base64url');
  const actual = scryptSync(password, Buffer.from(salt, 'base64url'), expected.length);
  return timingSafeEqual(actual, expected);
}

/** Simple in-memory brute-force guard: too many failures from one address → wait. */
export function createLoginLimiter({ maxFailures = 10, windowMs = 15 * 60 * 1000, clock = () => Date.now() } = {}) {
  const failures = new Map(); // key -> { count, first }
  const entry = (key) => {
    const e = failures.get(key);
    if (e && clock() - e.first > windowMs) { failures.delete(key); return undefined; }
    return e;
  };
  return {
    blocked: (key) => (entry(key)?.count ?? 0) >= maxFailures,
    fail(key) {
      const e = entry(key);
      if (e) e.count += 1; else failures.set(key, { count: 1, first: clock() });
    },
    reset: (key) => failures.delete(key),
  };
}
