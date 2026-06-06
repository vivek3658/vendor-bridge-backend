const mongoose = require('mongoose');

const quotationSchema = new mongoose.Schema({
  quotationNumber: { 
    type: String, 
    required: true, 
    unique: true 
  },
  rfqId: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'RFQ', 
    required: [true, 'RFQ Reference is required'] 
  },
  vendorId: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'User', 
    required: true // Links to the User account (role: Vendor)
  },
  items: [{
    item: { type: String, required: true },
    quantity: { type: Number, required: true },
    unit: { type: String, required: true },
    unitPrice: { type: Number, required: [true, 'Unit price is required'], min: 0 },
    itemTotal: { type: Number, required: true }, // Auto-calculated (qty * unitPrice)
    deliveryDays: { type: Number, required: [true, 'Delivery days per item is required'], min: 1 }
  }],
  taxRate: { 
    type: Number, 
    required: [true, 'GST / Tax percentage is required'], 
    default: 18, 
    min: 0 
  }, // GST %
  shippingCost: { 
    type: Number, 
    default: 0, 
    min: 0 
  },
  subtotal: { type: Number, required: true }, // Gross Total
  taxAmount: { type: Number, required: true }, // GST Amount
  totalAmount: { type: Number, required: true }, // Net Total
  notes: { 
    type: String, 
    trim: true 
  },
  status: { 
    type: String, 
    enum: ['Submitted', 'Shortlisted', 'Rejected', 'Approved'], 
    default: 'Submitted' 
  }
}, { timestamps: true });

// Pre-validate hook to calculate pricing math and auto-generate Quotation Number
quotationSchema.pre('validate', async function() {
  // 1. Calculate pricing totals
  let grossTotal = 0;
  
  if (this.items && Array.isArray(this.items)) {
    this.items.forEach(row => {
      row.itemTotal = row.quantity * row.unitPrice;
      grossTotal += row.itemTotal;
    });
  }
  
  this.subtotal = grossTotal;
  this.taxAmount = grossTotal * ((this.taxRate || 0) / 100);
  this.totalAmount = grossTotal + this.taxAmount + (this.shippingCost || 0);

  // 2. Generate sequential number
  if (this.isNew && !this.quotationNumber) {
    const today = new Date();
    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, '0');
    const day = String(today.getDate()).padStart(2, '0');
    const datePrefix = `QT-${year}${month}${day}`;

    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const endOfToday = new Date();
    endOfToday.setHours(23, 59, 59, 999);

    const count = await this.constructor.countDocuments({
      createdAt: { $gte: startOfToday, $lte: endOfToday }
    });
    const sequenceNum = String(count + 1).padStart(4, '0');
    this.quotationNumber = `${datePrefix}-${sequenceNum}`;
  }
});

// Indexes for speed and comparison
quotationSchema.index({ rfqId: 1 });
quotationSchema.index({ vendorId: 1 });
quotationSchema.index({ totalAmount: 1 });

module.exports = mongoose.model('Quotation', quotationSchema);
