const { test } = require('node:test');
const assert = require('node:assert/strict');
const earnings = require('../src/utils/earnings');

const withPlatformFee = (pct, fn) => {
  const saved = process.env.PLATFORM_FEE_PERCENT;
  if (pct === undefined) delete process.env.PLATFORM_FEE_PERCENT;
  else process.env.PLATFORM_FEE_PERCENT = String(pct);
  try { fn(); } finally {
    if (saved === undefined) delete process.env.PLATFORM_FEE_PERCENT;
    else process.env.PLATFORM_FEE_PERCENT = saved;
  }
};

test('netValueOf: uses the amount the gateway reported', () => {
  assert.equal(earnings.netValueOf({ amount: 1000, netAmount: 970, provider: 'mtn' }), 970);
  assert.equal(earnings.netValueOf({ amount: 1000, netAmount: 0, provider: 'mtn' }), 0);
});

test('netValueOf: estimates older payments from the channel fee', () => {
  assert.equal(earnings.netValueOf({ amount: 1000, provider: 'mtn' }), 970);
  assert.equal(earnings.netValueOf({ amount: 1000, provider: 'card' }), 950);
  // Unknown channel: charged at the highest (card) rate, never overstating earnings
  assert.equal(earnings.netValueOf({ amount: 1000 }), 950);
});

test('artistShareOf: no platform fee by default', () => {
  withPlatformFee(undefined, () => {
    assert.equal(earnings.artistShareOf({ amount: 1000, netAmount: 970 }), 970);
  });
});

test('artistShareOf: takes PLATFORM_FEE_PERCENT from the net amount', () => {
  withPlatformFee(10, () => {
    assert.equal(earnings.artistShareOf({ amount: 1000, netAmount: 970 }), 873);
  });
  // Nonsense values fall back to 0
  withPlatformFee('abc', () => {
    assert.equal(earnings.artistShareOf({ amount: 1000, netAmount: 970 }), 970);
  });
  withPlatformFee(150, () => {
    assert.equal(earnings.artistShareOf({ amount: 1000, netAmount: 970 }), 970);
  });
});

test('minimumAcceptedAmount: price minus channel fee, minus 1 RWF rounding', () => {
  assert.equal(earnings.minimumAcceptedAmount(1000, 'mtn'), 969);
  assert.equal(earnings.minimumAcceptedAmount(1000, 'card'), 949);
  // A payment of half the price is never accepted
  assert.ok(500 < earnings.minimumAcceptedAmount(1000, 'mtn'));
});

test('computeBalance: pending, approved and paid withdrawals are all reserved', () => {
  withPlatformFee(undefined, () => {
    const payments = [
      { amount: 1000, netAmount: 970, provider: 'mtn' },
      { amount: 2000, provider: 'card' } // estimated 1900
    ];
    const withdrawals = [
      { amount: 500, status: 'paid' },
      { amount: 300, status: 'approved' },
      { amount: 200, status: 'pending' }
    ];
    const b = earnings.computeBalance(payments, withdrawals);
    assert.equal(b.grossSales, 3000);
    assert.equal(b.totalEarnings, 2870);
    assert.equal(b.totalWithdrawn, 800);
    assert.equal(b.totalPending, 200);
    assert.equal(b.availableBalance, 1870);
    assert.equal(b.completedTransactions, 2);
  });
});

test('computeBalance: a refund after a payout leaves a negative balance', () => {
  withPlatformFee(undefined, () => {
    // The refunded sale is no longer among the completed payments
    const b = earnings.computeBalance([], [{ amount: 970, status: 'paid' }]);
    assert.equal(b.availableBalance, -970);
  });
});
