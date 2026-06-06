const RFQ = require('../models/RFQ');
const User = require('../models/User');
const { sendRfqInvitation } = require('../services/emailService');
const { logActivity } = require('../utils/activityLogger');

/**
 * @desc    Create a new RFQ (Draft or Published)
 * @route   POST /api/rfqs
 * @access  Private (Procurement Officer, Admin)
 */
exports.createRfq = async (req, res, next) => {
  try {
    const { title, category, deadline, description, items, assignedVendors, status } = req.body;

    // 1. Validation for required text parameters
    if (!title || !deadline) {
      return res.status(400).json({
        success: false,
        message: 'Please provide RFQ title and a valid future deadline.'
      });
    }

    // Direct future deadline validation check
    if (new Date(deadline) <= new Date()) {
      return res.status(400).json({
        success: false,
        message: 'Deadline must be set in the future.'
      });
    }

    // 2. Parse Items array (often sent as JSON-string in multipart/form-data)
    let parsedItems = [];
    if (items) {
      try {
        parsedItems = typeof items === 'string' ? JSON.parse(items) : items;
      } catch (err) {
        return res.status(400).json({
          success: false,
          message: 'Items must be a valid JSON array of objects with (item, quantity, unit).'
        });
      }
    }

    // Validate structure of item rows
    if (!Array.isArray(parsedItems) || parsedItems.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'At least one item with item name, quantity, and unit is required.'
      });
    }

    for (const row of parsedItems) {
      if (!row.item || !row.quantity || !row.unit) {
        return res.status(400).json({
          success: false,
          message: 'Each item row must contain fields: item, quantity, and unit.'
        });
      }
    }

    // 3. Parse and resolve assigned vendor usernames
    let vendorUsernames = [];
    if (assignedVendors) {
      try {
        vendorUsernames = typeof assignedVendors === 'string' ? JSON.parse(assignedVendors) : assignedVendors;
      } catch (err) {
        // Fallback for comma separated strings
        vendorUsernames = String(assignedVendors).split(',').map(s => s.trim()).filter(Boolean);
      }
    }

    // Query database for Vendor user details matching the usernames
    const vendors = await User.find({
      username: { $in: vendorUsernames.map(u => u.toLowerCase()) },
      role: 'Vendor'
    }).select('_id email firstName lastName').lean();

    const vendorIds = vendors.map(v => v._id);

    // 4. Capture uploaded file paths
    let filePaths = [];
    if (req.files) {
      // Map files to local relative URLs
      filePaths = req.files.map(file => `uploads/rfqs/${file.filename}`);
    }

    // 5. Create RFQ Document
    const rfq = await RFQ.create({
      title,
      category,
      deadline: new Date(deadline),
      description,
      items: parsedItems,
      assignedVendors: vendorIds,
      attachments: filePaths,
      status: status || 'Draft',
      createdBy: req.user._id
    });

    // Log RFQ creation audit event
    const action = rfq.status === 'Published' ? 'RFQ_PUBLISHED' : 'RFQ_CREATED';
    const auditMessage = rfq.status === 'Published'
      ? `RFQ ${rfq.rfqNumber} ("${rfq.title}") was published by ${req.user.firstName} ${req.user.lastName}.`
      : `RFQ ${rfq.rfqNumber} ("${rfq.title}") was created as a draft by ${req.user.firstName} ${req.user.lastName}.`;

    await logActivity({
      userId: req.user._id,
      action,
      message: auditMessage,
      rfqId: rfq._id
    });

    // 6. If Published, dispatch notifications and email invitations
    if (rfq.status === 'Published' && vendors.length > 0) {
      // Create user notification entries in DB for each vendor
      for (const vendor of vendors) {
        await logActivity({
          userId: req.user._id,
          action: 'RFQ_INVITATION',
          message: `You have been invited to submit a quotation for RFQ ${rfq.rfqNumber} ("${rfq.title}").`,
          rfqId: rfq._id,
          targetUserId: vendor._id,
          isNotification: true
        });
      }

      // Concurrently dispatch emails without blocking response
      Promise.allSettled(
        vendors.map(vendor => sendRfqInvitation(vendor, rfq))
      ).then(results => {
        if (process.env.NODE_ENV !== 'production') {
          console.log(`RFQ dispatch completed. Success count: ${results.filter(r => r.status === 'fulfilled').length}`);
        }
      });
    }

    return res.status(201).json({
      success: true,
      message: rfq.status === 'Published' 
        ? 'RFQ created and published; vendor invitations sent.' 
        : 'RFQ created and saved as Draft.',
      data: rfq
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get all RFQs with role-based restriction
 * @route   GET /api/rfqs
 * @access  Private (Admin, Procurement Officer, Manager, Vendor)
 */
exports.getRfqs = async (req, res, next) => {
  try {
    let query = {};

    // Role-based visibility check
    if (req.user.role === 'Vendor') {
      // Vendors can ONLY see published RFQs they have been assigned to
      query = {
        status: 'Published',
        assignedVendors: req.user._id
      };
    }

    // Fetch and populate references, sorting by newest first
    // Scalability practice: Exclude password hashes from populated User objects
    const rfqs = await RFQ.find(query)
      .populate('createdBy', 'firstName lastName email username')
      .populate('assignedVendors', 'firstName lastName email username companyName gstNumber category')
      .sort({ createdAt: -1 })
      .lean();

    return res.status(200).json({
      success: true,
      count: rfqs.length,
      data: rfqs
    });
  } catch (error) {
    next(error);
  }
};
