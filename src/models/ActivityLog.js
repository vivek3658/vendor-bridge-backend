const mongoose = require('mongoose');

const activityLogSchema = new mongoose.Schema({
  user: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'User',
    required: false // Can be null if system-triggered
  },
  action: { 
    type: String, 
    required: true,
    enum: [
      'RFQ_CREATED', 
      'RFQ_PUBLISHED', 
      'RFQ_INVITATION',
      'QUOTATION_SUBMITTED', 
      'QUOTATION_APPROVED', 
      'QUOTATION_REJECTED', 
      'PO_GENERATED',
      'PO_PAID'
    ]
  },
  message: { 
    type: String, 
    required: true 
  },
  rfqId: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'RFQ',
    required: false
  },
  quotationId: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'Quotation',
    required: false
  },
  poId: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'PurchaseOrder',
    required: false
  },
  
  // Notification fields
  targetUserId: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'User',
    required: false 
  },
  isNotification: { 
    type: Boolean, 
    default: false 
  },
  isRead: { 
    type: Boolean, 
    default: false 
  }
}, { timestamps: true });

activityLogSchema.index({ targetUserId: 1, isNotification: 1 });
activityLogSchema.index({ createdAt: -1 });

module.exports = mongoose.model('ActivityLog', activityLogSchema);
