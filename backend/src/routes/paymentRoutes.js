const express = require('express');
const {
  requestToPay,
  checkPaymentStatus,
  handleCallback,
  getUserPayments,
  getSellerEarnings,
  refundPayment
} = require('../controllers/paymentController');
const { protect, creator, admin } = require('../utils/jwt');

const router = express.Router();

// POST /api/payments/itecpay/callback?secret=... - ITEC Pay webhook.
// Public (before `protect`): ITEC Pay calls it server-to-server. Accepts JSON or form bodies.
router.post('/itecpay/callback', express.urlencoded({ extended: true }), handleCallback);
router.get('/itecpay/callback', handleCallback);

// Protected routes for buyers
router.use(protect);

// POST /api/payments/request - Start an ITEC Pay payment (mtn | airtel | spenn | card)
router.post('/request', requestToPay);

// GET /api/payments/status/:orderId - Poll payment status (confirms with ITEC Pay)
router.get('/status/:orderId', checkPaymentStatus);

// GET /api/payments/history - Get user's payment history
router.get('/history', getUserPayments);

// POST /api/payments/:paymentId/refund - Record a refund (admin, after returning the money via ITEC Pay)
router.post('/:paymentId/refund', admin, refundPayment);

// Protected routes for sellers (creators)
router.use('/earnings', creator);

// GET /api/payments/earnings - Get seller's earnings
router.get('/earnings', getSellerEarnings);

module.exports = router;
