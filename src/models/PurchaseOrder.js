const mongoose = require('mongoose');

const poSchema = new mongoose.Schema({
  poNumber: { 
    type: String, 
    required: true, 
    unique: true 
  },
  rfqId: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'RFQ', 
    required: true 
  },
  quotationId: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'Quotation', 
    required: true 
  },
  vendorId: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'User', 
    required: true 
  },
  
  // Billing details (Corporate info)
  billTo: {
    companyName: { type: String, required: true },
    address: { type: String, required: true },
    gstin: { type: String, default: '' }
  },
  
  // Vendor details (Profile copy)
  vendorBilling: {
    companyName: { type: String, required: true },
    address: { type: String, required: true },
    gstNumber: { type: String, required: true }
  },
  
  // Dates
  poDate: { 
    type: Date, 
    default: Date.now 
  },
  invoiceDate: { 
    type: Date, 
    default: Date.now 
  },
  dueDate: { 
    type: Date, 
    required: true 
  },
  
  // Items table
  items: [{
    item: { type: String, required: true },
    quantity: { type: Number, required: true },
    unit: { type: String, required: true },
    unitPrice: { type: Number, required: true },
    itemTotal: { type: Number, required: true }
  }],
  
  // Pricing Math
  subtotal: { type: Number, required: true }, 
  cgstRate: { type: Number, required: true },  
  sgstRate: { type: Number, required: true },  
  cgstAmount: { type: Number, required: true }, 
  sgstAmount: { type: Number, required: true }, 
  shippingCost: { type: Number, default: 0 },
  grandTotal: { type: Number, required: true },
  
  status: {
    type: String,
    enum: ['Pending Payment', 'Paid'],
    default: 'Pending Payment'
  }
}, { timestamps: true });

// Pre-validate hook to auto-generate PO Number
poSchema.pre('validate', async function() {
  if (this.isNew && !this.poNumber) {
    const today = new Date();
    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, '0');
    const day = String(today.getDate()).padStart(2, '0');
    const datePrefix = `PO-${year}${month}${day}`;

    // Get date boundaries
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const endOfToday = new Date();
    endOfToday.setHours(23, 59, 59, 999);

    const count = await this.constructor.countDocuments({
      createdAt: { $gte: startOfToday, $lte: endOfToday }
    });
    const sequenceNum = String(count + 1).padStart(4, '0');
    this.poNumber = `${datePrefix}-${sequenceNum}`;
  }
});

// Indexes for search scalability
poSchema.index({ status: 1 });
poSchema.index({ rfqId: 1 });
poSchema.index({ vendorId: 1 });
poSchema.index({ createdAt: 1 });

module.exports = mongoose.model('PurchaseOrder', poSchema);

