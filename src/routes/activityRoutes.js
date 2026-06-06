const express = require('express');
const router = express.Router();
const { getActivityLogs, getNotifications, markNotificationRead } = require('../controllers/activityController');
const { protect } = require('../middlewares/authMiddleware');
const { restrictTo } = require('../middlewares/roleMiddleware');

/**
 * @swagger
 * tags:
 *   name: Activities
 *   description: Audit logs, notifications, and activity timeline APIs
 */

// All routes require authentication
router.use(protect);

/**
 * @swagger
 * /api/activities:
 *   get:
 *     summary: Retrieve system-wide activity audit logs (Admin/Procurement Officer/Manager only)
 *     tags: [Activities]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Success. Returns chronologically sorted array of all procurement audit logs.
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
 *                   example: 5
 *                 data:
 *                   type: array
 *                   items:
 *                     type: object
 *       401:
 *         description: Not authorized
 *       403:
 *         description: Forbidden (restricted for Vendors)
 */
router.get('/activities', restrictTo('Admin', 'Procurement Officer', 'Manager'), getActivityLogs);

/**
 * @swagger
 * /api/notifications:
 *   get:
 *     summary: Retrieve personal targeted inbox notifications
 *     tags: [Activities]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Success. Returns notifications targeting the authenticated user.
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
 *                 data:
 *                   type: array
 *                   items:
 *                     type: object
 *       401:
 *         description: Not authorized
 */
router.get('/notifications', getNotifications);

/**
 * @swagger
 * /api/notifications/{id}/read:
 *   put:
 *     summary: Mark a targeted notification as Read
 *     tags: [Activities]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: The MongoDB ObjectId of the notification
 *     responses:
 *       200:
 *         description: Notification marked as read successfully.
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
 *                   example: Notification marked as read.
 *                 data:
 *                   type: object
 *       401:
 *         description: Not authorized
 *       404:
 *         description: Notification not found or access restricted
 */
router.put('/notifications/:id/read', markNotificationRead);

module.exports = router;
