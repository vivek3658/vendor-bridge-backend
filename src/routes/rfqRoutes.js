const express = require('express');
const router = express.Router();
const { createRfq, getRfqs } = require('../controllers/rfqController');
const { protect } = require('../middlewares/authMiddleware');
const { restrictTo } = require('../middlewares/roleMiddleware');
const upload = require('../middlewares/uploadMiddleware');

/**
 * @swagger
 * tags:
 *   name: RFQs
 *   description: Request for Quotation (RFQ) modules for initiating procurement workflows
 */

// All routes require authentication
router.use(protect);

/**
 * @swagger
 * /api/rfqs:
 *   post:
 *     summary: Create a new Request For Quotation (RFQ) as Draft or Published (Procurement Officer/Admin only)
 *     tags: [RFQs]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             required:
 *               - title
 *               - deadline
 *               - items
 *             properties:
 *               title:
 *                 type: string
 *                 description: Title describing the procurement request
 *                 example: Office Hardware Upgrades 2026
 *               category:
 *                 type: string
 *                 description: Category classification
 *                 example: IT Equipment
 *               deadline:
 *                 type: string
 *                 format: date-time
 *                 description: Date after which quotations will no longer be accepted (Must be in the future)
 *                 example: "2026-12-31T18:30:00.000Z"
 *               description:
 *                 type: string
 *                 description: Clear description of requirements
 *                 example: Looking for bulk supply of Core i7 laptops and FHD monitors.
 *               items:
 *                 type: string
 *                 description: JSON stringified array of objects containing (item, quantity, unit)
 *                 example: '[{"item": "Core i7 Laptop", "quantity": 10, "unit": "pcs"}, {"item": "24-inch FHD Monitor", "quantity": 15, "unit": "pcs"}]'
 *               assignedVendors:
 *                 type: string
 *                 description: JSON stringified array of vendor usernames to invite (or comma-separated strings)
 *                 example: '["vendor1", "acmevendors"]'
 *               status:
 *                 type: string
 *                 enum: [Draft, Published]
 *                 description: Set to Published to trigger instant email invitations to assigned vendors, or Draft to save quietly
 *                 example: Published
 *               attachments:
 *                 type: array
 *                 items:
 *                   type: string
 *                   format: binary
 *                 description: File attachments or images (documents like A4 specs, PDF blueprints, images)
 *     responses:
 *       201:
 *         description: RFQ created successfully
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
 *                   example: RFQ created and published; vendor invitations sent.
 *                 data:
 *                   type: object
 *       400:
 *         description: Missing fields, invalid JSON formats, or past deadline
 *       401:
 *         description: Not authorized (missing/invalid JWT)
 *       403:
 *         description: Forbidden (insufficient role rights)
 */
router.post('/', restrictTo('Procurement Officer', 'Admin'), upload.array('attachments', 10), createRfq);

/**
 * @swagger
 * /api/rfqs:
 *   get:
 *     summary: Get lists of RFQs (Role-Based Visibility)
 *     tags: [RFQs]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Success. Admins/Officers see all RFQs; Vendors only see published RFQs they have been assigned to.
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
 *                 data:
 *                   type: array
 *                   items:
 *                     type: object
 *       401:
 *         description: Not authorized
 */
router.get('/', getRfqs);

module.exports = router;
