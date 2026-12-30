const Withdrawal = require('../models/Withdrawal');
const Payment = require('../models/Payment');
const User = require('../models/User');
const { isValidObjectId } = require('mongoose');
const { normalizePhone } = require('../services/itecPayService');
const { getArtistBalance, artistShareOf, netValueExpr, platformFeePercent } = require('../utils/earnings');

/** Sum of withdrawal amounts per status, computed in the database: { pending: 1200, paid: 500, ... } */
const withdrawalTotalsByStatus = async (match = {}) => {
  const rows = await Withdrawal.aggregate([
    { $match: match },
    { $group: { _id: '$status', total: { $sum: '$amount' }, count: { $sum: 1 } } }
  ]);
  const totals = {};
  const counts = {};
  for (const r of rows) {
    totals[r._id] = r.total;
    counts[r._id] = r.count;
  }
  return { totals, counts };
};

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
      recentTransactions: completedPayments.map((p) => ({ ...p.toObject(), netValue: artistShareOf(p) })),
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
    if (typeof status === 'string' && status) {
      query.status = status;
    }

    const withdrawals = await Withdrawal.find(query)
      .populate('artistId', 'name email whatsappContact')
      .populate('approvedBy', 'name email')
      .sort({ requestDate: -1 })
      .limit(Number(limit))
      .skip((Number(page) - 1) * Number(limit));

    const [total, { totals }] = await Promise.all([
      Withdrawal.countDocuments(query),
      withdrawalTotalsByStatus(query)
    ]);
    const summary = {
      totalRequested: totals.pending || 0,
      totalApproved: totals.approved || 0,
      totalPaid: totals.paid || 0,
      totalRejected: totals.rejected || 0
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
    const transactionReference = typeof req.body.transactionReference === 'string'
      ? req.body.transactionReference.trim()
      : '';

    if (!isValidObjectId(withdrawalId)) {
      return res.status(400).json({ message: 'Invalid withdrawal ID' });
    }
    // Every payout must be traceable to the mobile-money transaction that sent it
    if (transactionReference.length < 4) {
      return res.status(400).json({ message: 'Transaction reference of the payout is required' });
    }

    // Atomic: two admins clicking at once cannot both mark it paid
    const withdrawal = await Withdrawal.findOneAndUpdate(
      { _id: withdrawalId, status: 'approved' },
      { $set: { status: 'paid', paymentDate: new Date(), transactionReference, paidBy: req.user._id } },
      { new: true }
    );
    if (!withdrawal) {
      const existing = await Withdrawal.findById(withdrawalId).select('status');
      if (!existing) return res.status(404).json({ message: 'Withdrawal not found' });
      return res.status(400).json({
        message: `Can only mark approved withdrawals as paid. Current status: ${existing.status}`
      });
    }
    console.log(`Withdrawal ${withdrawal._id} marked paid by admin ${req.user._id} (ref ${transactionReference})`);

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
    // Totals are computed in the database: no loading every payment into memory
    const platformCut = 1 - platformFeePercent() / 100;
    const [bySeller, withdrawalStats] = await Promise.all([
      Payment.aggregate([
        { $match: { status: 'completed' } },
        { $project: { sellerId: 1, amount: 1, net: netValueExpr() } },
        { $project: { sellerId: 1, amount: 1, net: 1, share: { $floor: { $multiply: ['$net', platformCut] } } } },
        {
          $group: {
            _id: '$sellerId',
            grossSales: { $sum: { $ifNull: ['$amount', 0] } },
            netReceived: { $sum: '$net' },
            totalEarnings: { $sum: '$share' },
            totalSales: { $sum: 1 }
          }
        },
        { $sort: { totalEarnings: -1 } },
        { $lookup: { from: 'users', localField: '_id', foreignField: '_id', as: 'artist' } },
        {
          $project: {
            totalEarnings: 1, totalSales: 1, grossSales: 1, netReceived: 1,
            artist: {
              $let: {
                vars: { a: { $arrayElemAt: ['$artist', 0] } },
                in: { _id: '$$a._id', name: '$$a.name', email: '$$a.email', whatsappContact: '$$a.whatsappContact' }
              }
            }
          }
        }
      ]),
      withdrawalTotalsByStatus()
    ]);

    const sum = (key) => bySeller.reduce((s, row) => s + row[key], 0);
    // What artists are owed in total (after the gateway fee and MuzikaX's cut)
    const totalPlatformEarnings = sum('totalEarnings');
    const grossSales = sum('grossSales');
    const netReceived = sum('netReceived');
    const { totals, counts } = withdrawalStats;
    const totalWithdrawnByPlatform = totals.paid || 0;
    const totalApprovedWithdrawals = totals.approved || 0;
    const totalPendingWithdrawals = totals.pending || 0;

    // Still owed to artists and not yet requested (pending requests are reserved too)
    const remainingBalance = totalPlatformEarnings - totalWithdrawnByPlatform - totalApprovedWithdrawals - totalPendingWithdrawals;

    const allArtistEarnings = bySeller.map((row) => ({
      artist: row.artist && row.artist._id ? row.artist : null,
      totalEarnings: row.totalEarnings,
      totalSales: row.totalSales
    }));

    res.status(200).json({
      summary: {
        totalPlatformEarnings,
        grossSales,
        // Received from ITEC Pay after its commission, and MuzikaX's own share of it
        netReceived,
        platformRevenue: netReceived - totalPlatformEarnings,
        platformFeePercent: platformFeePercent(),
        totalWithdrawn: totalWithdrawnByPlatform,
        totalApprovedPending: totalApprovedWithdrawals,
        totalPendingRequests: totalPendingWithdrawals,
        remainingBalance,
        totalArtists: bySeller.length,
        totalTransactions: sum('totalSales')
      },
      topArtists: allArtistEarnings.slice(0, 10),
      allArtistEarnings,
      withdrawalStats: {
        totalRequests: Object.values(counts).reduce((a, b) => a + b, 0),
        pending: counts.pending || 0,
        approved: counts.approved || 0,
        paid: counts.paid || 0,
        rejected: counts.rejected || 0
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
