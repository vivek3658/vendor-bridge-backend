const PurchaseOrder = require('../models/PurchaseOrder');
const { logActivity } = require('../utils/activityLogger');
const { sendInvoiceEmail } = require('../services/emailService');

/**
 * @desc    Mark a Purchase Order as Paid
 * @route   PUT /api/pos/:id/pay
 * @access  Private (Procurement Officer, Admin, Manager)
 */
exports.markAsPaid = async (req, res, next) => {
  try {
    const po = await PurchaseOrder.findById(req.params.id);
    if (!po) {
      return res.status(404).json({
        success: false,
        message: 'Purchase Order not found.'
      });
    }

    po.status = 'Paid';
    await po.save();

    // Log payment audit event and send invoice notification to winning vendor
    await logActivity({
      userId: req.user._id,
      action: 'PO_PAID',
      message: `Purchase Order ${po.poNumber} was marked as paid by ${req.user.firstName} ${req.user.lastName}.`,
      rfqId: po.rfqId,
      quotationId: po.quotationId,
      poId: po._id
    });

    await logActivity({
      userId: req.user._id,
      action: 'PO_PAID',
      message: `Payment received for Purchase Order ${po.poNumber}. Status is now Paid.`,
      rfqId: po.rfqId,
      quotationId: po.quotationId,
      poId: po._id,
      targetUserId: po.vendorId,
      isNotification: true
    });

    return res.status(200).json({
      success: true,
      message: 'Purchase Order marked as paid successfully.',
      data: po
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get a single Purchase Order by ID
 * @route   GET /api/pos/:id
 * @access  Private (Admin, Procurement Officer, Manager, Vendor)
 */
exports.getPO = async (req, res, next) => {
  try {
    const po = await PurchaseOrder.findById(req.params.id)
      .populate('rfqId', 'rfqNumber title description')
      .populate('quotationId', 'quotationNumber totalAmount taxRate items')
      .populate('vendorId', 'firstName lastName email username phone gstNumber category');

    if (!po) {
      return res.status(404).json({
        success: false,
        message: 'Purchase Order not found.'
      });
    }

    // Role-based verification: Vendors can only view their own POs
    if (req.user.role === 'Vendor' && po.vendorId._id.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: Access restricted. You can only view your own Purchase Orders.'
      });
    }

    return res.status(200).json({
      success: true,
      data: po
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get all Purchase Orders (with role-based scoping)
 * @route   GET /api/pos
 * @access  Private (Admin, Procurement Officer, Manager, Vendor)
 */
exports.listPOs = async (req, res, next) => {
  try {
    let query = {};
    
    // Role-based visibility
    if (req.user.role === 'Vendor') {
      query.vendorId = req.user._id;
    }

    const pos = await PurchaseOrder.find(query)
      .populate('rfqId', 'rfqNumber title')
      .populate('vendorId', 'firstName lastName email gstNumber')
      .sort({ createdAt: -1 })
      .lean();

    return res.status(200).json({
      success: true,
      count: pos.length,
      data: pos
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Email PO & Invoice details to Vendor
 * @route   POST /api/pos/:id/email
 * @access  Private (Admin, Procurement Officer, Manager, Vendor)
 */
exports.emailPO = async (req, res, next) => {
  try {
    const po = await PurchaseOrder.findById(req.params.id)
      .populate('vendorId', 'firstName lastName email username');
      
    if (!po) {
      return res.status(404).json({
        success: false,
        message: 'Purchase Order not found.'
      });
    }

    if (!po.vendorId || !po.vendorId.email) {
      return res.status(400).json({
        success: false,
        message: 'Vendor email is missing or invalid.'
      });
    }

    // Call the email service
    await sendInvoiceEmail(po.vendorId, po);

    // Log email audit event
    await logActivity({
      userId: req.user._id,
      action: 'PO_EMAIL',
      message: `Invoice for Purchase Order ${po.poNumber} was emailed to vendor ${po.vendorId.firstName} ${po.vendorId.lastName} (${po.vendorId.email}).`,
      rfqId: po.rfqId,
      poId: po._id
    });

    return res.status(200).json({
      success: true,
      message: `Invoice email successfully sent to ${po.vendorId.email}.`
    });
  } catch (error) {
    next(error);
  }
};
