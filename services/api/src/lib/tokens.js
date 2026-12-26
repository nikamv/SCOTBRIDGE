import jwt from 'jsonwebtoken';
import { AppError, ERROR_CODES } from '@scotbridge/shared';
import { config } from '../config/index.js';

export function signAccess(payload, expiresIn = config.JWT_ACCESS_EXPIRES_IN) {
  return jwt.sign(payload, config.JWT_ACCESS_SECRET, { expiresIn, issuer: 'scotbridge' });
}

export function verifyAccess(token) {
  try {
    return jwt.verify(token, config.JWT_ACCESS_SECRET, { issuer: 'scotbridge' });
  } catch (e) {
    throw new AppError(
      401,
      ERROR_CODES.UNAUTHENTICATED,
      e.name === 'TokenExpiredError' ? 'Token expired' : 'Invalid token',
    );
  }
}

/** "7d" / "15m" -> milliseconds */
export function ttlMs(s) {
  const m = /^(\d+)([smhd])$/.exec(s);
  if (!m) throw new Error(`bad duration ${s}`);
  return Number(m[1]) * { s: 1e3, m: 6e4, h: 36e5, d: 864e5 }[m[2]];
}
