/**
 * Artist earnings from track sales, and how much of them can still be withdrawn.
 *
 * A sale of price P goes:  P  -> ITEC Pay keeps its commission ->  net (netValueOf)
 *                          net -> MuzikaX keeps PLATFORM_FEE_PERCENT -> artist share (artistShareOf)
 *
 * `net` is what the gateway reported (`netAmount`). Older payments recorded before
 * `netAmount` existed are estimated as price minus the channel's published fee.
 * PLATFORM_FEE_PERCENT defaults to 0: until it is set, artists get the whole net amount.
 *
 * Refunded payments count for nothing. If a sale is refunded after the artist has
 * withdrawn the money, availableBalance goes negative; it then blocks withdrawals
 * until new sales cover the difference.
 *
 * Every withdrawal that is not rejected or cancelled is reserved, including
 * pending ones: otherwise an artist could file several pending requests that
 * together exceed what they earned.
 */
const Payment = require('../models/Payment');
const Withdrawal = require('../models/Withdrawal');

const percentFromEnv = (name, fallback) => {
  const n = Number(process.env[name]);
  return Number.isFinite(n) && n >= 0 && n < 100 ? n : fallback;
};

// ITEC Ltd's published rates: MTN, Airtel and Spenn 3%; Visa card 5%
const ITECPAY_FEE_PERCENT = {
  mtn: percentFromEnv('ITECPAY_FEE_PERCENT_MTN', 3),
  airtel: percentFromEnv('ITECPAY_FEE_PERCENT_AIRTEL', 3),
  spenn: percentFromEnv('ITECPAY_FEE_PERCENT_SPENN', 3),
  card: percentFromEnv('ITECPAY_FEE_PERCENT_CARD', 5)
};

/** MuzikaX's own cut of each sale, after the gateway fee. 0 = artists keep everything. */
const platformFeePercent = () => percentFromEnv('PLATFORM_FEE_PERCENT', 0);

const AMOUNT_TOLERANCE = 1; // RWF rounding

const feePercentFor = (provider) => ITECPAY_FEE_PERCENT[provider] ?? ITECPAY_FEE_PERCENT.card;

/** What the gateway paid out for one completed sale, in RWF */
const netValueOf = (payment) => {
  if (typeof payment.netAmount === 'number' && Number.isFinite(payment.netAmount)) {
    return payment.netAmount;
  }
  return Math.floor((payment.amount || 0) * (1 - feePercentFor(payment.provider) / 100));
};

/** What the artist receives from one completed sale, in RWF */
const artistShareOf = (payment) =>
  Math.floor(netValueOf(payment) * (1 - platformFeePercent() / 100));

/** Lowest amount the gateway may report for a genuine payment: price minus that channel's fee */
const minimumAcceptedAmount = (price, provider) =>
  Math.floor(price * (1 - feePercentFor(provider) / 100)) - AMOUNT_TOLERANCE;

/** Withdrawal statuses that hold money (everything except rejected/cancelled) */
const RESERVED_STATUSES = ['pending', 'approved', 'paid'];

const sumBy = (items, fn) => items.reduce((sum, item) => sum + fn(item), 0);

/**
 * Pure part of the balance, kept separate so it can be tested without a database.
 * @param payments     completed payments of the artist
 * @param withdrawals  the artist's withdrawals with a reserved status
 */
const computeBalance = (payments, withdrawals) => {
  const grossSales = sumBy(payments, (p) => p.amount || 0);
  const totalEarnings = sumBy(payments, artistShareOf);
  const byStatus = (status) => sumBy(withdrawals.filter((w) => w.status === status), (w) => w.amount);
  const totalPaid = byStatus('paid');
  const totalApproved = byStatus('approved');
  const totalPending = byStatus('pending');

  return {
    grossSales,
    totalEarnings,
    totalPaid,
    totalApproved,
    totalPending,
    // Paid out or approved for payout (kept for existing clients)
    totalWithdrawn: totalPaid + totalApproved,
    availableBalance: totalEarnings - totalPaid - totalApproved - totalPending,
    completedTransactions: payments.length
  };
};

/**
 * Balance of one artist.
 * @param upToWithdrawalId  only count withdrawals created up to this one (ids grow
 *   over time). Used to re-check a new request against the ones filed before it.
 */
const getArtistBalance = async (artistId, upToWithdrawalId = null) => {
  const withdrawalFilter = { artistId, status: { $in: RESERVED_STATUSES } };
  if (upToWithdrawalId) withdrawalFilter._id = { $lte: upToWithdrawalId };
  const [payments, withdrawals] = await Promise.all([
    Payment.find({ sellerId: artistId, status: 'completed' }).select('amount netAmount provider').lean(),
    Withdrawal.find(withdrawalFilter).select('amount status').lean()
  ]);
  return computeBalance(payments, withdrawals);
};

/**
 * MongoDB expression equal to netValueOf() for a payment document,
 * so totals can be computed in the database instead of in memory.
 */
const netValueExpr = () => ({
  $cond: [
    { $isNumber: '$netAmount' },
    '$netAmount',
    {
      $floor: {
        $multiply: [
          { $ifNull: ['$amount', 0] },
          {
            $subtract: [1, {
              $divide: [{
                $switch: {
                  branches: Object.entries(ITECPAY_FEE_PERCENT).map(([provider, pct]) => ({
                    case: { $eq: ['$provider', provider] }, then: pct
                  })),
                  default: ITECPAY_FEE_PERCENT.card
                }
              }, 100]
            }]
          }
        ]
      }
    }
  ]
});

module.exports = {
  feePercentFor,
  platformFeePercent,
  netValueOf,
  artistShareOf,
  minimumAcceptedAmount,
  computeBalance,
  getArtistBalance,
  netValueExpr,
  RESERVED_STATUSES
};
