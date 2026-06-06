const express = require('express');
const router = express.Router();
const { getReportsSummary, exportReport } = require('../controllers/reportController');
const { protect } = require('../middlewares/authMiddleware');
const { restrictTo } = require('../middlewares/roleMiddleware');

/**
 * @swagger
 * tags:
 *   name: Reports
 *   description: Procurement insights, spending metrics, and analytics reporting APIs
 */

// All routes require authentication
router.use(protect);

// Apply role restriction: Only Admin, Procurement Officer, and Manager can view reports
router.use(restrictTo('Admin', 'Procurement Officer', 'Manager'));

/**
 * @swagger
 * /api/reports/summary:
 *   get:
 *     summary: Get dashboard reports and procurement insights (Admin/Officer/Manager only)
 *     tags: [Reports]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: month
 *         schema:
 *           type: integer
 *         description: Month index (1-12) to calculate metrics for (defaults to current month)
 *         example: 5
 *       - in: query
 *         name: year
 *         schema:
 *           type: integer
 *         description: Year index to calculate metrics for (defaults to current year)
 *         example: 2026
 *     responses:
 *       200:
 *         description: Returns analytics cards data (totalSpend, activeVendors, fulfillmentRate, overdueCount), category groupings, top vendors leaderboard, and last 6 months trends.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 data:
 *                   type: object
 *       401:
 *         description: Not authorized
 *       403:
 *         description: Forbidden (restricted for Vendors)
 */
router.get('/summary', getReportsSummary);

/**
 * @swagger
 * /api/reports/export:
 *   get:
 *     summary: Export overall purchase orders list as a downloadable CSV report (Admin/Officer/Manager only)
 *     tags: [Reports]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Returns comma-separated values (CSV) downloadable payload.
 *         content:
 *           text/csv:
 *             schema:
 *               type: string
 *               format: binary
 *       401:
 *         description: Not authorized
 *       403:
 *         description: Forbidden (restricted for Vendors)
 */
router.get('/export', exportReport);

module.exports = router;
