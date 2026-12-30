/**
 * Refresh token in an httpOnly cookie.
 *
 * A refresh token in localStorage can be read by any script that runs on the site
 * (an XSS bug, a compromised dependency) and lives for days. In an httpOnly cookie,
 * page scripts cannot read it at all.
 *
 * Every JSON response that carries a `refreshToken` also sets it as a cookie
 * (login, register, Google, 2FA, refresh, password change). POST /api/auth/refresh-token
 * accepts the token from the body or from this cookie.
 *
 * The body still carries the token, as a fallback: the site (muzikax.com) and the API
 * (onrender.com) are different sites, so browsers that block cross-site cookies (Safari,
 * the iOS app) never send the cookie back. The frontend stores the token only when it
 * has checked that the cookie does not work (see frontend/src/lib/authTokens.ts).
 * Serving the API from a subdomain such as api.muzikax.com (REFRESH_COOKIE_DOMAIN=.muzikax.com)
 * makes the cookie first-party, and then it works everywhere.
 */
const jwt = require('jsonwebtoken');

const COOKIE_NAME = 'mx_rt';
const COOKIE_PATH = '/api/auth';

const isProduction = () => process.env.NODE_ENV === 'production';

const cookieOptions = () => {
  const sameSite = (process.env.REFRESH_COOKIE_SAMESITE || (isProduction() ? 'none' : 'lax')).toLowerCase();
  const options = {
    httpOnly: true,
    // SameSite=None is only accepted on Secure cookies
    secure: sameSite === 'none' || isProduction(),
    sameSite,
    path: COOKIE_PATH
  };
  if (process.env.REFRESH_COOKIE_DOMAIN) options.domain = process.env.REFRESH_COOKIE_DOMAIN;
  // Partitioned (CHIPS): still sent when browsers block ordinary third-party cookies
  if (sameSite === 'none') options.partitioned = true;
  return options;
};

/** Read our cookie from the Cookie header (no cookie-parser needed) */
const readRefreshCookie = (req) => {
  const header = req.headers.cookie;
  if (!header) return null;
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    if (part.slice(0, eq).trim() === COOKIE_NAME) {
      try {
        return decodeURIComponent(part.slice(eq + 1).trim()) || null;
      } catch (e) {
        return null;
      }
    }
  }
  return null;
};

const setRefreshCookie = (res, token) => {
  const decoded = jwt.decode(token);
  const options = cookieOptions();
  if (decoded && decoded.exp) options.expires = new Date(decoded.exp * 1000);
  res.cookie(COOKIE_NAME, token, options);
};

const clearRefreshCookie = (res) => {
  const { expires, ...options } = cookieOptions();
  res.clearCookie(COOKIE_NAME, options);
};

/** Wraps res.json: a response that carries a refresh token also sets the cookie */
const refreshCookie = (req, res, next) => {
  const originalJson = res.json.bind(res);
  res.json = (body) => {
    if (body && typeof body === 'object' && typeof body.refreshToken === 'string' && !res.headersSent) {
      try {
        setRefreshCookie(res, body.refreshToken);
      } catch (e) {
        console.warn('Could not set refresh cookie:', e.message);
      }
    }
    return originalJson(body);
  };
  next();
};

module.exports = { refreshCookie, readRefreshCookie, clearRefreshCookie, COOKIE_NAME };
