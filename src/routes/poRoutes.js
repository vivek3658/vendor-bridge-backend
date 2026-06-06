const express = require('express');
const router = express.Router();
const { listPOs, getPO, markAsPaid, emailPO } = require('../controllers/poController');
const { protect } = require('../middlewares/authMiddleware');
const { restrictTo } = require('../middlewares/roleMiddleware');

/**
 * @swagger
 * tags:
 *   name: PurchaseOrders
 *   description: Purchase Order & Invoice management APIs
 */

// All routes require authentication
router.use(protect);

/**
 * @swagger
 * /api/pos:
 *   get:
 *     summary: Get all Purchase Orders (Role-based visibility)
 *     tags: [PurchaseOrders]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Success. Admins/Officers/Managers view all POs; Vendors only view their own POs.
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
router.get('/', listPOs);

/**
 * @swagger
 * /api/pos/{id}:
 *   get:
 *     summary: Retrieve details of a single Purchase Order & Invoice (Role-based visibility)
 *     tags: [PurchaseOrders]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: The MongoDB ObjectId of the Purchase Order
 *     responses:
 *       200:
 *         description: Success. Returns detailed PO/Invoice profile including billing details and CGST/SGST tax split.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *       401:
 *         description: Not authorized
 *       403:
 *         description: Forbidden (Vendors cannot view other vendors' POs)
 *       404:
 *         description: Purchase Order not found
 */
router.get('/:id', getPO);

/**
 * @swagger
 * /api/pos/{id}/pay:
 *   put:
 *     summary: Mark a Purchase Order / Invoice as Paid (Admin/Procurement Officer/Manager only)
 *     tags: [PurchaseOrders]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: The MongoDB ObjectId of the Purchase Order to mark as Paid
 *     responses:
 *       200:
 *         description: Purchase Order status updated to Paid successfully.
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
 *                   example: Purchase Order marked as paid successfully.
 *                 data:
 *                   type: object
 *       401:
 *         description: Not authorized
 *       403:
 *         description: Forbidden (restricted for Vendors)
 *       404:
 *         description: Purchase Order not found
 */
router.put('/:id/pay', restrictTo('Admin', 'Procurement Officer', 'Manager'), markAsPaid);
router.post('/:id/email', emailPO);

module.exports = router;
