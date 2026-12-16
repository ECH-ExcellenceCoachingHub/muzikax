const Withdrawal = require('../models/Withdrawal');
const Payment = require('../models/Payment');
const User = require('../models/User');
const { isValidObjectId } = require('mongoose');
const { normalizePhone } = require('../services/itecPayService');
const { getArtistBalance, netValueOf } = require('../utils/earnings');

// Artist: Request a withdrawal
const requestWithdrawal = async (req, res) => {
  try {
    const { mobileNumber } = req.body;
    const amount = Number(req.body.amount);
    const artistId = req.user._id;

    // Validate inputs (amount is whole RWF; strings like "abc" or objects are rejected)
    if (!Number.isInteger(amount) || amount <= 0) {
      return res.status(400).json({ message: 'Amount must be a whole number of RWF greater than 0' });
    }
    if (typeof mobileNumber !== 'string' || !mobileNumber.trim()) {
      return res.status(400).json({ message: 'Mobile number is required' });
    }
    let payoutNumber;
    try {
      payoutNumber = normalizePhone(mobileNumber);
    } catch (phoneError) {
      return res.status(400).json({ message: phoneError.message });
    }

    const before = await getArtistBalance(artistId);
    if (amount > before.availableBalance) {
      return res.status(400).json({
        message: 'Insufficient balance',
        ...before
      });
    }

    const withdrawal = await Withdrawal.create({
      artistId,
      amount,
      mobileNumber: payoutNumber,
      status: 'pending'
    });

    // Re-check against this request and every one filed before it: if two
    // requests raced past the check above, the later one is cancelled.
    const upToThis = await getArtistBalance(artistId, withdrawal._id);
    if (upToThis.availableBalance < 0) {
      withdrawal.status = 'cancelled';
      withdrawal.notes = 'Cancelled automatically: exceeded available balance';
      await withdrawal.save();
      const current = await getArtistBalance(artistId);
      return res.status(409).json({
        message: 'Insufficient balance: another withdrawal request was submitted at the same time',
        ...current
      });
    }

    res.status(201).json({
      message: 'Withdrawal request submitted successfully',
      withdrawal,
      availableBalance: (await getArtistBalance(artistId)).availableBalance
    });

  } catch (error) {
    console.error('Request withdrawal error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
};

// Artist: Get their earnings and withdrawal history
const getArtistEarnings = async (req, res) => {
  try {
    const artistId = req.user._id;

    const [balance, completedPayments, withdrawals] = await Promise.all([
      getArtistBalance(artistId),
      Payment.find({ sellerId: artistId, status: 'completed' })
        .populate('trackId', 'title coverURL')
        .populate('buyerId', 'name')
        .sort({ completedDate: -1 })
        .limit(10),
      Withdrawal.find({ artistId }).sort({ requestDate: -1 })
    ]);

    res.status(200).json({
      earnings: balance,
      // Each sale shows what the artist actually receives after the gateway fee
      recentTransactions: completedPayments.map((p) => ({ ...p.toObject(), netValue: netValueOf(p) })),
      withdrawalHistory: withdrawals,
      pendingWithdrawals: withdrawals.filter(w => w.status === 'pending')
    });

  } catch (error) {
    console.error('Get artist earnings error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
};

// Admin: Get all withdrawal requests with filters
const getAllWithdrawals = async (req, res) => {
  try {
    const { status, page = 1, limit = 20 } = req.query;

    const query = {};
    if (status) {
      query.status = status;
    }

    const withdrawals = await Withdrawal.find(query)
      .populate('artistId', 'name email whatsappContact')
      .populate('approvedBy', 'name email')
      .sort({ requestDate: -1 })
      .limit(Number(limit))
      .skip((Number(page) - 1) * Number(limit));

    const total = await Withdrawal.countDocuments(query);

    // Calculate summary
    const allWithdrawals = await Withdrawal.find(query);
    const summary = {
      totalRequested: allWithdrawals.filter(w => w.status === 'pending').reduce((sum, w) => sum + w.amount, 0),
      totalApproved: allWithdrawals.filter(w => w.status === 'approved').reduce((sum, w) => sum + w.amount, 0),
      totalPaid: allWithdrawals.filter(w => w.status === 'paid').reduce((sum, w) => sum + w.amount, 0),
      totalRejected: allWithdrawals.filter(w => w.status === 'rejected').reduce((sum, w) => sum + w.amount, 0)
    };

    res.status(200).json({
      withdrawals,
      summary,
      pagination: {
        currentPage: Number(page),
        totalPages: Math.ceil(total / Number(limit)),
        totalItems: total,
        itemsPerPage: Number(limit)
      }
    });

  } catch (error) {
    console.error('Get all withdrawals error:', error);
    res.status(500).json({
      message: 'Internal server error'
    });
  }
};

// Admin: Approve a withdrawal request
const approveWithdrawal = async (req, res) => {
  try {
    const { withdrawalId } = req.params;
    const { notes } = req.body;
    const adminId = req.user._id;

    if (!isValidObjectId(withdrawalId)) {
      return res.status(400).json({ message: 'Invalid withdrawal ID' });
    }

    const withdrawal = await Withdrawal.findById(withdrawalId);
    if (!withdrawal) {
      return res.status(404).json({ message: 'Withdrawal not found' });
    }

    if (withdrawal.status !== 'pending') {
      return res.status(400).json({
        message: `Cannot approve withdrawal with status: ${withdrawal.status}`
      });
    }

    // Update withdrawal
    withdrawal.status = 'approved';
    withdrawal.approvalDate = new Date();
    withdrawal.approvedBy = adminId;
    if (notes) {
      withdrawal.notes = notes;
    }

    await withdrawal.save();

    res.status(200).json({
      message: 'Withdrawal approved successfully',
      withdrawal
    });

  } catch (error) {
    console.error('Approve withdrawal error:', error);
    res.status(500).json({
      message: 'Internal server error'
    });
  }
};

// Admin: Reject a withdrawal request
const rejectWithdrawal = async (req, res) => {
  try {
    const { withdrawalId } = req.params;
    const { rejectReason } = req.body;
    const adminId = req.user._id;

    if (!isValidObjectId(withdrawalId)) {
      return res.status(400).json({ message: 'Invalid withdrawal ID' });
    }

    if (!rejectReason) {
      return res.status(400).json({ message: 'Rejection reason is required' });
    }

    const withdrawal = await Withdrawal.findById(withdrawalId);
    if (!withdrawal) {
      return res.status(404).json({ message: 'Withdrawal not found' });
    }

    if (withdrawal.status !== 'pending') {
      return res.status(400).json({
        message: `Cannot reject withdrawal with status: ${withdrawal.status}`
      });
    }

    // Update withdrawal
    withdrawal.status = 'rejected';
    withdrawal.approvalDate = new Date();
    withdrawal.approvedBy = adminId;
    withdrawal.rejectReason = rejectReason;

    await withdrawal.save();

    res.status(200).json({
      message: 'Withdrawal rejected successfully',
      withdrawal
    });

  } catch (error) {
    console.error('Reject withdrawal error:', error);
    res.status(500).json({
      message: 'Internal server error'
    });
  }
};

// Admin: Mark withdrawal as paid
const markWithdrawalAsPaid = async (req, res) => {
  try {
    const { withdrawalId } = req.params;
    const { transactionReference } = req.body;

    if (!isValidObjectId(withdrawalId)) {
      return res.status(400).json({ message: 'Invalid withdrawal ID' });
    }

    const withdrawal = await Withdrawal.findById(withdrawalId);
    if (!withdrawal) {
      return res.status(404).json({ message: 'Withdrawal not found' });
    }

    if (withdrawal.status !== 'approved') {
      return res.status(400).json({
        message: `Can only mark approved withdrawals as paid. Current status: ${withdrawal.status}`
      });
    }

    // Update withdrawal
    withdrawal.status = 'paid';
    withdrawal.paymentDate = new Date();
    if (transactionReference) {
      withdrawal.transactionReference = transactionReference;
    }

    await withdrawal.save();

    res.status(200).json({
      message: 'Withdrawal marked as paid successfully',
      withdrawal
    });

  } catch (error) {
    console.error('Mark withdrawal as paid error:', error);
    res.status(500).json({
      message: 'Internal server error'
    });
  }
};

// Admin: Get earnings dashboard (total from all artists)
const getEarningsDashboard = async (req, res) => {
  try {
    // Get all completed payments
    const allPayments = await Payment.find({ status: 'completed' }).select('sellerId amount netAmount provider').lean();
    // Net of the gateway commission: this is the money actually received
    const totalPlatformEarnings = allPayments.reduce((sum, p) => sum + netValueOf(p), 0);
    const grossSales = allPayments.reduce((sum, p) => sum + (p.amount || 0), 0);

    // Get total by artist
    const bySeller = new Map();
    for (const p of allPayments) {
      const key = String(p.sellerId);
      const entry = bySeller.get(key) || { _id: p.sellerId, totalEarnings: 0, totalSales: 0 };
      entry.totalEarnings += netValueOf(p);
      entry.totalSales += 1;
      bySeller.set(key, entry);
    }
    const artistEarnings = [...bySeller.values()].sort((a, b) => b.totalEarnings - a.totalEarnings);

    // Populate artist names
    const artistEarningsWithNames = await Promise.all(
      artistEarnings.map(async (earning) => {
        const artist = await User.findById(earning._id).select('name email whatsappContact');
        return {
          artist,
          totalEarnings: earning.totalEarnings,
          totalSales: earning.totalSales
        };
      })
    );

    // Get withdrawal statistics
    const allWithdrawals = await Withdrawal.find();
    const totalWithdrawnByPlatform = allWithdrawals
      .filter(w => w.status === 'paid')
      .reduce((sum, w) => sum + w.amount, 0);

    const totalApprovedWithdrawals = allWithdrawals
      .filter(w => w.status === 'approved')
      .reduce((sum, w) => sum + w.amount, 0);

    const totalPendingWithdrawals = allWithdrawals
      .filter(w => w.status === 'pending')
      .reduce((sum, w) => sum + w.amount, 0);

    // Still owed to artists and not yet requested (pending requests are reserved too)
    const remainingBalance = totalPlatformEarnings - totalWithdrawnByPlatform - totalApprovedWithdrawals - totalPendingWithdrawals;

    // Get top artists
    const topArtists = artistEarningsWithNames.slice(0, 10);

    res.status(200).json({
      summary: {
        totalPlatformEarnings,
        grossSales,
        totalWithdrawn: totalWithdrawnByPlatform,
        totalApprovedPending: totalApprovedWithdrawals,
        totalPendingRequests: totalPendingWithdrawals,
        remainingBalance,
        totalArtists: artistEarnings.length,
        totalTransactions: allPayments.length
      },
      topArtists,
      allArtistEarnings: artistEarningsWithNames,
      withdrawalStats: {
        totalRequests: allWithdrawals.length,
        pending: allWithdrawals.filter(w => w.status === 'pending').length,
        approved: allWithdrawals.filter(w => w.status === 'approved').length,
        paid: allWithdrawals.filter(w => w.status === 'paid').length,
        rejected: allWithdrawals.filter(w => w.status === 'rejected').length
      }
    });

  } catch (error) {
    console.error('Get earnings dashboard error:', error);
    res.status(500).json({
      message: 'Internal server error'
    });
  }
};

module.exports = {
  requestWithdrawal,
  getArtistEarnings,
  getAllWithdrawals,
  approveWithdrawal,
  rejectWithdrawal,
  markWithdrawalAsPaid,
  getEarningsDashboard
};
