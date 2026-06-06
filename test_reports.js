const http = require('http');
const mongoose = require('mongoose');
require('dotenv').config();

const PORT = process.env.PORT || 5000;
const BASE_URL = `http://localhost:${PORT}`;

// HTTP request helper
function makeRequest(method, path, data = null, token = null) {
  return new Promise((resolve, reject) => {
    const url = `${BASE_URL}${path}`;
    const parsedUrl = new URL(url);
    const bodyData = data ? JSON.stringify(data) : '';

    const options = {
      hostname: parsedUrl.hostname,
      port: parsedUrl.port,
      path: parsedUrl.pathname + parsedUrl.search,
      method: method.toUpperCase(),
      headers: {
        'Content-Type': 'application/json',
      },
    };

    if (token) {
      options.headers['Authorization'] = `Bearer ${token}`;
    }

    if (data) {
      options.headers['Content-Length'] = Buffer.byteLength(bodyData);
    }

    const req = http.request(options, (res) => {
      let body = '';
      res.on('data', (chunk) => (body += chunk));
      res.on('end', () => {
        let parsedBody = null;
        try {
          parsedBody = body ? JSON.parse(body) : null;
        } catch (e) {
          parsedBody = body;
        }
        resolve({
          statusCode: res.statusCode,
          headers: res.headers,
          body: parsedBody,
        });
      });
    });

    req.on('error', (err) => reject(err));
    if (data) {
      req.write(bodyData);
    }
    req.end();
  });
}

async function seedReportsDatabase() {
  console.log('Seeding database with report analytics test data...');
  await mongoose.connect(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/vendorbridge');

  const User = require('./src/models/User');
  const RFQ = require('./src/models/RFQ');
  const Quotation = require('./src/models/Quotation');
  const PurchaseOrder = require('./src/models/PurchaseOrder');

  // Clear previous POs
  await PurchaseOrder.deleteMany({});
  await Quotation.deleteMany({});
  await RFQ.deleteMany({});

  // 1. Create/Retrieve vendors
  let v1 = await User.findOne({ username: 'vendor1' });
  if (!v1) {
    v1 = await User.create({
      username: 'vendor1',
      firstName: 'TechCore',
      lastName: 'Ltd',
      companyName: 'TechCore Ltd',
      email: 'vendor1@example.com',
      phone: '+919999888877',
      role: 'Vendor',
      country: 'India',
      gstNumber: '29ABCDE1234F1Z5',
      password: 'VendorPassword123',
      rating: 4.5
    });
  } else {
    v1.companyName = 'TechCore Ltd';
    v1.status = 'Active';
    await v1.save();
  }

  let v2 = await User.findOne({ username: 'vendor2' });
  if (!v2) {
    v2 = await User.create({
      username: 'vendor2',
      firstName: 'Infra',
      lastName: 'Supplies',
      companyName: 'Infra Supplies',
      email: 'vendor2@example.com',
      phone: '+918888777766',
      role: 'Vendor',
      country: 'India',
      gstNumber: '29FGHIJ5678K2Z6',
      password: 'Vendor2Password123',
      rating: 4.8
    });
  } else {
    v2.companyName = 'Infra Supplies';
    v2.status = 'Active';
    await v2.save();
  }

  // Create an active officer to link RFQs
  let officer = await User.findOne({ username: 'officer1' });
  if (!officer) {
    officer = await User.create({
      username: 'officer1',
      firstName: 'John',
      lastName: 'Officer',
      email: 'officer1@example.com',
      role: 'Procurement Officer',
      password: 'OfficerPassword123'
    });
  }

  // 2. Create RFQs with different categories
  const rfq1 = await RFQ.create({
    rfqNumber: 'RFQ-REP-001',
    title: 'Laptops RFQ',
    category: 'IT Hardware',
    deadline: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000),
    items: [{ item: 'Laptops', quantity: 5, unit: 'pcs' }],
    assignedVendors: [v1._id],
    status: 'Published',
    createdBy: officer._id
  });

  const rfq2 = await RFQ.create({
    rfqNumber: 'RFQ-REP-002',
    title: 'Desks RFQ',
    category: 'Furniture',
    deadline: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000),
    items: [{ item: 'Office Desks', quantity: 10, unit: 'pcs' }],
    assignedVendors: [v2._id],
    status: 'Published',
    createdBy: officer._id
  });

  // 3. Create Quotations
  const q1 = await Quotation.create({
    quotationNumber: 'QT-REP-001',
    rfqId: rfq1._id,
    vendorId: v1._id,
    items: [{ item: 'Laptops', quantity: 5, unit: 'pcs', unitPrice: 84000, itemTotal: 420000, deliveryDays: 5 }],
    taxRate: 18,
    shippingCost: 0,
    subtotal: 420000,
    taxAmount: 75600,
    totalAmount: 495600,
    status: 'Approved'
  });

  const q2 = await Quotation.create({
    quotationNumber: 'QT-REP-002',
    rfqId: rfq2._id,
    vendorId: v2._id,
    items: [{ item: 'Office Desks', quantity: 10, unit: 'pcs', unitPrice: 32000, itemTotal: 320000, deliveryDays: 7 }],
    taxRate: 18,
    shippingCost: 0,
    subtotal: 320000,
    taxAmount: 57600,
    totalAmount: 377600,
    status: 'Approved'
  });

  // 4. Create POs representing:
  // PO 1: TechCore Ltd, IT Hardware, INR 495,600, Paid, Created in May 2025
  const po1 = new PurchaseOrder({
    poNumber: 'PO-202505-001',
    rfqId: rfq1._id,
    quotationId: q1._id,
    vendorId: v1._id,
    billTo: { companyName: 'VendorBridge Ltd', address: 'Bangalore' },
    vendorBilling: { companyName: 'TechCore Ltd', address: 'Mumbai', gstNumber: '29ABCDE1234F1Z5' },
    poDate: new Date('2025-05-15T10:00:00Z'),
    dueDate: new Date('2025-06-15T10:00:00Z'),
    items: [{ item: 'Laptops', quantity: 5, unit: 'pcs', unitPrice: 84000, itemTotal: 420000 }],
    subtotal: 420000,
    cgstRate: 9, sgstRate: 9,
    cgstAmount: 37800, sgstAmount: 37800,
    grandTotal: 495600,
    status: 'Paid'
  });
  po1.createdAt = new Date('2025-05-15T10:00:00Z');
  await po1.save();

  // PO 2: Infra Supplies, Furniture, INR 377,600, Pending Payment, Overdue, Created in May 2025
  // Overdue (due date is in the past relative to 2026/current system time)
  const po2 = new PurchaseOrder({
    poNumber: 'PO-202505-002',
    rfqId: rfq2._id,
    quotationId: q2._id,
    vendorId: v2._id,
    billTo: { companyName: 'VendorBridge Ltd', address: 'Bangalore' },
    vendorBilling: { companyName: 'Infra Supplies', address: 'Delhi', gstNumber: '29FGHIJ5678K2Z6' },
    poDate: new Date('2025-05-18T10:00:00Z'),
    dueDate: new Date('2025-06-18T10:00:00Z'), // Overdue now
    items: [{ item: 'Office Desks', quantity: 10, unit: 'pcs', unitPrice: 32000, itemTotal: 320000 }],
    subtotal: 320000,
    cgstRate: 9, sgstRate: 9,
    cgstAmount: 28800, sgstAmount: 28800,
    grandTotal: 377600,
    status: 'Pending Payment'
  });
  po2.createdAt = new Date('2025-05-18T10:00:00Z');
  await po2.save();

  // PO 3: TechCore Ltd, IT Hardware, INR 100,000, Pending Payment, Overdue, Created in May 2025
  const po3 = new PurchaseOrder({
    poNumber: 'PO-202505-003',
    rfqId: rfq1._id,
    quotationId: q1._id,
    vendorId: v1._id,
    billTo: { companyName: 'VendorBridge Ltd', address: 'Bangalore' },
    vendorBilling: { companyName: 'TechCore Ltd', address: 'Mumbai', gstNumber: '29ABCDE1234F1Z5' },
    poDate: new Date('2025-05-20T10:00:00Z'),
    dueDate: new Date('2025-06-20T10:00:00Z'), // Overdue now
    items: [{ item: 'Laptops', quantity: 1, unit: 'pcs', unitPrice: 84745, itemTotal: 84745 }],
    subtotal: 84745,
    cgstRate: 9, sgstRate: 9,
    cgstAmount: 7627, sgstAmount: 7627,
    grandTotal: 100000,
    status: 'Pending Payment'
  });
  po3.createdAt = new Date('2025-05-20T10:00:00Z');
  await po3.save();

  console.log('✓ Seeding complete.');
  return {
    vendor1Id: v1._id,
    vendor2Id: v2._id
  };
}

async function runReportsTest() {
  console.log('=== STARTING REPORTS & ANALYTICS TEST SUITE ===\n');

  await seedReportsDatabase();

  let managerToken = '';
  let vendorToken = '';

  // 1. Logins
  console.log('\n1. Logging in users...');
  
  // Register Manager (if not exist)
  await makeRequest('POST', '/api/auth/register', {
    username: 'manager1',
    firstName: 'Alice',
    lastName: 'Manager',
    email: 'manager1@example.com',
    phone: '+919999922222',
    role: 'Manager',
    country: 'India',
    additionalInfo: 'Approves POs',
    password: 'ManagerPassword123'
  });

  const loginManager = await makeRequest('POST', '/api/auth/login', {
    username: 'manager1',
    password: 'ManagerPassword123'
  });
  managerToken = loginManager.body.token;
  console.log('✓ Logged in as Manager.');

  const loginVendor = await makeRequest('POST', '/api/auth/login', {
    username: 'vendor1',
    password: 'VendorPassword123'
  });
  vendorToken = loginVendor.body.token;
  console.log('✓ Logged in as Vendor.');

  // 2. Fetch reports summary for May 2025
  console.log('\n2. Fetching Reports Summary for May 2025...');
  const summaryRes = await makeRequest('GET', '/api/reports/summary?month=5&year=2025', null, managerToken);
  
  if (summaryRes.statusCode === 200) {
    console.log('✓ Reports Summary retrieved successfully.');
    const data = summaryRes.body.data;
    
    // Check cards
    console.log('  --- Analytics Cards Validation ---');
    console.log(`    Total Spend:      ${data.cards.totalSpend} (Expected: 973200)`);
    console.log(`    Active Vendors:   ${data.cards.activeVendors} (Expected: >= 2)`);
    console.log(`    PO Fulfillment:   ${data.cards.poFulfillment} (Expected: 33%)`);
    console.log(`    Overdue Invoices: ${data.cards.overdueInvoices} (Expected: 2)`);

    const spendOk = data.cards.totalSpend === 973200;
    const fulfilledOk = data.cards.poFulfillment === '33%';
    const overdueOk = data.cards.overdueInvoices >= 2;

    if (spendOk && fulfilledOk && overdueOk) {
      console.log('✓ Cards calculations verified successfully.');
    } else {
      console.error('✗ Cards calculations mismatch!');
      process.exit(1);
    }

    // Check spend by category
    console.log('  --- Spend by Category Validation ---');
    console.log(`    Categories: ${JSON.stringify(data.spendByCategory)}`);
    const itSpend = data.spendByCategory.find(c => c.category === 'IT Hardware');
    const furnSpend = data.spendByCategory.find(c => c.category === 'Furniture');
    if (itSpend && itSpend.totalSpend === 595600 && furnSpend && furnSpend.totalSpend === 377600) {
      console.log('✓ Spend by Category grouping verified successfully.');
    } else {
      console.error('✗ Spend by Category groupings mismatch!');
      process.exit(1);
    }

    // Check top vendors
    console.log('  --- Top Vendors Leaderboard ---');
    console.log(`    Leaderboard: ${JSON.stringify(data.topVendors)}`);
    if (data.topVendors.length >= 2 && data.topVendors[0].spend >= data.topVendors[1].spend) {
      console.log('✓ Top Vendors sorting and aggregation verified successfully.');
    } else {
      console.error('✗ Top Vendors leaderboard mismatch!');
      process.exit(1);
    }

    // Check monthly trend
    console.log('  --- Monthly Trend (Last 6 Months) ---');
    console.log(`    Trend data: ${JSON.stringify(data.monthlyTrend)}`);
    const currentMonthTrend = data.monthlyTrend[data.monthlyTrend.length - 1];
    if (currentMonthTrend.label === 'May' && currentMonthTrend.spend === 973200) {
      console.log('✓ Monthly spending trend mapping verified successfully.');
    } else {
      console.error('✗ Monthly spending trend mismatch!');
      process.exit(1);
    }

  } else {
    console.error('✗ Failed to retrieve reports summary:', summaryRes.statusCode, summaryRes.body);
    process.exit(1);
  }

  // 3. Test Export reports to CSV
  console.log('\n3. Testing CSV Reports Export...');
  const exportRes = await makeRequest('GET', '/api/reports/export', null, managerToken);
  if (exportRes.statusCode === 200) {
    const contentType = exportRes.headers['content-type'];
    const contentDisposition = exportRes.headers['content-disposition'];
    console.log(`✓ Received Export response. Content-Type: ${contentType}`);
    console.log(`  Content-Disposition: ${contentDisposition}`);
    
    if (contentType.includes('text/csv') && contentDisposition.includes('attachment; filename=procurement_report.csv')) {
      console.log('✓ Export headers verified.');
      
      const csvData = exportRes.body;
      console.log('  --- CSV Header and Rows Sample ---');
      const lines = csvData.split('\n');
      console.log(`    Header: ${lines[0]}`);
      console.log(`    Row 1:  ${lines[1]}`);
      
      if (lines[0].includes('PO Number') && lines[1].includes('PO-202505-')) {
        console.log('✓ CSV payload format and record seeding verified successfully.');
      } else {
        console.error('✗ CSV payload format incorrect!');
        process.exit(1);
      }
    } else {
      console.error('✗ Export headers mismatch!');
      process.exit(1);
    }
  } else {
    console.error('✗ Export request failed:', exportRes.statusCode, exportRes.body);
    process.exit(1);
  }

  // 4. Verify role restriction: Vendor is blocked
  console.log('\n4. Verifying Vendor reports block...');
  const vendorSummaryRes = await makeRequest('GET', '/api/reports/summary', null, vendorToken);
  if (vendorSummaryRes.statusCode === 403) {
    console.log('✓ Vendor correctly blocked with 403 Forbidden.');
    console.log(`  Message: "${vendorSummaryRes.body.message}"`);
  } else {
    console.error('✗ System allowed Vendor to access reports (expected 403):', vendorSummaryRes.statusCode, vendorSummaryRes.body);
    process.exit(1);
  }

  console.log('\n=== ALL REPORTS & ANALYTICS TESTS PASSED SUCCESSFULLY! ===');
  process.exit(0);
}

runReportsTest().catch(console.error);
