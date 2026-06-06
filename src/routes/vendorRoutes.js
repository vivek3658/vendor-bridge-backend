const express = require('express');
const router = express.Router();
const { addVendor, searchVendors, updateVendorStatus } = require('../controllers/vendorController');
const { protect } = require('../middlewares/authMiddleware');
const { restrictTo } = require('../middlewares/roleMiddleware');

/**
 * @swagger
 * tags:
 *   name: Vendors
 *   description: Admin vendor management operations
 */

// Secure all routes in this file to require authentication and Admin role
router.use(protect);
router.use(restrictTo('Admin'));

/**
 * @swagger
 * /api/vendors:
 *   post:
 *     summary: Create a new vendor (Admin only)
 *     tags: [Vendors]
 *     security:
 *       - bearerAuth: []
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
 *             properties:
 *               username:
 *                 type: string
 *                 description: Unique vendor user handle
 *                 example: widgets_inc
 *               firstName:
 *                 type: string
 *                 description: Vendor company's primary first name/representative first name
 *                 example: Widgets
 *               lastName:
 *                 type: string
 *                 description: Vendor company's primary last name/representative last name
 *                 example: Incorporated
 *               email:
 *                 type: string
 *                 format: email
 *                 description: Vendor communication email address
 *                 example: info@widgets.example.com
 *               phone:
 *                 type: string
 *                 description: Contact phone number
 *                 example: "+918888888888"
 *               country:
 *                 type: string
 *                 description: Vendor's country
 *                 example: India
 *               additionalInfo:
 *                 type: string
 *                 description: Notes or comments on vendor
 *                 example: Preferred vendor for mechanical hardware components.
 *               gstNumber:
 *                 type: string
 *                 description: Vendor's GST Registration Number
 *                 example: 22AAAAA0000A1Z5
 *               category:
 *                 type: string
 *                 description: Industry classification
 *                 example: Hardware
 *               status:
 *                 type: string
 *                 enum: [Active, Blocked]
 *                 default: Active
 *                 example: Active
 *               password:
 *                 type: string
 *                 format: password
 *                 description: Custom authentication password set by admin
 *                 example: InitialTempPass123!
 *     responses:
 *       201:
 *         description: Vendor user successfully created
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
 *                   example: Vendor created successfully by admin
 *                 data:
 *                   type: object
 *       400:
 *         description: Missing fields or invalid payloads
 *       401:
 *         description: Not authorized (invalid or missing JWT)
 *       403:
 *         description: Forbidden (non-Admin user or blocked account)
 *       409:
 *         description: Username or Email conflict
 */
router.post('/', addVendor);

/**
 * @swagger
 * /api/vendors:
 *   get:
 *     summary: Search, filter, and fetch a paginated list of vendors (Admin only)
 *     tags: [Vendors]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           default: 1
 *         description: The page number to retrieve
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           default: 10
 *         description: The maximum number of vendors to return per page
 *       - in: query
 *         name: name
 *         schema:
 *           type: string
 *         description: Text filter matching case-insensitively against firstName or lastName
 *       - in: query
 *         name: gstNo
 *         schema:
 *           type: string
 *         description: Text filter matching case-insensitively against gstNumber
 *       - in: query
 *         name: category
 *         schema:
 *           type: string
 *         description: Text filter matching case-insensitively against category
 *       - in: query
 *         name: mobile
 *         schema:
 *           type: string
 *         description: Text filter matching case-insensitively against phone
 *     responses:
 *       200:
 *         description: Paginated vendor list
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 count:
 *                   type: integer
 *                   example: 1
 *                 pagination:
 *                   type: object
 *                   properties:
 *                     page:
 *                       type: integer
 *                       example: 1
 *                     limit:
 *                       type: integer
 *                       example: 10
 *                     totalPages:
 *                       type: integer
 *                       example: 1
 *                     totalResults:
 *                       type: integer
 *                       example: 1
 *                 data:
 *                   type: array
 *                   items:
 *                     type: object
 *       401:
 *         description: Not authorized
 *       403:
 *         description: Forbidden
 */
router.get('/', searchVendors);

/**
 * @swagger
 * /api/vendors/{id}/status:
 *   put:
 *     summary: Modify vendor account status to Active or Blocked (Admin only)
 *     tags: [Vendors]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: The MongoDB ObjectId of the vendor user
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - status
 *             properties:
 *               status:
 *                 type: string
 *                 enum: [Active, Blocked]
 *                 description: Status to assign the vendor user
 *                 example: Blocked
 *     responses:
 *       200:
 *         description: Vendor status successfully updated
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
 *                   example: Vendor status updated to Blocked successfully.
 *                 data:
 *                   type: object
 *       400:
 *         description: Invalid status value
 *       401:
 *         description: Not authorized
 *       403:
 *         description: Forbidden
 *       404:
 *         description: Vendor not found
 */
router.put('/:id/status', updateVendorStatus);

module.exports = router;
