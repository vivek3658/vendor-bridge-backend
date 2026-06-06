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

async function seedDatabase(publishedRfqNumber = null) {
  console.log('Seeding database with vendor ratings and RFQ assignments...');
  await mongoose.connect(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/vendorbridge');

  const User = require('./src/models/User');
  const RFQ = require('./src/models/RFQ');
  const Quotation = require('./src/models/Quotation');

  // 1. Clean up old quotations for this RFQ to ensure clean test runs
  let rfq;
  if (publishedRfqNumber) {
    rfq = await RFQ.findOne({ rfqNumber: publishedRfqNumber });
  } else {
    rfq = await RFQ.findOne({ status: 'Published' }).sort({ createdAt: -1 });
  }

  if (!rfq) {
    console.error('Published RFQ not found.');
    process.exit(1);
  }
  await Quotation.deleteMany({ rfqId: rfq._id });

  // 2. Register/update vendor1
  let v1 = await User.findOne({ username: 'vendor1' });
  if (!v1) {
    v1 = await User.create({
      username: 'vendor1',
      firstName: 'Abc',
      lastName: 'Suppliers',
      email: 'vendor1@example.com',
      phone: '+919999888877',
      role: 'Vendor',
      country: 'India',
      additionalInfo: 'Initial profile info.',
      password: 'VendorPassword123',
      rating: 4.5
    });
  } else {
    v1.rating = 4.5;
    await v1.save();
  }
  
  // Register/update vendor2
  let v2 = await User.findOne({ username: 'vendor2' });
  if (!v2) {
    v2 = await User.create({
      username: 'vendor2',
      firstName: 'Widgets',
      lastName: 'Direct',
      email: 'vendor2@example.com',
      phone: '+918888777766',
      role: 'Vendor',
      country: 'India',
      additionalInfo: 'Secondary supplier.',
      password: 'Vendor2Password123',
      rating: 4.8
    });
  } else {
    v2.rating = 4.8;
    await v2.save();
  }

  // Register/update vendor3 (unassignedvendor)
  let v3 = await User.findOne({ username: 'unassignedvendor' });
  if (!v3) {
    v3 = await User.create({
      username: 'unassignedvendor',
      firstName: 'Uninvited',
      lastName: 'Supplier',
      email: 'uninvited@example.com',
      phone: '+911234512345',
      role: 'Vendor',
      country: 'India',
      additionalInfo: 'Not assigned to RFQs.',
      password: 'UninvitedPassword123',
      rating: 3.5
    });
  } else {
    v3.rating = 3.5;
    await v3.save();
  }

  // 3. Assign all 3 vendors to the published RFQ
  rfq.assignedVendors = [v1._id, v2._id, v3._id];
  await rfq.save();

  console.log('✓ Seeding complete. Vendors and ratings updated in DB.');
  await mongoose.disconnect();
  return { rfqId: rfq._id };
}

async function runComparisonTest() {
  console.log('=== STARTING QUOTATION COMPARISON TEST SUITE ===\n');

  // Dynamically locate the latest published RFQ, seed ratings and get ObjectId
  const { rfqId } = await seedDatabase();

  let officerToken = '';
  let v1Token = '';
  let v2Token = '';
  let v3Token = '';

  // 1. Logins
  const loginOfficer = await makeRequest('POST', '/api/auth/login', { username: 'officer1', password: 'OfficerPassword123' });
  officerToken = loginOfficer.body.token;

  const loginV1 = await makeRequest('POST', '/api/auth/login', { username: 'vendor1', password: 'VendorPassword123' });
  v1Token = loginV1.body.token;

  // Registering/logging in vendor2
  const loginV2 = await makeRequest('POST', '/api/auth/login', { username: 'vendor2', password: 'Vendor2Password123' });
  v2Token = loginV2.body.token;

  const loginV3 = await makeRequest('POST', '/api/auth/login', { username: 'unassignedvendor', password: 'UninvitedPassword123' });
  v3Token = loginV3.body.token;

  // 2. Submit Quotations for all 3 Vendors
  console.log('\nSubmitting Quotation 1 (Vendor 1)...');
  const bid1 = await makeRequest('POST', '/api/quotations', {
    rfqId,
    items: [
      { item: 'ThinkPad Laptops', unitPrice: 50000, deliveryDays: 7 },
      { item: 'Type-C USB Hubs', unitPrice: 1500, deliveryDays: 5 }
    ],
    taxRate: 18,
    shippingCost: 1500,
    notes: 'Net 30 days terms.'
  }, v1Token);
  console.log(`✓ Bid 1: ${bid1.body.data.quotationNumber}. Total: ${bid1.body.data.totalAmount}`);

  console.log('\nSubmitting Quotation 2 (Vendor 2)...');
  const bid2 = await makeRequest('POST', '/api/quotations', {
    rfqId,
    items: [
      { item: 'ThinkPad Laptops', unitPrice: 53000, deliveryDays: 5 },
      { item: 'Type-C USB Hubs', unitPrice: 1400, deliveryDays: 4 }
    ],
    taxRate: 18,
    shippingCost: 2560,
    notes: 'Payment net 60 days terms.'
  }, v2Token);
  console.log(`✓ Bid 2: ${bid2.body.data.quotationNumber}. Total: ${bid2.body.data.totalAmount}`);

  console.log('\nSubmitting Quotation 3 (Vendor 3)...');
  const bid3 = await makeRequest('POST', '/api/quotations', {
    rfqId,
    items: [
      { item: 'ThinkPad Laptops', unitPrice: 60000, deliveryDays: 10 },
      { item: 'Type-C USB Hubs', unitPrice: 2000, deliveryDays: 8 }
    ],
    taxRate: 18,
    shippingCost: 0,
    notes: 'Cash on delivery.'
  }, v3Token);
  console.log(`✓ Bid 3: ${bid3.body.data.quotationNumber}. Total: ${bid3.body.data.totalAmount}`);

  // 3. Request comparison API (Procurement Officer)
  console.log('\nQuerying comparison endpoint GET /api/quotations/compare/:rfqId?page=1&limit=2...');
  const compareRes = await makeRequest('GET', `/api/quotations/compare/${rfqId}?page=1&limit=2`, null, officerToken);
  
  if (compareRes.statusCode === 200) {
    const list = compareRes.body.data;
    console.log(`✓ Comparison successful. Found total ${compareRes.body.pagination.totalResults} bids.`);
    console.log(`  Page 1 Bids received: ${list.length}`);
    
    list.forEach((bid, idx) => {
      console.log(`\n[Rank ${idx+1}] Vendor: ${bid.vendor.companyName} (${bid.quotationNumber})`);
      console.log(`  Net Price:      ${bid.totalAmount}`);
      console.log(`  Delivery Days:  ${bid.overallDeliveryDays}`);
      console.log(`  Payment Terms:  ${bid.paymentTerms}`);
      console.log(`  -- Score breakdown (Out of 100) --`);
      console.log(`    Price Score:    ${bid.scores.priceScore} / 40`);
      console.log(`    Rating Score:   ${bid.scores.ratingScore} / 20`);
      console.log(`    Delivery Score: ${bid.scores.deliveryScore} / 20`);
      console.log(`    Payment Score:  ${bid.scores.paymentScore} / 20`);
      console.log(`    TOTAL SCORE:    ${bid.scores.totalScore} / 100`);
    });
  } else {
    console.error('✗ Comparison failed:', compareRes.body);
    process.exit(1);
  }

  // 4. Verify Pagination: Page 2 query
  console.log('\nQuerying comparison Page 2 (limit=2)...');
  const page2Res = await makeRequest('GET', `/api/quotations/compare/${rfqId}?page=2&limit=2`, null, officerToken);
  if (page2Res.statusCode === 200 && page2Res.body.data.length === 1) {
    console.log('✓ Pagination verified. Page 2 correctly returned the remaining 1 bid.');
    console.log(`  Rank 3 Vendor: ${page2Res.body.data[0].vendor.companyName} (${page2Res.body.data[0].scores.totalScore} pts)`);
  } else {
    console.error('✗ Pagination check failed:', page2Res.statusCode, page2Res.body);
    process.exit(1);
  }

  // 5. Verify Vendors are blocked from the comparison API
  console.log('\nTesting comparison route block for Vendors...');
  const blockCheck = await makeRequest('GET', `/api/quotations/compare/${rfqId}`, null, v1Token);
  if (blockCheck.statusCode === 403) {
    console.log('✓ Security Check: Vendor correctly blocked with 403 Forbidden.');
    console.log(`  Message: "${blockCheck.body.message}"`);
  } else {
    console.error('✗ Security Failure: Vendor was allowed to access comparison (expected 403):', blockCheck.statusCode);
    process.exit(1);
  }

  console.log('\n=== ALL COMPARISON TEST CASES PASSED SUCCESSFULLY! ===');
}

runComparisonTest().catch(console.error);
