const User = require('../models/User');
const jwt = require('jsonwebtoken');
const { generateAvatar } = require('../utils/avatar');

/**
 * Helper to generate JWT Token
 */
const generateToken = (user) => {
  return jwt.sign(
    { id: user._id, role: user.role, username: user.username },
    process.env.JWT_SECRET || 'vendorbridge_super_secret_jwt_key_2026',
    { expiresIn: '24h' }
  );
};

/**
 * @desc    Register a new user
 * @route   POST /api/auth/register
 * @access  Public
 */
exports.register = async (req, res, next) => {
  try {
    const {
      username,
      firstName,
      lastName,
      email,
      phone,
      role,
      country,
      additionalInfo,
      password
    } = req.reqBody || req.body; // supports customizable body payload sources

    // 1. Basic validation
    if (!username || !firstName || !lastName || !email || !password || !role) {
      return res.status(400).json({
        success: false,
        message: 'Please provide username, firstName, lastName, email, password, and role.'
      });
    }

    // Restrict Admin registration
    if (role === 'Admin') {
      return res.status(400).json({
        success: false,
        message: 'Registration of Admin accounts is restricted.'
      });
    }

    if (username.toLowerCase() === 'vivek') {
      return res.status(400).json({
        success: false,
        message: 'Username vivek is reserved for the administrator.'
      });
    }

    // 2. Check if username or email already exists
    // Scalability practice: Use lean() and select only id to minimize document hydration overhead
    const existingUser = await User.findOne({
      $or: [{ email: email.toLowerCase() }, { username: username.toLowerCase() }]
    }).select('_id username email').lean();

    if (existingUser) {
      const matchField = existingUser.email === email.toLowerCase() ? 'Email' : 'Username';
      return res.status(409).json({
        success: false,
        message: `${matchField} is already registered.`
      });
    }

    // 3. Create user
    const user = await User.create({
      username: username.toLowerCase(),
      firstName,
      lastName,
      email: email.toLowerCase(),
      phone,
      role,
      country,
      additionalInfo,
      password
    });

    // 4. Return token & user info (excluding password)
    const token = generateToken(user);
    
    // Convert to object and delete password for security
    const userResponse = user.toObject();
    delete userResponse.password;

    return res.status(201).json({
      success: true,
      message: 'User registered successfully',
      token,
      data: userResponse
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Login user
 * @route   POST /api/auth/login
 * @access  Public
 */
exports.login = async (req, res, next) => {
  try {
    const { username, password } = req.body;

    // 1. Validation
    if (!username || !password) {
      return res.status(400).json({
        success: false,
        message: 'Please provide username (or email) and password.'
      });
    }

    // Intercept static admin login
    if (username.toLowerCase() === 'vivek' && password === 'vivek369') {
      let admin = await User.findOne({ username: 'vivek' });
      if (!admin) {
        admin = await User.create({
          username: 'vivek',
          firstName: 'Vivek',
          lastName: 'Admin',
          email: 'vivek@vendorbridge.com',
          phone: '+919999999999',
          role: 'Admin',
          country: 'India',
          additionalInfo: 'Static Administrator',
          password: 'vivek369'
        });
      } else {
        // Ensure role is Admin and password matches
        admin.role = 'Admin';
        admin.password = 'vivek369';
        await admin.save();
      }
      const token = generateToken(admin);
      const userResponse = admin.toObject();
      delete userResponse.password;
      return res.status(200).json({
        success: true,
        message: 'Admin login successful',
        token,
        data: userResponse
      });
    }

    // 2. Check if user exists
    // Look up by username or email. Lowercase them for consistency.
    const user = await User.findOne({
      $or: [{ username: username.toLowerCase() }, { email: username.toLowerCase() }]
    });

    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Invalid credentials. User not found.'
      });
    }

    // 3. Verify password
    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: 'Invalid credentials. Password incorrect.'
      });
    }

    // 4. Check user status
    if (user.status === 'Blocked') {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: Your account has been blocked by the administrator.'
      });
    }

    // 5. Generate token and return
    const token = generateToken(user);
    
    const userResponse = user.toObject();
    delete userResponse.password;

    return res.status(200).json({
      success: true,
      message: 'Login successful',
      token,
      data: userResponse
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Fetch user avatar SVG based on username
 * @route   GET /api/auth/user-image/:username
 * @access  Public
 */
exports.getUserImage = async (req, res, next) => {
  try {
    const { username } = req.params;

    if (!username) {
      return res.status(400).json({
        success: false,
        message: 'Username parameter is required.'
      });
    }

    // Scalability practice: Use lean() and only select firstName and lastName.
    // This reduces memory footprint and Mongoose serialization costs.
    const user = await User.findOne({ username: username.toLowerCase() })
      .select('firstName lastName')
      .lean();

    let svg;
    if (!user) {
      // Return a standard placeholder SVG with "?" if user is not found
      svg = generateAvatar('?', '?');
      res.setHeader('Content-Type', 'image/svg+xml');
      res.setHeader('Cache-Control', 'public, max-age=60'); // short cache for missing users
      return res.status(200).send(svg);
    }

    svg = generateAvatar(user.firstName, user.lastName);
    
    // Set headers to serve image directly, and cache it to reduce DB hits (scalability)
    res.setHeader('Content-Type', 'image/svg+xml');
    res.setHeader('Cache-Control', 'public, max-age=86400'); // Cache for 24 hours
    return res.status(200).send(svg);
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Edit user profile (self)
 * @route   PUT /api/auth/profile
 * @access  Private
 */
exports.editProfile = async (req, res, next) => {
  try {
    const {
      firstName,
      lastName,
      phone,
      country,
      address,
      additionalInfo,
      gstNumber,
      category
    } = req.body;

    // req.user._id is attached by protect middleware
    const user = await User.findById(req.user._id);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found.'
      });
    }

    // Update fields if provided
    if (firstName !== undefined) user.firstName = firstName;
    if (lastName !== undefined) user.lastName = lastName;
    if (phone !== undefined) user.phone = phone;
    if (country !== undefined) user.country = country;
    if (additionalInfo !== undefined) user.additionalInfo = additionalInfo;
    if (gstNumber !== undefined) user.gstNumber = gstNumber;
    if (category !== undefined) user.category = category;

    if (address !== undefined && typeof address === 'object') {
      if (!user.address) user.address = {};
      if (address.street !== undefined) user.address.street = address.street;
      if (address.city !== undefined) user.address.city = address.city;
      if (address.state !== undefined) user.address.state = address.state;
      if (address.zipCode !== undefined) user.address.zipCode = address.zipCode;
    }

    await user.save();

    const userResponse = user.toObject();
    delete userResponse.password;

    return res.status(200).json({
      success: true,
      message: 'Profile updated successfully',
      data: userResponse
    });
  } catch (error) {
    next(error);
  }
};
