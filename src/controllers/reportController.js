const PurchaseOrder = require('../models/PurchaseOrder');
const User = require('../models/User');

/**
 * @desc    Get dashboard reports and procurement analytics summary
 * @route   GET /api/reports/summary
 * @access  Private (Admin, Procurement Officer, Manager)
 */
exports.getReportsSummary = async (req, res, next) => {
  try {
    const today = new Date();
    const month = parseInt(req.query.month, 10) || (today.getMonth() + 1);
    const year = parseInt(req.query.year, 10) || today.getFullYear();

    // 1. Establish selected month boundaries
    const startDate = new Date(year, month - 1, 1);
    const endDate = new Date(year, month, 1);

    // 2. Fetch Card Metric: Active Vendors count
    const activeVendors = await User.countDocuments({
      role: 'Vendor',
      status: 'Active'
    });

    // 3. Fetch Card Metric: Overdue Invoices count
    // Status is 'Pending Payment' and due date has passed
    const overdueInvoices = await PurchaseOrder.countDocuments({
      status: 'Pending Payment',
      dueDate: { $lt: new Date() }
    });

    // 4. Fetch Card Metrics: Spend & Fulfillment for the selected month-year
    const poMetrics = await PurchaseOrder.aggregate([
      {
        $match: {
          createdAt: { $gte: startDate, $lt: endDate }
        }
      },
      {
        $group: {
          _id: null,
          totalSpend: { $sum: '$grandTotal' },
          totalCount: { $sum: 1 },
          paidCount: {
            $sum: {
              $cond: [{ $eq: ['$status', 'Paid'] }, 1, 0]
            }
          }
        }
      }
    ]);

    const monthMetrics = poMetrics[0] || { totalSpend: 0, totalCount: 0, paidCount: 0 };
    const totalSpend = monthMetrics.totalSpend;
    const fulfillmentRate = monthMetrics.totalCount > 0
      ? Math.round((monthMetrics.paidCount / monthMetrics.totalCount) * 100)
      : 0;

    // 5. Spend by Category
    const categorySpend = await PurchaseOrder.aggregate([
      {
        $match: {
          createdAt: { $gte: startDate, $lt: endDate }
        }
      },
      {
        $lookup: {
          from: 'rfqs', // joins matching RFQ records
          localField: 'rfqId',
          foreignField: '_id',
          as: 'rfqDetails'
        }
      },
      {
        $unwind: '$rfqDetails'
      },
      {
        $group: {
          _id: '$rfqDetails.category',
          totalSpend: { $sum: '$grandTotal' }
        }
      },
      {
        $project: {
          category: { $ifNull: ['$_id', 'Uncategorized'] },
          totalSpend: 1,
          _id: 0
        }
      },
      {
        $sort: { totalSpend: -1 }
      }
    ]);

    // 6. Top Vendors by Spend
    const topVendors = await PurchaseOrder.aggregate([
      {
        $match: {
          createdAt: { $gte: startDate, $lt: endDate }
        }
      },
      {
        $group: {
          _id: '$vendorId',
          spend: { $sum: '$grandTotal' },
          poCount: { $sum: 1 }
        }
      },
      {
        $lookup: {
          from: 'users',
          localField: '_id',
          foreignField: '_id',
          as: 'vendorDetails'
        }
      },
      {
        $unwind: '$vendorDetails'
      },
      {
        $project: {
          vendorId: '$_id',
          vendorName: {
            $ifNull: [
              '$vendorDetails.companyName',
              { $concat: ['$vendorDetails.firstName', ' ', '$vendorDetails.lastName'] }
            ]
          },
          spend: 1,
          poCount: 1,
          _id: 0
        }
      },
      {
        $sort: { spend: -1 }
      },
      {
        $limit: 5
      }
    ]);

    // 7. Monthly Trend: Last 6 Months (inclusive of selected month)
    const sixMonthsAgo = new Date(year, month - 6, 1);
    const trendData = await PurchaseOrder.aggregate([
      {
        $match: {
          createdAt: { $gte: sixMonthsAgo, $lt: endDate }
        }
      },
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
    ]);

    // Format chronology output
    const monthNames = ['Dec', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov'];
    const trendMap = new Map();
    trendData.forEach(t => {
      trendMap.set(`${t.year}-${t.month}`, t.spend);
    });

    const monthlyTrend = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(year, month - 1 - i, 1);
      const key = `${d.getFullYear()}-${d.getMonth() + 1}`;
      
      // Shift indices to fetch correct month names mapping
      const monthLabel = monthNames[d.getMonth() === 11 ? 0 : d.getMonth() + 1];
      monthlyTrend.push({
        label: monthLabel,
        spend: trendMap.get(key) || 0
      });
    }

    return res.status(200).json({
      success: true,
      data: {
        cards: {
          totalSpend,
          activeVendors,
          poFulfillment: `${fulfillmentRate}%`,
          overdueInvoices
        },
        spendByCategory: categorySpend,
        topVendors,
        monthlyTrend
      }
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Export overall procurement statistics as CSV
 * @route   GET /api/reports/export
 * @access  Private (Admin, Procurement Officer, Manager)
 */
exports.exportReport = async (req, res, next) => {
  try {
    const pos = await PurchaseOrder.find({})
      .populate('rfqId', 'rfqNumber title category')
      .populate('vendorId', 'firstName lastName companyName email gstNumber')
      .sort({ createdAt: -1 })
      .lean();

    let csvContent = 'PO Number,RFQ Number,Category,Vendor,GST Number,PO Date,Grand Total,Status\n';

    pos.forEach(po => {
      const poNum = po.poNumber;
      const rfqNum = po.rfqId ? po.rfqId.rfqNumber : 'N/A';
      const category = po.rfqId ? po.rfqId.category || 'N/A' : 'N/A';
      
      const billing = po.vendorBilling || {};
      const vendorName = billing.companyName || (po.vendorId ? po.vendorId.companyName || `${po.vendorId.firstName} ${po.vendorId.lastName}` : 'N/A');
      const gstNum = billing.gstNumber || (po.vendorId ? po.vendorId.gstNumber : 'N/A');
      
      const poDate = new Date(po.poDate).toLocaleDateString();
      const total = po.grandTotal;
      const status = po.status;

      csvContent += `"${poNum}","${rfqNum}","${category}","${vendorName}","${gstNum}","${poDate}",${total},"${status}"\n`;
    });

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename=procurement_report.csv');
    return res.status(200).send(csvContent);
  } catch (error) {
    next(error);
  }
};
