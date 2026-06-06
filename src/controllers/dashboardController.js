const RFQ = require('../models/RFQ');
const Quotation = require('../models/Quotation');
const PurchaseOrder = require('../models/PurchaseOrder');

/**
 * Helper function to format amount in Indian Lakhs (L)
 * @param {Number} value 
 * @returns {String}
 */
function formatAmount(value) {
  if (value >= 100000) {
    return `${(value / 100000).toFixed(2)}L`;
  }
  return value.toLocaleString('en-IN');
}

/**
 * @desc    Get main dashboard overview metrics
 * @route   GET /api/dashboard/overview
 * @access  Private (Admin, Procurement Officer, Manager, Vendor)
 */
exports.getDashboardOverview = async (req, res, next) => {
  try {
    const today = new Date();
    const currentYear = today.getFullYear();
    const currentMonth = today.getMonth() + 1; // 1-indexed

    // 1. Active RFQs count
    // Define active RFQ as status Published and deadline in the future
    let rfqFilter = {
      status: 'Published',
      deadline: { $gt: today }
    };
    if (req.user.role === 'Vendor') {
      rfqFilter.assignedVendors = req.user._id;
    }

    // 2. Pending Approvals count
    // Quotations with status 'Submitted' or 'Shortlisted'
    let quotationFilter = {
      status: { $in: ['Submitted', 'Shortlisted'] }
    };
    if (req.user.role === 'Vendor') {
      quotationFilter.vendorId = req.user._id;
    }

    // 3. POs Spend this month
    const startOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
    const endOfMonth = new Date(today.getFullYear(), today.getMonth() + 1, 1);
    let poFilter = {
      createdAt: { $gte: startOfMonth, $lt: endOfMonth }
    };
    if (req.user.role === 'Vendor') {
      poFilter.vendorId = req.user._id;
    }

    // 4. Overdue Invoices count
    // POs with status 'Pending Payment' and due date in the past
    let overdueFilter = {
      status: 'Pending Payment',
      dueDate: { $lt: today }
    };
    if (req.user.role === 'Vendor') {
      overdueFilter.vendorId = req.user._id;
    }

    // 5. Recent Purchase Orders table
    let recentPoFilter = {};
    if (req.user.role === 'Vendor') {
      recentPoFilter.vendorId = req.user._id;
    }

    // 6. Spending Trends (Last 6 Months)
    const sixMonthsAgo = new Date(currentYear, currentMonth - 6, 1);
    const endOfCurrentMonth = new Date(currentYear, currentMonth, 1);
    let trendFilter = {
      createdAt: { $gte: sixMonthsAgo, $lt: endOfCurrentMonth }
    };
    if (req.user.role === 'Vendor') {
      trendFilter.vendorId = req.user._id;
    }

    const [
      activeRfqs,
      pendingApprovals,
      posThisMonthAggregate,
      overdueInvoices,
      recentPOs,
      trendData
    ] = await Promise.all([
      RFQ.countDocuments(rfqFilter),
      Quotation.countDocuments(quotationFilter),
      PurchaseOrder.aggregate([
        { $match: poFilter },
        {
          $group: {
            _id: null,
            totalSpend: { $sum: '$grandTotal' }
          }
        }
      ]),
      PurchaseOrder.countDocuments(overdueFilter),
      PurchaseOrder.find(recentPoFilter)
        .sort({ createdAt: -1 })
        .limit(5)
        .populate('vendorId', 'companyName firstName lastName')
        .lean(),
      PurchaseOrder.aggregate([
        { $match: trendFilter },
        {
          $group: {
            _id: {
              year: { $year: '$createdAt' },
              month: { $month: '$createdAt' }
            },
            spend: { $sum: '$grandTotal' }
          }
        },
        {
          $project: {
            year: '$_id.year',
            month: '$_id.month',
            spend: 1,
            _id: 0
          }
        }
      ])
    ]);

    const poSpendRaw = posThisMonthAggregate[0] ? posThisMonthAggregate[0].totalSpend : 0;
    const poSpendFormatted = formatAmount(poSpendRaw);

    const formattedRecentPOs = recentPOs.map(po => {
      let vendorName = 'N/A';
      if (po.vendorBilling && po.vendorBilling.companyName) {
        vendorName = po.vendorBilling.companyName;
      } else if (po.vendorId) {
        vendorName = po.vendorId.companyName || `${po.vendorId.firstName} ${po.vendorId.lastName}`;
      }
      return {
        poNumber: po.poNumber,
        vendor: vendorName,
        amount: po.grandTotal,
        status: po.status
      };
    });

    const monthNames = ['Dec', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov'];
    const trendMap = new Map();
    trendData.forEach(t => {
      trendMap.set(`${t.year}-${t.month}`, t.spend);
    });

    const spendingTrends = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(currentYear, currentMonth - 1 - i, 1);
      const key = `${d.getFullYear()}-${d.getMonth() + 1}`;
      const monthLabel = monthNames[d.getMonth() === 11 ? 0 : d.getMonth() + 1];
      spendingTrends.push({
        label: monthLabel,
        spend: trendMap.get(key) || 0
      });
    }

    // Return response payload
    return res.status(200).json({
      success: true,
      data: {
        welcomeMessage: `Welcome back, ${req.user.firstName || req.user.username} (${req.user.role}) - Today's Overview`,
        cards: {
          activeRfqs,
          pendingApprovals,
          posThisMonth: {
            raw: poSpendRaw,
            formatted: poSpendFormatted
          },
          overdueInvoices
        },
        recentPurchaseOrders: formattedRecentPOs,
        spendingTrends
      }
    });
  } catch (error) {
    next(error);
  }
};
