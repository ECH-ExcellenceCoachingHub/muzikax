/**
 * Artist earnings from track sales, and how much of them can still be withdrawn.
 *
 * Earnings are what ITEC Pay actually settled: the gateway keeps its commission,
 * so a sale is worth `netAmount` (reported by the gateway), not the track price.
 * Older payments recorded before `netAmount` existed are estimated as
 * price minus the channel's published fee.
 *
 * Every withdrawal that is not rejected or cancelled is reserved, including
 * pending ones: otherwise an artist could file several pending requests that
 * together exceed what they earned.
 */
const Payment = require('../models/Payment');
const Withdrawal = require('../models/Withdrawal');

// ITEC Ltd's published rates: MTN, Airtel and Spenn 3%; Visa card 5%
const ITECPAY_FEE_PERCENT = {
  mtn: Number(process.env.ITECPAY_FEE_PERCENT_MTN || 3),
  airtel: Number(process.env.ITECPAY_FEE_PERCENT_AIRTEL || 3),
  spenn: Number(process.env.ITECPAY_FEE_PERCENT_SPENN || 3),
  card: Number(process.env.ITECPAY_FEE_PERCENT_CARD || 5)
};

const feePercentFor = (provider) => ITECPAY_FEE_PERCENT[provider] ?? ITECPAY_FEE_PERCENT.card;

/** What one completed sale is worth to the seller, in RWF */
const netValueOf = (payment) => {
  if (typeof payment.netAmount === 'number' && Number.isFinite(payment.netAmount)) {
    return payment.netAmount;
  }
  return Math.floor((payment.amount || 0) * (1 - feePercentFor(payment.provider) / 100));
};

/** Withdrawal statuses that hold money (everything except rejected/cancelled) */
const RESERVED_STATUSES = ['pending', 'approved', 'paid'];

const sumBy = (items, fn) => items.reduce((sum, item) => sum + fn(item), 0);

/**
 * Balance of one artist.
 * @param upToWithdrawalId  only count withdrawals created up to this one (ids grow
 *   over time). Used to re-check a new request against the ones filed before it.
 * @returns {{ grossSales, totalEarnings, totalPaid, totalApproved, totalPending, totalWithdrawn, availableBalance, completedTransactions }}
 */
const getArtistBalance = async (artistId, upToWithdrawalId = null) => {
  const withdrawalFilter = { artistId, status: { $in: RESERVED_STATUSES } };
  if (upToWithdrawalId) withdrawalFilter._id = { $lte: upToWithdrawalId };
  const [payments, withdrawals] = await Promise.all([
    Payment.find({ sellerId: artistId, status: 'completed' }).select('amount netAmount provider').lean(),
    Withdrawal.find(withdrawalFilter).select('amount status').lean()
  ]);

  const grossSales = sumBy(payments, (p) => p.amount || 0);
  const totalEarnings = sumBy(payments, netValueOf);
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

module.exports = { feePercentFor, netValueOf, getArtistBalance, RESERVED_STATUSES };
