const Quotation = require('../models/Quotation');
const RFQ = require('../models/RFQ');
const User = require('../models/User');
const PurchaseOrder = require('../models/PurchaseOrder');
const { sendQuotationApproval } = require('../services/emailService');
const { logActivity } = require('../utils/activityLogger');

/**
 * @desc    Submit a new quotation in response to an RFQ
 * @route   POST /api/quotations
 * @access  Private (Vendor only)
 */
exports.submitQuotation = async (req, res, next) => {
  try {
    const { rfqId, items, taxRate, shippingCost, notes } = req.body;

    // 1. Basic Validation
    if (!rfqId || !items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Please provide rfqId and a list of items with prices.'
      });
    }

    // 2. Fetch RFQ and verify eligibility
    const rfq = await RFQ.findById(rfqId);
    if (!rfq) {
      return res.status(404).json({
        success: false,
        message: 'RFQ not found.'
      });
    }

    // Verify RFQ is Published
    if (rfq.status !== 'Published') {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: You cannot submit a quotation for a draft RFQ.'
      });
    }

    // Verify deadline has not passed (Direct controller enforcement)
    if (new Date(rfq.deadline) <= new Date()) {
      return res.status(400).json({
        success: false,
        message: 'Submission closed: The deadline for this RFQ has already passed.'
      });
    }

    // Verify vendor is assigned to this RFQ
    const isAssigned = rfq.assignedVendors.some(id => id.toString() === req.user._id.toString());
    if (!isAssigned) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: You are not assigned to submit a quotation for this RFQ.'
      });
    }

    // 3. Prevent duplicate submissions from the same vendor
    const existingBid = await Quotation.findOne({ rfqId, vendorId: req.user._id }).select('_id').lean();
    if (existingBid) {
      return res.status(409).json({
        success: false,
        message: 'Conflict: You have already submitted a quotation for this RFQ.'
      });
    }

    // 4. Match and validate items against the RFQ requirements
    const rfqItemsMap = new Map(rfq.items.map(i => [i.item.toLowerCase(), i]));
    const formattedItems = [];

    for (const row of items) {
      if (!row.item || row.unitPrice === undefined || row.deliveryDays === undefined) {
        return res.status(400).json({
          success: false,
          message: 'Each item row must contain fields: item, unitPrice, and deliveryDays.'
        });
      }

      const rfqItem = rfqItemsMap.get(row.item.toLowerCase());
      if (!rfqItem) {
        return res.status(400).json({
          success: false,
          message: `Bad Request: Item '${row.item}' is not requested in this RFQ.`
        });
      }

      const price = Number(row.unitPrice);
      const days = parseInt(row.deliveryDays, 10);

      if (isNaN(price) || price < 0) {
        return res.status(400).json({
          success: false,
          message: `Bad Request: Unit price for '${row.item}' must be a non-negative number.`
        });
      }

      if (isNaN(days) || days < 1) {
        return res.status(400).json({
          success: false,
          message: `Bad Request: Delivery days for '${row.item}' must be a positive integer.`
        });
      }

      formattedItems.push({
        item: rfqItem.item,
        quantity: rfqItem.quantity,
        unit: rfqItem.unit,
        unitPrice: price,
        deliveryDays: days
      });
    }

    // 5. Create Quotation (Pre-validate hook handles Gross, GST, Net calculation and numbering)
    const quotation = await Quotation.create({
      rfqId,
      vendorId: req.user._id,
      items: formattedItems,
      taxRate: taxRate !== undefined ? Number(taxRate) : 18,
      shippingCost: shippingCost !== undefined ? Number(shippingCost) : 0,
      notes
    });

    // Log quotation submission activity
    await logActivity({
      userId: req.user._id,
      action: 'QUOTATION_SUBMITTED',
      message: `Vendor ${req.user.firstName} ${req.user.lastName} submitted quotation ${quotation.quotationNumber} for RFQ ${rfq.rfqNumber}.`,
      rfqId: rfq._id,
      quotationId: quotation._id
    });

    return res.status(201).json({
      success: true,
      message: 'Quotation submitted successfully.',
      data: quotation
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get all quotations with role-based restriction
 * @route   GET /api/quotations
 * @access  Private (Admin, Procurement Officer, Manager, Vendor)
 */
exports.getQuotations = async (req, res, next) => {
  try {
    const { rfqId } = req.query;
    let query = {};

    // Apply RFQ filter if provided
    if (rfqId) {
      query.rfqId = rfqId;
    }

    // Role-based visibility enforcement
    if (req.user.role === 'Vendor') {
      // Vendors can ONLY retrieve their own quotations
      query.vendorId = req.user._id;
    }

    // Fetch details and exclude password block
    const quotations = await Quotation.find(query)
      .populate({
        path: 'rfqId',
        select: 'rfqNumber title deadline createdBy',
        populate: {
          path: 'createdBy',
          select: 'firstName lastName username email role'
        }
      })
      .populate('vendorId', 'firstName lastName email username phone gstNumber category')
      .sort({ createdAt: -1 })
      .lean();

    return res.status(200).json({
      success: true,
      count: quotations.length,
      data: quotations
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Helper to extract payment days from quotation notes
 * Matches terms like "30 days", "net 45", "payment in 60 days"
 */
const extractPaymentDays = (notes) => {
  if (!notes) return { days: 0, text: 'Not Disclosed' };
  
  // Regex matching digits preceding or following terms related to credit period
  const regex = /(?:net|within|in|pay\s+in|payment\s+of)?\s*(\d+)\s*(?:days?|net)/i;
  const match = notes.match(regex);
  if (match) {
    const days = parseInt(match[1], 10);
    return { days, text: `${days} Days` };
  }
  
  const termsRegex = /(?:payment|terms|pay)\D*(\d+)/i;
  const matchTerms = notes.match(termsRegex);
  if (matchTerms) {
    const days = parseInt(matchTerms[1], 10);
    return { days, text: `${days} Days` };
  }

  return { days: 0, text: 'Not Disclosed' };
};

/**
 * @desc    Compare quotations submitted for an RFQ based on a decision matrix (Admin/Officer only)
 * @route   GET /api/quotations/compare/:rfqId
 * @access  Private (Admin, Procurement Officer, Manager)
 */
exports.compareQuotations = async (req, res, next) => {
  try {
    const { rfqId } = req.params;
    const { page, limit } = req.query;

    // 1. Fetch RFQ details
    const rfq = await RFQ.findById(rfqId).select('title rfqNumber deadline').lean();
    if (!rfq) {
      return res.status(404).json({
        success: false,
        message: 'RFQ not found.'
      });
    }

    // 2. Fetch all bids for this RFQ
    const bids = await Quotation.find({ rfqId })
      .populate('vendorId', 'companyName firstName lastName email username phone gstNumber category rating')
      .lean();

    if (bids.length === 0) {
      return res.status(200).json({
        success: true,
        count: 0,
        pagination: {
          page: 1,
          limit: parseInt(limit, 10) || 3,
          totalPages: 0,
          totalResults: 0
        },
        data: []
      });
    }

    // 3. Compute reference baseline extremes from the bids list
    const pricesList = bids.map(b => b.totalAmount);
    const minPrice = Math.min(...pricesList);

    // Compute overall max delivery timeline (days) per quotation and find the absolute fastest
    bids.forEach(b => {
      const itemDays = b.items.map(item => item.deliveryDays || 0);
      b.overallDeliveryDays = Math.max(...itemDays, 1);
    });
    const deliveryDaysList = bids.map(b => b.overallDeliveryDays);
    const minDeliveryDays = Math.min(...deliveryDaysList);

    // 4. Calculate weighted scores (out of 100 points) for all bids
    const scoredBids = bids.map(b => {
      const vendor = b.vendorId || {};
      const rating = vendor.rating || 0;
      
      // Payment terms extraction
      const paymentTerm = extractPaymentDays(b.notes);
      
      // Normalization ratios
      const priceRatio = minPrice / b.totalAmount;
      const deliveryRatio = minDeliveryDays / b.overallDeliveryDays;
      const ratingRatio = rating / 5;
      const paymentRatio = Math.min(paymentTerm.days / 90, 1.0); // Assume 90 days max credit utility

      // Calculate component scores
      const priceScore = Number((priceRatio * 40).toFixed(1));       // 40% weight
      const ratingScore = Number((ratingRatio * 20).toFixed(1));     // 20% weight
      const deliveryScore = Number((deliveryRatio * 20).toFixed(1)); // 20% weight
      const paymentScore = Number((paymentRatio * 20).toFixed(1));   // 20% weight
      
      const totalScore = Number((priceScore + ratingScore + deliveryScore + paymentScore).toFixed(1));

      return {
        _id: b._id,
        quotationNumber: b.quotationNumber,
        totalAmount: b.totalAmount,
        subtotal: b.subtotal,
        taxAmount: b.taxAmount,
        shippingCost: b.shippingCost,
        overallDeliveryDays: b.overallDeliveryDays,
        paymentTerms: paymentTerm.text,
        notes: b.notes,
        status: b.status,
        vendor: {
          _id: vendor._id,
          username: vendor.username,
          companyName: vendor.companyName || `${vendor.firstName} ${vendor.lastName}`,
          rating: rating
        },
        scores: {
          priceScore,
          ratingScore,
          deliveryScore,
          paymentScore,
          totalScore
        }
      };
    });

    // 5. Sort bids by totalScore in descending order
    scoredBids.sort((a, b) => b.scores.totalScore - a.scores.totalScore);

    // 6. Apply array pagination (useful since dataset per RFQ is small, under 50 records)
    const pageNum = parseInt(page, 10) || 1;
    const limitNum = parseInt(limit, 10) || 3; // default top 3
    const skip = (pageNum - 1) * limitNum;

    const totalResults = scoredBids.length;
    const totalPages = Math.ceil(totalResults / limitNum);
    const paginatedData = scoredBids.slice(skip, skip + limitNum);

    return res.status(200).json({
      success: true,
      count: paginatedData.length,
      pagination: {
        page: pageNum,
        limit: limitNum,
        totalPages,
        totalResults
      },
      data: paginatedData
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Approve a quotation, reject competitors, create PO, and notify vendor
 * @route   PUT /api/quotations/:id/approve
 * @access  Private (Procurement Officer, Admin)
 */
exports.approveQuotation = async (req, res, next) => {
  try {
    const quotation = await Quotation.findById(req.params.id);
    if (!quotation) {
      return res.status(404).json({
        success: false,
        message: 'Quotation not found.'
      });
    }

    if (quotation.status === 'Approved') {
      return res.status(400).json({
        success: false,
        message: 'Quotation is already approved.'
      });
    }

    // Check if another quotation is already approved for this RFQ
    const alreadyApproved = await Quotation.findOne({
      rfqId: quotation.rfqId,
      status: 'Approved'
    }).select('_id').lean();

    if (alreadyApproved) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed: Another quotation for this RFQ has already been approved. Only one quotation can be approved per RFQ.'
      });
    }

    // Fetch vendor and verify profile exists
    const vendor = await User.findById(quotation.vendorId);
    if (!vendor) {
      return res.status(404).json({
        success: false,
        message: 'Vendor associated with this quotation not found.'
      });
    }

    // Get other quotations for the same RFQ to notify losing vendors
    const otherQuotations = await Quotation.find({
      rfqId: quotation.rfqId,
      _id: { $ne: quotation._id }
    }).select('vendorId quotationNumber').lean();

    // Update the approved quotation status
    quotation.status = 'Approved';
    await quotation.save();

    // Automatically set all other quotations for the same RFQ to Rejected
    await Quotation.updateMany(
      { rfqId: quotation.rfqId, _id: { $ne: quotation._id } },
      { status: 'Rejected' }
    );

    // Prepare billing address for Vendor
    const addrParts = [];
    if (vendor.address) {
      if (vendor.address.street) addrParts.push(vendor.address.street);
      if (vendor.address.city) addrParts.push(vendor.address.city);
      if (vendor.address.state) addrParts.push(vendor.address.state);
      if (vendor.address.zipCode) addrParts.push(vendor.address.zipCode);
    }
    if (vendor.country) addrParts.push(vendor.country);
    const vendorAddress = addrParts.join(', ') || 'Address not provided';

    // Corporate Bill To profile
    const billTo = {
      companyName: process.env.CORP_COMPANY_NAME || 'VendorBridge Procurement Ltd.',
      address: process.env.CORP_ADDRESS || '100 Corporate Drive, Tech Park, Bangalore, Karnataka, 560001',
      gstin: process.env.CORP_GSTIN || '29ABCDE1234F1Z5'
    };

    const vendorBilling = {
      companyName: vendor.companyName || `${vendor.firstName} ${vendor.lastName}`,
      address: vendorAddress,
      gstNumber: vendor.gstNumber || 'GST Not Disclosed'
    };

    // Calculate dates
    const paymentTerms = extractPaymentDays(quotation.notes);
    const days = paymentTerms.days > 0 ? paymentTerms.days : 30; // default 30 days
    const poDate = new Date();
    const dueDate = new Date();
    dueDate.setDate(poDate.getDate() + days);

    // Map items from quotation
    const poItems = quotation.items.map(item => ({
      item: item.item,
      quantity: item.quantity,
      unit: item.unit || 'Units',
      unitPrice: item.unitPrice,
      itemTotal: item.itemTotal
    }));

    // Create PurchaseOrder (CGST & SGST splitting)
    const po = await PurchaseOrder.create({
      rfqId: quotation.rfqId,
      quotationId: quotation._id,
      vendorId: quotation.vendorId,
      billTo,
      vendorBilling,
      poDate,
      invoiceDate: poDate,
      dueDate,
      items: poItems,
      subtotal: quotation.subtotal,
      cgstRate: quotation.taxRate / 2,
      sgstRate: quotation.taxRate / 2,
      cgstAmount: quotation.taxAmount / 2,
      sgstAmount: quotation.taxAmount / 2,
      shippingCost: quotation.shippingCost,
      grandTotal: quotation.totalAmount,
      status: 'Pending Payment'
    });

    // Log approval audit events and vendor notifications
    await logActivity({
      userId: req.user._id,
      action: 'QUOTATION_APPROVED',
      message: `Quotation ${quotation.quotationNumber} was approved by ${req.user.firstName} ${req.user.lastName}.`,
      rfqId: quotation.rfqId,
      quotationId: quotation._id,
      poId: po._id
    });

    await logActivity({
      userId: req.user._id,
      action: 'PO_GENERATED',
      message: `Purchase Order ${po.poNumber} was automatically generated for Quotation ${quotation.quotationNumber}.`,
      rfqId: quotation.rfqId,
      quotationId: quotation._id,
      poId: po._id
    });

    await logActivity({
      userId: req.user._id,
      action: 'QUOTATION_APPROVED',
      message: `Your quotation ${quotation.quotationNumber} has been approved. Purchase Order ${po.poNumber} was generated.`,
      rfqId: quotation.rfqId,
      quotationId: quotation._id,
      poId: po._id,
      targetUserId: quotation.vendorId,
      isNotification: true
    });

    // Send notifications to losing vendors
    for (const otherQ of otherQuotations) {
      await logActivity({
        userId: req.user._id,
        action: 'QUOTATION_REJECTED',
        message: `Your quotation ${otherQ.quotationNumber} has been rejected.`,
        rfqId: quotation.rfqId,
        quotationId: otherQ._id,
        targetUserId: otherQ.vendorId,
        isNotification: true
      });
    }

    // Notify the vendor via email
    await sendQuotationApproval(vendor, quotation, po);

    return res.status(200).json({
      success: true,
      message: 'Quotation approved and Purchase Order generated successfully.',
      data: {
        quotation,
        purchaseOrder: po
      }
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Reject a quotation
 * @route   PUT /api/quotations/:id/reject
 * @access  Private (Procurement Officer, Admin)
 */
exports.rejectQuotation = async (req, res, next) => {
  try {
    const quotation = await Quotation.findById(req.params.id);
    if (!quotation) {
      return res.status(404).json({
        success: false,
        message: 'Quotation not found.'
      });
    }

    if (quotation.status === 'Approved') {
      return res.status(400).json({
        success: false,
        message: 'Validation failed: You cannot reject an approved quotation.'
      });
    }

    quotation.status = 'Rejected';
    await quotation.save();

    // Log rejection activity
    await logActivity({
      userId: req.user._id,
      action: 'QUOTATION_REJECTED',
      message: `Quotation ${quotation.quotationNumber} was rejected by ${req.user.firstName} ${req.user.lastName}.`,
      rfqId: quotation.rfqId,
      quotationId: quotation._id
    });

    await logActivity({
      userId: req.user._id,
      action: 'QUOTATION_REJECTED',
      message: `Your quotation ${quotation.quotationNumber} has been rejected.`,
      rfqId: quotation.rfqId,
      quotationId: quotation._id,
      targetUserId: quotation.vendorId,
      isNotification: true
    });

    return res.status(200).json({
      success: true,
      message: 'Quotation rejected successfully.',
      data: quotation
    });
  } catch (error) {
    next(error);
  }
};
