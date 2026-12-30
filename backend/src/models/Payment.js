const mongoose = require('mongoose');

const paymentSchema = new mongoose.Schema({
  trackId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Track',
    required: true
  },
  buyerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  sellerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  amount: {
    type: Number,
    required: true
  },
  // Amount reported by the gateway after its commission (may be below `amount`)
  netAmount: {
    type: Number
  },
  currency: {
    type: String,
    default: 'RWF'
  },
  status: {
    type: String,
    enum: ['pending', 'completed', 'failed', 'refunded'],
    default: 'pending'
  },
  momoTransactionId: {
    type: String
    // Note: no index options here (index/unique/sparse each create an index) -
    // the index is declared once below to avoid a duplicate index warning
  },
  momoReferenceId: {
    type: String
  },
  paymentMethod: {
    type: String,
    enum: ['momo', 'whatsapp', 'pesapal', 'itecpay'],
    default: 'momo'
  },
  // ITEC Pay channel used: mtn | airtel | spenn | card
  provider: {
    type: String
  },
  buyerPhoneNumber: {
    type: String
  },
  sellerPhoneNumber: {
    type: String
  },
  transactionDate: {
    type: Date,
    default: Date.now
  },
  completedDate: {
    type: Date
  },
  failureReason: {
    type: String
  },
  // Card payments: the hosted payment page, so a repeated request can reuse it
  redirectUrl: {
    type: String
  },
  // Refunds are recorded by an admin after returning the money through ITEC Pay
  refundedAt: {
    type: Date
  },
  refundedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  refundReason: {
    type: String
  }
}, {
  timestamps: true
});

// Index for faster queries
paymentSchema.index({ trackId: 1, buyerId: 1, status: 1 });
paymentSchema.index({ sellerId: 1, status: 1 });
paymentSchema.index({ momoTransactionId: 1 }, { sparse: true });
paymentSchema.index({ status: 1 });
paymentSchema.index({ momoReferenceId: 1 }, { sparse: true });

module.exports = mongoose.model('Payment', paymentSchema);