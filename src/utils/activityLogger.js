const ActivityLog = require('../models/ActivityLog');

/**
 * Log a system activity and optionally trigger targeted notifications.
 * @param {object} params
 * @param {string} params.userId - ObjectId of the user who performed the action (optional)
 * @param {string} params.action - Enum value for action type (e.g. RFQ_CREATED)
 * @param {string} params.message - Human-friendly description text
 * @param {string} params.rfqId - ObjectId of the referenced RFQ (optional)
 * @param {string} params.quotationId - ObjectId of the referenced Quotation (optional)
 * @param {string} params.poId - ObjectId of the referenced PurchaseOrder (optional)
 * @param {string} params.targetUserId - ObjectId of the user targeted by notification (optional)
 * @param {boolean} params.isNotification - true if this entry acts as a user-inbox notification
 */
const logActivity = async ({
  userId = null,
  action,
  message,
  rfqId = null,
  quotationId = null,
  poId = null,
  targetUserId = null,
  isNotification = false
}) => {
  try {
    return await ActivityLog.create({
      user: userId,
      action,
      message,
      rfqId,
      quotationId,
      poId,
      targetUserId,
      isNotification
    });
  } catch (error) {
    console.error(`[ActivityLogger Error] Failed to write log for ${action}:`, error.message);
    return null;
  }
};

module.exports = { logActivity };
