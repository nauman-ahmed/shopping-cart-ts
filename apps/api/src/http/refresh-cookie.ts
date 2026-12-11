import { Request, Response } from 'express';

export const REFRESH_COOKIE = 'refresh_token';

/**
 * The refresh token lives in a cookie that JavaScript cannot read (httpOnly), so an XSS bug cannot
 * steal it, and that other sites cannot make the browser send (SameSite=Strict), which blocks CSRF.
 * Secure (HTTPS only) is on in production; COOKIE_SECURE=false turns it off for plain-HTTP setups.
 */
const secure = () => (process.env.COOKIE_SECURE ? process.env.COOKIE_SECURE === 'true' : process.env.NODE_ENV === 'production');

const options = () => ({ httpOnly: true, sameSite: 'strict' as const, secure: secure(), path: '/' });

export function setRefreshCookie(res: Response, token: string, maxAgeSeconds: number): void {
  res.cookie(REFRESH_COOKIE, token, { ...options(), maxAge: maxAgeSeconds * 1000 });
}

export function clearRefreshCookie(res: Response): void {
  res.clearCookie(REFRESH_COOKIE, options());
}

/** Reads one cookie from the Cookie header, without pulling in a cookie-parser middleware. */
export function readRefreshCookie(req: Request): string | null {
  for (const part of (req.headers.cookie ?? '').split(';')) {
    const [name, ...value] = part.trim().split('=');
    if (name === REFRESH_COOKIE) return decodeURIComponent(value.join('=')) || null;
  }
  return null;
}
