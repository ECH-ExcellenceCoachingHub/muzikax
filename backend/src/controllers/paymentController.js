const Payment = require('../models/Payment');
const Track = require('../models/Track');
const User = require('../models/User');
const { isValidObjectId } = require('mongoose');
const itecPay = require('../services/itecPayService');
const { toFetchableUrl } = require('../utils/trackPreview');
const { feePercentFor, getArtistBalance, netValueOf } = require('../utils/earnings');

const FRONTEND_URL = (process.env.FRONTEND_URL || 'http://localhost:3000').replace(/\/$/, '');
const AMOUNT_TOLERANCE = 1; // RWF rounding
// ITEC Pay deducts its commission, so the amount it reports can be the net amount.
// Fee rates live in utils/earnings.js (shared with withdrawals).

// Lowest amount the gateway may report for a genuine payment: price minus that channel's fee
const minimumAcceptedAmount = (price, provider) =>
  Math.floor(price * (1 - feePercentFor(provider) / 100)) - AMOUNT_TOLERANCE;

const getDownloadLink = async (payment) => {
  if (payment.status !== 'completed') return null;
  const track = await Track.findById(payment.trackId).select('audioURL');
  // Bucket objects are private: hand the buyer a signed link
  return track ? toFetchableUrl(track.audioURL) : null;
};

const serializePayment = async (payment) => ({
  status: payment.status,
  orderId: payment.momoReferenceId,
  provider: payment.provider,
  amount: payment.amount,
  currency: payment.currency,
  downloadLink: await getDownloadLink(payment),
  completedDate: payment.completedDate,
  failureReason: payment.status === 'failed' ? payment.failureReason : undefined
});

/**
 * Confirm a pending payment with the gateway (never trusts client or webhook body)
 * and check the amount paid covers the price.
 */
const settlePayment = async (payment) => {
  if (payment.status !== 'pending') return payment;

  const result = await itecPay.checkPaymentStatus({
    reference: payment.momoReferenceId,
    transactionId: payment.momoTransactionId,
    provider: payment.provider || 'mtn'
  });

  if (result.status === 'completed') {
    if (result.amount !== null && result.amount < minimumAcceptedAmount(payment.amount, payment.provider)) {
      // Too far below the price to be explained by commission
      payment.status = 'failed';
      payment.failureReason = `Amount reported (${result.amount}) is too low for price (${payment.amount})`;
      console.warn('ITEC Pay amount mismatch:', payment.momoReferenceId, result.amount, payment.amount);
    } else {
      payment.status = 'completed';
      payment.completedDate = new Date();
      // Keep what the gateway actually reported (may be net of commission)
      if (result.amount !== null) payment.netAmount = result.amount;
    }
    await payment.save();
  } else if (result.status === 'failed') {
    payment.status = 'failed';
    payment.failureReason = 'Payment was declined or cancelled';
    await payment.save();
  }
  return payment;
};

// POST /api/payments/request  { trackId, method: mtn|airtel|spenn|card, phoneNumber?, email? }
const requestToPay = async (req, res) => {
  try {
    const { trackId, phoneNumber, email } = req.body;
    const method = req.body.method || req.body.paymentMethod || 'mtn';
    const buyerId = req.user._id;

    if (!trackId || !isValidObjectId(trackId)) {
      return res.status(400).json({ message: 'Invalid track ID' });
    }

    const provider = itecPay.resolveProvider(method);
    if (!provider) {
      return res.status(400).json({ message: 'Unsupported payment method' });
    }
    if (provider !== 'card' && !phoneNumber) {
      return res.status(400).json({ message: 'Phone number is required for mobile money' });
    }

    const track = await Track.findById(trackId);
    if (!track) return res.status(404).json({ message: 'Track not found' });
    if (track.paymentType !== 'paid' || !(track.price > 0)) {
      return res.status(400).json({ message: 'This track is not for sale' });
    }

    // Already bought: hand back the download instead of charging twice
    const existing = await Payment.findOne({ trackId, buyerId, status: 'completed' });
    if (existing) {
      return res.status(200).json({ alreadyPurchased: true, ...(await serializePayment(existing)) });
    }

    const seller = await User.findById(track.creatorId);
    if (!seller) return res.status(404).json({ message: 'Seller not found' });

    // Amount is always taken from the server, never from the client
    const amount = track.price;
    const reference = itecPay.generateReference();

    const payment = await Payment.create({
      trackId,
      buyerId,
      sellerId: track.creatorId,
      amount,
      buyerPhoneNumber: phoneNumber,
      sellerPhoneNumber: seller.whatsappContact,
      momoReferenceId: reference,
      status: 'pending',
      paymentMethod: 'itecpay',
      provider
    });

    let result;
    try {
      result = await itecPay.initializeTransaction({
        provider,
        amount,
        phone: phoneNumber,
        email: email || req.user.email,
        description: `MuzikaX: ${track.title}`,
        callbackUrl: `${FRONTEND_URL}/payment-success?ref=${reference}`,
        reference
      });
    } catch (gatewayError) {
      payment.status = 'failed';
      payment.failureReason = gatewayError.message;
      await payment.save();
      console.error('ITEC Pay initialize error:', gatewayError.message, gatewayError.details || gatewayError.response?.data);
      const clientError = ['INVALID_PHONE', 'ITECPAY_REJECTED'].includes(gatewayError.code);
      return res.status(clientError ? 400 : 502).json({
        message: clientError ? gatewayError.message : 'Payment service is unavailable. Please try again shortly.'
      });
    }

    if (result.transaction_id) {
      payment.momoTransactionId = result.transaction_id;
      await payment.save();
    }

    res.status(200).json({
      message: provider === 'card'
        ? 'Redirecting to secure card payment'
        : 'Check your phone and approve the payment prompt',
      orderId: reference,
      provider,
      redirectUrl: result.authorization_url,
      status: 'pending'
    });
  } catch (error) {
    console.error('Request to pay error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
};

// GET /api/payments/status/:orderId  (polling: returns pending, not an error, while waiting)
const checkPaymentStatus = async (req, res) => {
  try {
    const { orderId } = req.params;
    const payment = await Payment.findOne({ momoReferenceId: orderId, buyerId: req.user._id });
    if (!payment) return res.status(404).json({ message: 'Payment record not found' });

    await settlePayment(payment);
    res.status(200).json(await serializePayment(payment));
  } catch (error) {
    console.error('Check payment status error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
};

// POST /api/payments/itecpay/callback?secret=...  (webhook, public)
const handleCallback = async (req, res) => {
  try {
    if (!itecPay.isValidCallbackSecret(req.query.secret)) {
      return res.status(401).json({ message: 'Invalid callback secret' });
    }

    const body = { ...(req.query || {}), ...(req.body || {}) };
    delete body.secret;
    const candidates = [
      body.req_ref, body.reference, body.order_id, body.orderId,
      body.transaction_id, body.PCODE, body.pcode, body.transID, body.trans_id
    ].filter(Boolean).map(String);

    if (!candidates.length) {
      return res.status(400).json({ message: 'No payment reference in callback' });
    }

    const payment = await Payment.findOne({
      $or: [
        { momoReferenceId: { $in: candidates } },
        { momoTransactionId: { $in: candidates } }
      ]
    });
    if (!payment) {
      console.warn('ITEC Pay callback for unknown reference:', candidates);
      return res.status(404).json({ message: 'Payment not found' });
    }

    // Record the gateway transaction id, then confirm with the gateway itself
    if (!payment.momoTransactionId && (body.transaction_id || body.transID || body.PCODE)) {
      payment.momoTransactionId = String(body.transaction_id || body.transID || body.PCODE);
    }
    await settlePayment(payment);

    res.status(200).json({ received: true, status: payment.status });
  } catch (error) {
    console.error('ITEC Pay callback error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
};

// GET /api/payments/history
const getUserPayments = async (req, res) => {
  try {
    const userId = req.user._id;
    const { status, trackId, limit = 10, page = 1 } = req.query;

    const query = { buyerId: userId };
    if (status) query.status = status;
    if (trackId && isValidObjectId(trackId)) query.trackId = trackId;

    const payments = await Payment.find(query)
      .populate('trackId', 'title coverURL')
      .populate('sellerId', 'name')
      .sort({ createdAt: -1 })
      .limit(Number(limit))
      .skip((Number(page) - 1) * Number(limit));

    const total = await Payment.countDocuments(query);

    res.status(200).json({
      payments,
      pagination: {
        currentPage: Number(page),
        totalPages: Math.ceil(total / Number(limit)),
        totalItems: total,
        itemsPerPage: Number(limit)
      }
    });
  } catch (error) {
    console.error('Get user payments error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
};

// GET /api/payments/earnings
const getSellerEarnings = async (req, res) => {
  try {
    const sellerId = req.user._id;
    const [balance, recent] = await Promise.all([
      getArtistBalance(sellerId),
      Payment.find({ sellerId, status: 'completed' }).sort({ completedDate: -1 }).limit(10)
    ]);

    res.status(200).json({
      // Net of the gateway commission: what the seller actually receives
      totalEarnings: balance.totalEarnings,
      grossSales: balance.grossSales,
      availableBalance: balance.availableBalance,
      totalSales: balance.completedTransactions,
      recentPayments: recent.map((p) => ({ ...p.toObject(), netValue: netValueOf(p) }))
    });
  } catch (error) {
    console.error('Get seller earnings error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
};

module.exports = {
  requestToPay,
  checkPaymentStatus,
  handleCallback,
  getUserPayments,
  getSellerEarnings
};
