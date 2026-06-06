const mongoose = require('mongoose');

const rfqSchema = new mongoose.Schema({
  rfqNumber: { 
    type: String, 
    required: true, 
    unique: true 
  },
  title: { 
    type: String, 
    required: [true, 'RFQ Title is required'],
    trim: true
  },
  category: { 
    type: String, 
    trim: true,
    default: ''
  },
  deadline: { 
    type: Date, 
    required: [true, 'Deadline is required'],
    validate: {
      validator: function(value) {
        return value > new Date(); // Must be in the future
      },
      message: 'Deadline must be set in the future.'
    }
  },
  description: { 
    type: String, 
    trim: true 
  },
  items: [{
    item: { type: String, required: [true, 'Item name is required'] },
    quantity: { type: Number, required: [true, 'Quantity is required'], min: 1 },
    unit: { type: String, required: [true, 'Unit is required'] }
  }],
  assignedVendors: [{ 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'User' // Links to User accounts with role: 'Vendor'
  }],
  attachments: [{ 
    type: String // Local relative file paths
  }],
  status: { 
    type: String, 
    enum: ['Draft', 'Published'], 
    default: 'Draft' 
  },
  createdBy: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'User', 
    required: true 
  }
}, { timestamps: true });

// Pre-validate hook to auto-generate sequential date-stamped RFQ sequence number
rfqSchema.pre('validate', async function() {
  if (this.isNew && !this.rfqNumber) {
    const today = new Date();
    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, '0');
    const day = String(today.getDate()).padStart(2, '0');
    const datePrefix = `RFQ-${year}${month}${day}`;

    // Calculate start/end dates for today
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const endOfToday = new Date();
    endOfToday.setHours(23, 59, 59, 999);
    
    const count = await this.constructor.countDocuments({
      createdAt: { $gte: startOfToday, $lte: endOfToday }
    });
    const sequenceNum = String(count + 1).padStart(4, '0');
    this.rfqNumber = `${datePrefix}-${sequenceNum}`;
  }
});

// Indexes for query performance
rfqSchema.index({ status: 1 });
rfqSchema.index({ deadline: 1 });
rfqSchema.index({ createdBy: 1 });
rfqSchema.index({ assignedVendors: 1 });

module.exports = mongoose.model('RFQ', rfqSchema);
