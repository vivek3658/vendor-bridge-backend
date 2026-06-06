const express = require('express');
const router = express.Router();
const { register, login, getUserImage, editProfile } = require('../controllers/authController');
const { protect } = require('../middlewares/authMiddleware');

/**
 * @swagger
 * tags:
 *   name: Auth
 *   description: User authentication and profile management APIs
 */

/**
 * @swagger
 * /api/auth/register:
 *   post:
 *     summary: Register a new user
 *     tags: [Auth]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - username
 *               - firstName
 *               - lastName
 *               - email
 *               - password
 *               - role
 *             properties:
 *               username:
 *                 type: string
 *                 description: Unique username for authentication
 *                 example: johndoe
 *               firstName:
 *                 type: string
 *                 description: User's first name
 *                 example: John
 *               lastName:
 *                 type: string
 *                 description: User's last name
 *                 example: Doe
 *               email:
 *                 type: string
 *                 format: email
 *                 description: User's unique email address
 *                 example: john.doe@example.com
 *               phone:
 *                 type: string
 *                 description: User's phone number
 *                 example: "+919876543210"
 *               role:
 *                 type: string
 *                 enum: [Admin, Procurement Officer, Manager, Vendor]
 *                 description: Role-based procurement privileges
 *                 example: Procurement Officer
 *               country:
 *                 type: string
 *                 description: User's country of residence
 *                 example: India
 *               additionalInfo:
 *                 type: string
 *                 description: Additional notes or text details
 *                 example: Dynamic procurement officer profile.
 *               password:
 *                 type: string
 *                 format: password
 *                 description: Secret password (min 6 characters)
 *                 example: SecurePass123
 *     responses:
 *       201:
 *         description: User registered successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 message:
 *                   type: string
 *                   example: User registered successfully
 *                 token:
 *                   type: string
 *                   example: eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
 *                 data:
 *                   type: object
 *                   properties:
 *                     username:
 *                       type: string
 *                       example: johndoe
 *                     role:
 *                       type: string
 *                       example: Procurement Officer
 *       400:
 *         description: Validation or formatting errors
 *       409:
 *         description: Username or Email already exists
 */
router.post('/register', register);

/**
 * @swagger
 * /api/auth/login:
 *   post:
 *     summary: Authenticate user & get JWT token
 *     tags: [Auth]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - username
 *               - password
 *             properties:
 *               username:
 *                 type: string
 *                 description: Registered username or email address
 *                 example: johndoe
 *               password:
 *                 type: string
 *                 format: password
 *                 description: Secret password
 *                 example: SecurePass123
 *     responses:
 *       200:
 *         description: Login successful, returns token
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 message:
 *                   type: string
 *                   example: Login successful
 *                 token:
 *                   type: string
 *                   example: eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
 *                 data:
 *                   type: object
 *                   properties:
 *                     username:
 *                       type: string
 *                       example: johndoe
 *                     role:
 *                       type: string
 *                       example: Procurement Officer
 *       400:
 *         description: Missing fields
 *       401:
 *         description: Invalid credentials (user not found or wrong password)
 */
router.post('/login', login);

/**
 * @swagger
 * /api/auth/user-image/{username}:
 *   get:
 *     summary: Fetch user avatar image based on username
 *     tags: [Auth]
 *     parameters:
 *       - in: path
 *         name: username
 *         required: true
 *         schema:
 *           type: string
 *         description: Username of the user to fetch the avatar image for
 *         example: johndoe
 *     responses:
 *       200:
 *         description: Returns the user's avatar as an SVG image
 *         content:
 *           image/svg+xml:
 *             schema:
 *               type: string
 *               format: binary
 *       400:
 *         description: Missing username parameter
 */
router.get('/user-image/:username', getUserImage);

/**
 * @swagger
 * /api/auth/profile:
 *   put:
 *     summary: Update authenticated user profile details
 *     tags: [Auth]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               firstName:
 *                 type: string
 *                 description: User's first name
 *                 example: John
 *               lastName:
 *                 type: string
 *                 description: User's last name
 *                 example: Doe
 *               phone:
 *                 type: string
 *                 description: User's phone/mobile number
 *                 example: "+919876543210"
 *               country:
 *                 type: string
 *                 description: User's country
 *                 example: India
 *               address:
 *                 type: object
 *                 description: User's billing and shipping address details
 *                 properties:
 *                   street:
 *                     type: string
 *                     example: 123 Vendor Way
 *                   city:
 *                     type: string
 *                     example: Mumbai
 *                   state:
 *                     type: string
 *                     example: Maharashtra
 *                   zipCode:
 *                     type: string
 *                     example: 400001
 *               additionalInfo:
 *                 type: string
 *                 description: Additional notes/details
 *                 example: Handles IT hardware relations.
 *               gstNumber:
 *                 type: string
 *                 description: Vendor GST identification number
 *                 example: 22AAAAA0000A1Z5
 *               category:
 *                 type: string
 *                 description: Vendor business category
 *                 example: IT Support
 *     responses:
 *       200:
 *         description: Profile updated successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 message:
 *                   type: string
 *                   example: Profile updated successfully
 *                 data:
 *                   type: object
 *       401:
 *         description: Not authorized (invalid or expired token)
 *       404:
 *         description: User not found
 */
router.put('/profile', protect, editProfile);

module.exports = router;
