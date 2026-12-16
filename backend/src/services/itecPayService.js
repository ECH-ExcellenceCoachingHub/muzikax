const axios = require('axios');
const crypto = require('crypto');

/**
 * ITEC Pay gateway client.
 *
 * Keys are sent in the request body (`key`), one per channel:
 *   ITECPAY_API_KEY_MOBILE_MONEY  MTN (and Spenn, which reuses the MTN key)
 *   ITECPAY_API_KEY_AIRTEL_MONEY  Airtel
 *   ITECPAY_API_KEY_CARD          Card (hosted Pesapal page)
 */
const BASE_URL = (process.env.ITECPAY_BASE_URL || 'https://pay.itecpay.rw').replace(/\/$/, '');
const TIMEOUT_MS = 30000;

const SUCCESS_STATUSES = ['completed', 'success', 'successful', 'paid', 'approved'];
const FAILED_STATUSES = ['failed', 'failure', 'cancelled', 'canceled', 'declined', 'rejected', 'expired', 'error', 'reversed'];

const PROVIDERS = ['mtn', 'airtel', 'spenn', 'card'];

/** Map a client payment_method to an ITEC Pay provider */
const resolveProvider = (method) => {
  const m = String(method || '').toLowerCase();
  if (m === 'card' || m === 'itecpay') return 'card';
  if (m === 'airtel' || m === 'airtel_money') return 'airtel';
  if (m === 'spenn') return 'spenn';
  if (m === 'mtn' || m === 'mobile_money' || m === 'momo') return 'mtn';
  return null;
};

const getKey = (provider) => {
  const key = {
    mtn: process.env.ITECPAY_API_KEY_MOBILE_MONEY,
    spenn: process.env.ITECPAY_API_KEY_MOBILE_MONEY,
    airtel: process.env.ITECPAY_API_KEY_AIRTEL_MONEY,
    card: process.env.ITECPAY_API_KEY_CARD
  }[provider];
  if (!key) {
    const err = new Error(`ITEC Pay key for "${provider}" is not configured`);
    err.code = 'ITECPAY_NOT_CONFIGURED';
    throw err;
  }
  return key;
};

/** +250788123456 / 250788123456 / 788123456 -> 0788123456 */
const normalizePhone = (phone) => {
  let digits = String(phone || '').replace(/\D/g, '');
  if (digits.startsWith('250') && digits.length === 12) digits = digits.slice(3);
  if (digits.length === 9 && digits.startsWith('7')) digits = `0${digits}`;
  if (!/^07\d{8}$/.test(digits)) {
    const err = new Error('Enter a valid Rwandan phone number (07XXXXXXXX)');
    err.code = 'INVALID_PHONE';
    throw err;
  }
  return digits;
};

const generateReference = () => crypto.randomUUID();

/**
 * Pick the real payment status out of a gateway response.
 * `transaction_status` / `payment_status` win; the generic `status` field is often
 * an HTTP-style code (200) and trusting it once let cancelled payments through.
 */
const extractStatus = (data) => {
  if (!data || typeof data !== 'object') return 'pending';
  const nested = data.data && typeof data.data === 'object' ? data.data : {};
  const candidates = [
    data.transaction_status, data.payment_status,
    nested.transaction_status, nested.payment_status,
    data.status, nested.status
  ];
  for (const value of candidates) {
    if (value === undefined || value === null || value === '') continue;
    const s = String(value).trim().toLowerCase();
    if (/^\d+$/.test(s)) continue; // HTTP-ish code, not a payment status
    if (SUCCESS_STATUSES.includes(s)) return 'completed';
    if (FAILED_STATUSES.includes(s)) return 'failed';
    return 'pending';
  }
  return 'pending';
};

const extractAmount = (data) => {
  const nested = data?.data && typeof data.data === 'object' ? data.data : {};
  const raw = data?.amount ?? nested.amount ?? data?.paid_amount ?? nested.paid_amount;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
};

const post = async (path, body) => {
  const { data } = await axios.post(`${BASE_URL}/${path}`, body, {
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    timeout: TIMEOUT_MS
  });
  return data;
};

/** Push a payment prompt to the customer's phone */
const initializeMobileMoneyPayment = async ({ amount, phone, provider = 'mtn', reqRef }) => {
  const body = {
    amount: Math.round(Number(amount)),
    phone: normalizePhone(phone),
    key: getKey(provider),
    req_ref: reqRef
  };
  const data = await post('api2/pay', body);

  if (extractStatus(data) === 'failed' || data?.success === false) {
    const err = new Error(data?.message || 'Mobile money request was rejected');
    err.code = 'ITECPAY_REJECTED';
    err.details = data;
    throw err;
  }

  return {
    reference: reqRef,
    transactionId: data?.transaction_id || data?.data?.transaction_id || null,
    raw: data
  };
};

/** Generate a hosted card payment (Pesapal) link */
const initializeCardPayment = async ({ amount, reqRef, email, phone, description, callbackUrl }) => {
  const body = {
    amount: Math.round(Number(amount)),
    key: getKey('card'),
    req_ref: reqRef,
    email: email || undefined,
    phone: phone ? String(phone).replace(/\D/g, '') : undefined,
    description,
    callback_url: callbackUrl
  };
  const data = await post('api/pay/apis/pesapal/generatecode', body);
  const nested = data?.data && typeof data.data === 'object' ? data.data : {};

  // ITEC Pay can answer "success" with an empty PCODE when the key is wrong
  const pcode = data?.PCODE || data?.pcode || nested.PCODE || nested.pcode;
  const link = data?.link || data?.payment_link || data?.url || data?.redirect_url ||
    nested.link || nested.payment_link || nested.url || nested.redirect_url;

  if (!pcode || !link) {
    const err = new Error('Card payment could not be started (gateway returned no payment link)');
    err.code = 'ITECPAY_NO_PCODE';
    err.details = data;
    throw err;
  }

  return { reference: reqRef, pcode: String(pcode), authorizationUrl: link, raw: data };
};

/**
 * Single entry point: creates the req_ref and routes to the right channel.
 * Returns { authorization_url, reference, transaction_id }.
 */
const initializeTransaction = async ({ provider, amount, phone, email, description, callbackUrl, reference }) => {
  if (!PROVIDERS.includes(provider)) throw new Error(`Unsupported payment provider: ${provider}`);
  const reqRef = reference || generateReference();

  if (provider === 'card') {
    const r = await initializeCardPayment({ amount, reqRef, email, phone, description, callbackUrl });
    return { authorization_url: r.authorizationUrl, reference: reqRef, transaction_id: r.pcode };
  }

  const r = await initializeMobileMoneyPayment({ amount, phone, provider, reqRef });
  return { authorization_url: null, reference: reqRef, transaction_id: r.transactionId };
};

/** Ask the gateway for a status. Never throws: polling relies on this. */
const checkPaymentStatus = async ({ reference, transactionId, provider = 'mtn' }) => {
  try {
    const data = await post('api2/verify', {
      key: getKey(provider),
      action: 'status_check',
      req_ref: reference,
      transaction_id: transactionId || undefined
    });
    return { status: extractStatus(data), amount: extractAmount(data), raw: data };
  } catch (error) {
    console.warn('ITEC Pay status check failed:', error.response?.status, error.message);
    return { status: 'pending', amount: null, error: error.message };
  }
};

/** Throws unless the gateway confirms the payment was completed */
const verifyPayment = async (args) => {
  const result = await checkPaymentStatus(args);
  if (result.status !== 'completed') {
    const err = new Error(`Payment not completed (status: ${result.status})`);
    err.code = 'PAYMENT_NOT_COMPLETED';
    err.result = result;
    throw err;
  }
  return result;
};

/** Constant-time check of the webhook ?secret= */
const isValidCallbackSecret = (secret) => {
  const expected = process.env.ITECPAY_CALLBACK_SECRET;
  if (!expected || !secret) return false;
  const a = Buffer.from(String(secret));
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};

module.exports = {
  resolveProvider,
  generateReference,
  normalizePhone,
  initializeTransaction,
  initializeMobileMoneyPayment,
  initializeCardPayment,
  checkPaymentStatus,
  verifyPayment,
  isValidCallbackSecret,
  extractStatus
};
