const { test } = require('node:test');
const assert = require('node:assert/strict');
const itecPay = require('../src/services/itecPayService');

test('extractStatus: trusts transaction_status over an HTTP-like status', () => {
  assert.equal(itecPay.extractStatus({ status: 200, transaction_status: 'cancelled' }), 'failed');
  assert.equal(itecPay.extractStatus({ status: '200', data: { payment_status: 'SUCCESS' } }), 'completed');
  // A bare numeric status is never read as success
  assert.equal(itecPay.extractStatus({ status: 200 }), 'pending');
});

test('extractStatus: unknown or missing values stay pending', () => {
  assert.equal(itecPay.extractStatus(null), 'pending');
  assert.equal(itecPay.extractStatus({}), 'pending');
  assert.equal(itecPay.extractStatus({ status: 'processing' }), 'pending');
});

test('extractStatus: failure words are failed', () => {
  for (const s of ['failed', 'Declined', 'EXPIRED', 'reversed']) {
    assert.equal(itecPay.extractStatus({ status: s }), 'failed', s);
  }
});

test('normalizePhone: accepts Rwandan formats, rejects others', () => {
  assert.equal(itecPay.normalizePhone('+250 788 123 456'), '0788123456');
  assert.equal(itecPay.normalizePhone('250788123456'), '0788123456');
  assert.equal(itecPay.normalizePhone('788123456'), '0788123456');
  assert.equal(itecPay.normalizePhone('0788123456'), '0788123456');
  assert.throws(() => itecPay.normalizePhone('0688123456'), { code: 'INVALID_PHONE' });
  assert.throws(() => itecPay.normalizePhone('12345'), { code: 'INVALID_PHONE' });
  assert.throws(() => itecPay.normalizePhone(undefined), { code: 'INVALID_PHONE' });
});

test('resolveProvider maps client methods', () => {
  assert.equal(itecPay.resolveProvider('momo'), 'mtn');
  assert.equal(itecPay.resolveProvider('Airtel_Money'), 'airtel');
  assert.equal(itecPay.resolveProvider('itecpay'), 'card');
  assert.equal(itecPay.resolveProvider('paypal'), null);
});

test('isValidCallbackSecret: exact match only', () => {
  const saved = process.env.ITECPAY_CALLBACK_SECRET;
  process.env.ITECPAY_CALLBACK_SECRET = 'correct-horse-battery';
  try {
    assert.equal(itecPay.isValidCallbackSecret('correct-horse-battery'), true);
    assert.equal(itecPay.isValidCallbackSecret('correct-horse-batter'), false);
    assert.equal(itecPay.isValidCallbackSecret(''), false);
    assert.equal(itecPay.isValidCallbackSecret(undefined), false);
    delete process.env.ITECPAY_CALLBACK_SECRET;
    // No secret configured: every callback is refused
    assert.equal(itecPay.isValidCallbackSecret('anything'), false);
  } finally {
    if (saved === undefined) delete process.env.ITECPAY_CALLBACK_SECRET;
    else process.env.ITECPAY_CALLBACK_SECRET = saved;
  }
});
