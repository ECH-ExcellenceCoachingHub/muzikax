/**
 * Rate limits for endpoints that can be abused: guessing passwords and sign-in
 * codes, flooding email (sign-up, password reset, contact form), running up the
 * Gemini bill, inflating play counts, and spamming uploads/payments.
 *
 * Mobile users in Rwanda often share one public IP (carrier NAT), so there is
 * no blanket per-IP limit; sign-in limits are keyed on IP + email, and signed-in
 * actions on the user ID. Counters are in memory: they reset on restart and are
 * per server instance, which is fine for a single Render instance.
 */
const rateLimit = require('express-rate-limit');
const { verifyAccessToken } = require('../utils/jwt');

const MINUTE = 60 * 1000;

const userIdFromToken = (req) => {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) return null;
  const decoded = verifyAccessToken(header.slice(7));
  return decoded && decoded.id ? String(decoded.id) : null;
};

const byIp = (req) => req.ip;
const byIpAndEmail = (req) =>
  `${req.ip}|${typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : ''}`;
const byUserOrIp = (req) => {
  const id = userIdFromToken(req);
  return id ? `user:${id}` : `ip:${req.ip}`;
};

const limiter = ({ windowMs, limit, message, keyGenerator = byIp, skipSuccessfulRequests = false }) =>
  rateLimit({
    windowMs,
    limit,
    keyGenerator,
    skipSuccessfulRequests,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { message }
  });

module.exports = {
  // Failed attempts only, so people who sign in normally are never blocked
  login: limiter({
    windowMs: 15 * MINUTE, limit: 10, keyGenerator: byIpAndEmail, skipSuccessfulRequests: true,
    message: 'Too many failed sign-in attempts. Please wait 15 minutes and try again.'
  }),
  register: limiter({
    windowMs: 60 * MINUTE, limit: 20,
    message: 'Too many accounts created from this network. Please try again later.'
  }),
  passwordReset: limiter({
    windowMs: 60 * MINUTE, limit: 5, keyGenerator: byIpAndEmail,
    message: 'Too many password reset requests. Please try again in an hour.'
  }),
  otpVerify: limiter({
    windowMs: 15 * MINUTE, limit: 10, keyGenerator: byIpAndEmail, skipSuccessfulRequests: true,
    message: 'Too many incorrect codes. Please wait 15 minutes and try again.'
  }),
  otpSend: limiter({
    windowMs: 15 * MINUTE, limit: 5, keyGenerator: byIpAndEmail,
    message: 'Too many code requests. Please wait a few minutes.'
  }),
  refreshToken: limiter({
    windowMs: 15 * MINUTE, limit: 100,
    message: 'Too many requests. Please try again shortly.'
  }),
  contact: limiter({
    windowMs: 60 * MINUTE, limit: 10,
    message: 'Too many messages sent. Please try again later.'
  }),
  ai: limiter({
    windowMs: 15 * MINUTE, limit: 30, keyGenerator: byUserOrIp,
    message: 'You are sending messages too quickly. Please wait a few minutes.'
  }),
  plays: limiter({
    windowMs: MINUTE, limit: 120,
    message: 'Too many requests.'
  }),
  uploads: limiter({
    windowMs: 60 * MINUTE, limit: 60, keyGenerator: byUserOrIp,
    message: 'Upload limit reached. Please try again later.'
  }),
  payments: limiter({
    windowMs: 15 * MINUTE, limit: 20, keyGenerator: byUserOrIp,
    message: 'Too many payment attempts. Please wait a few minutes.'
  }),
  withdrawals: limiter({
    windowMs: 60 * MINUTE, limit: 10, keyGenerator: byUserOrIp,
    message: 'Too many withdrawal requests. Please try again later.'
  })
};
