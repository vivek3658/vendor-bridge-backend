const express = require('express');
const router = express.Router();
const { submitQuotation, getQuotations, compareQuotations, approveQuotation, rejectQuotation } = require('../controllers/quotationController');
const { protect } = require('../middlewares/authMiddleware');
const { restrictTo } = require('../middlewares/roleMiddleware');

/**
 * @swagger
 * tags:
 *   name: Quotations
 *   description: Vendor quotation submission and bidding APIs
 */

// All routes require authentication
router.use(protect);

/**
 * @swagger
 * /api/quotations:
 *   post:
 *     summary: Submit a bid quotation response to a published RFQ (Vendor only)
 *     tags: [Quotations]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - rfqId
 *               - items
 *             properties:
 *               rfqId:
 *                 type: string
 *                 description: The MongoDB ObjectId of the published RFQ
 *                 example: 603f569b91e5927ea1bf7cfd
 *               items:
 *                 type: array
 *                 items:
 *                   type: object
 *                   required:
 *                     - item
 *                     - unitPrice
 *                     - deliveryDays
 *                   properties:
 *                     item:
 *                       type: string
 *                       description: Item name matching requested RFQ item case-insensitively
 *                       example: ThinkPad Laptops
 *                     unitPrice:
 *                       type: number
 *                       description: Unit price proposed by vendor
 *                       example: 50000
 *                     deliveryDays:
 *                       type: integer
 *                       description: Expected delivery days for this item
 *                       example: 7
 *               taxRate:
 *                 type: number
 *                 description: GST / Tax percentage
 *                 default: 18
 *                 example: 18
 *               shippingCost:
 *                 type: number
 *                 description: Logistics/Shipping charges
 *                 default: 0
 *                 example: 1500
 *               notes:
 *                 type: string
 *                 description: Optional vendor remarks
 *                 example: Proposing Model L14 with 16GB RAM.
 *     responses:
 *       201:
 *         description: Quotation submitted successfully. Server auto-calculates Gross (subtotal), GST (taxAmount), Net (totalAmount) and sequential QT number.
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
 *                   example: Quotation submitted successfully.
 *                 data:
 *                   type: object
 *       400:
 *         description: Missing fields, past deadline, or invalid items list
 *       401:
 *         description: Not authorized
 *       403:
 *         description: Forbidden (non-Vendor user, unassigned RFQ, or draft RFQ)
 *       409:
 *         description: Conflict (quotation already submitted by this vendor for this RFQ)
 */
router.post('/', restrictTo('Vendor'), submitQuotation);

/**
 * @swagger
 * /api/quotations:
 *   get:
 *     summary: Retrieve quotations list (Role-based visibility)
 *     tags: [Quotations]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: rfqId
 *         schema:
 *           type: string
 *         description: Optional RFQ ObjectId to filter quotations by
 *     responses:
 *       200:
 *         description: Success. Admins/Officers see all bids; Vendors only see their own bids.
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
router.get('/', getQuotations);

/**
 * @swagger
 * /api/quotations/compare/{rfqId}:
 *   get:
 *     summary: Compare quotations submitted for an RFQ using a decision matrix (Procurement Officer/Admin/Manager only)
 *     tags: [Quotations]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: rfqId
 *         required: true
 *         schema:
 *           type: string
 *         description: The MongoDB ObjectId of the RFQ
 *         example: 603f569b91e5927ea1bf7cfd
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           default: 1
 *         description: Page index for pagination
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           default: 3
 *         description: Maximum number of bids to show at a time (e.g. top 3)
 *     responses:
 *       200:
 *         description: Scored, ranked, and paginated list of bids sorted by total score descending.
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
 *                   example: 2
 *                 pagination:
 *                   type: object
 *                 data:
 *                   type: array
 *                   items:
 *                     type: object
 *       401:
 *         description: Not authorized
 *       403:
 *         description: Forbidden (restricted for Vendors)
 *       404:
 *         description: RFQ not found
 */
router.get('/compare/:rfqId', restrictTo('Procurement Officer', 'Admin', 'Manager'), compareQuotations);

/**
 * @swagger
 * /api/quotations/{id}/approve:
 *   put:
 *     summary: Approve a vendor quotation, reject all other bids for the same RFQ, create a Purchase Order, and notify vendor
 *     tags: [Quotations]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: The MongoDB ObjectId of the quotation to approve
 *     responses:
 *       200:
 *         description: Quotation approved successfully. Returns quotation and newly created Purchase Order document.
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
 *                   example: Quotation approved and Purchase Order generated successfully.
 *                 data:
 *                   type: object
 *       400:
 *         description: Quotation already approved or another bid for this RFQ is already approved
 *       401:
 *         description: Not authorized
 *       403:
 *         description: Forbidden (only Procurement Officers/Admins can approve)
 *       404:
 *         description: Quotation not found
 */
router.put('/:id/approve', restrictTo('Manager', 'Admin'), approveQuotation);

/**
 * @swagger
 * /api/quotations/{id}/reject:
 *   put:
 *     summary: Reject a vendor quotation (Manager/Admin only)
 *     tags: [Quotations]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: The MongoDB ObjectId of the quotation to reject
 *     responses:
 *       200:
 *         description: Quotation rejected successfully.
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
 *                   example: Quotation rejected successfully.
 *                 data:
 *                   type: object
 *       400:
 *         description: Cannot reject an already approved quotation
 *       401:
 *         description: Not authorized
 *       403:
 *         description: Forbidden (only Managers/Admins can reject)
 *       404:
 *         description: Quotation not found
 */
router.put('/:id/reject', restrictTo('Manager', 'Admin'), rejectQuotation);

module.exports = router;
