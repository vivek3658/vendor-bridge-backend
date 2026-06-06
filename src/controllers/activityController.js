const ActivityLog = require('../models/ActivityLog');

/**
 * @desc    Get system-wide activity logs (Audit timeline)
 * @route   GET /api/activities
 * @access  Private (Admin, Procurement Officer, Manager)
 */
exports.getActivityLogs = async (req, res, next) => {
  try {
    // Audit logs are entries where isNotification is false
    const logs = await ActivityLog.find({ isNotification: false })
      .populate('user', 'firstName lastName username role')
      .populate('rfqId', 'rfqNumber title')
      .populate('quotationId', 'quotationNumber')
      .populate('poId', 'poNumber status')
      .sort({ createdAt: -1 })
      .lean();

    return res.status(200).json({
      success: true,
      count: logs.length,
      data: logs
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get user-specific notifications (Inbox)
 * @route   GET /api/notifications
 * @access  Private (All authenticated users)
 */
exports.getNotifications = async (req, res, next) => {
  try {
    // Notifications are targeted to the logged-in user and have isNotification set to true
    const notifications = await ActivityLog.find({
      targetUserId: req.user._id,
      isNotification: true
    })
      .populate('user', 'firstName lastName username role')
      .populate('rfqId', 'rfqNumber title')
      .populate('quotationId', 'quotationNumber')
      .populate('poId', 'poNumber status')
      .sort({ createdAt: -1 })
      .lean();

    return res.status(200).json({
      success: true,
      count: notifications.length,
      data: notifications
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Mark a notification as read
 * @route   PUT /api/notifications/:id/read
 * @access  Private (All authenticated users)
 */
exports.markNotificationRead = async (req, res, next) => {
  try {
    const notification = await ActivityLog.findOne({
      _id: req.params.id,
      targetUserId: req.user._id,
      isNotification: true
    });

    if (!notification) {
      return res.status(404).json({
        success: false,
        message: 'Notification not found or access restricted.'
      });
    }

    notification.isRead = true;
    await notification.save();

    return res.status(200).json({
      success: true,
      message: 'Notification marked as read.',
      data: notification
    });
  } catch (error) {
    next(error);
  }
};
