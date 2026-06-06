const User = require('../models/User');

/**
 * @desc    Admin - Add a new vendor
 * @route   POST /api/vendors
 * @access  Private/Admin
 */
exports.addVendor = async (req, res, next) => {
  try {
    const {
      username,
      firstName,
      lastName,
      email,
      phone,
      country,
      additionalInfo,
      gstNumber,
      category,
      status,
      password
    } = req.body;

    // 1. Validation
    if (!username || !firstName || !lastName || !email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Please provide username, firstName, lastName, email, and password.'
      });
    }

    // 2. Check if username or email already exists
    const existingUser = await User.findOne({
      $or: [{ email: email.toLowerCase() }, { username: username.toLowerCase() }]
    }).select('_id').lean();

    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: 'Username or Email is already registered.'
      });
    }

    // 3. Create Vendor (forces role: 'Vendor')
    const vendor = await User.create({
      username: username.toLowerCase(),
      firstName,
      lastName,
      email: email.toLowerCase(),
      phone,
      country,
      additionalInfo,
      gstNumber,
      category,
      status: status || 'Active',
      role: 'Vendor',
      password
    });

    const vendorResponse = vendor.toObject();
    delete vendorResponse.password;

    return res.status(201).json({
      success: true,
      message: 'Vendor created successfully by admin',
      data: vendorResponse
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Admin - Paginated and Filtered Search for Vendors
 * @route   GET /api/vendors
 * @access  Private/Admin
 */
exports.searchVendors = async (req, res, next) => {
  try {
    const { page, limit, name, gstNo, category, mobile } = req.query;

    const pageNum = parseInt(page, 10) || 1;
    const limitNum = parseInt(limit, 10) || 10;
    const skip = (pageNum - 1) * limitNum;

    // Restrict search to user accounts with the Vendor role
    const query = { role: 'Vendor' };

    // Apply filters with case-insensitive regular expression matching
    if (name) {
      query.$or = [
        { firstName: { $regex: name, $options: 'i' } },
        { lastName: { $regex: name, $options: 'i' } }
      ];
    }

    if (gstNo) {
      query.gstNumber = { $regex: gstNo, $options: 'i' };
    }

    if (category) {
      query.category = { $regex: category, $options: 'i' };
    }

    if (mobile) {
      query.phone = { $regex: mobile, $options: 'i' };
    }

    // Scalability practice: Run count and fetch concurrently via Promise.all
    // Also use lean() and exclude password hashes to minimize resource consumption
    const [totalResults, data] = await Promise.all([
      User.countDocuments(query),
      User.find(query)
        .select('-password')
        .skip(skip)
        .limit(limitNum)
        .lean()
    ]);

    const totalPages = Math.ceil(totalResults / limitNum);

    return res.status(200).json({
      success: true,
      count: data.length,
      pagination: {
        page: pageNum,
        limit: limitNum,
        totalPages,
        totalResults
      },
      data
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Admin - Update vendor status (Active or Blocked)
 * @route   PUT /api/vendors/:id/status
 * @access  Private/Admin
 */
exports.updateVendorStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    // Validate inputs
    if (!status || !['Active', 'Blocked'].includes(status)) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a valid status: Active or Blocked.'
      });
    }

    // Find vendor (ensure user exists and has Vendor role)
    const vendor = await User.findOne({ _id: id, role: 'Vendor' });

    if (!vendor) {
      return res.status(404).json({
        success: false,
        message: 'Vendor not found.'
      });
    }

    // Apply status update
    vendor.status = status;
    await vendor.save();

    const vendorResponse = vendor.toObject();
    delete vendorResponse.password;

    return res.status(200).json({
      success: true,
      message: `Vendor status updated to ${status} successfully.`,
      data: vendorResponse
    });
  } catch (error) {
    next(error);
  }
};
