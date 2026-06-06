const http = require('http');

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

async function runQuotationTest() {
  console.log('=== STARTING QUOTATION SUBMISSION & VALIDATION TEST SUITE ===\n');

  let officerToken = '';
  let assignedVendorToken = '';
  let unassignedVendorToken = '';
  let draftRfqId = '';
  let publishedRfqId = '';

  // 1. Logins
  console.log('1. Logging in as Procurement Officer (officer1)...');
  const loginOfficer = await makeRequest('POST', '/api/auth/login', {
    username: 'officer1',
    password: 'OfficerPassword123'
  });
  if (loginOfficer.statusCode === 200) {
    officerToken = loginOfficer.body.token;
  } else {
    console.error('✗ Officer login failed. Ensure test_rfqs.js was run first.', loginOfficer.body);
    process.exit(1);
  }

  console.log('2. Logging in as Assigned Vendor (vendor1)...');
  const loginVendor = await makeRequest('POST', '/api/auth/login', {
    username: 'vendor1',
    password: 'VendorPassword123'
  });
  assignedVendorToken = loginVendor.body.token;

  // Register and login an Unassigned Vendor
  console.log('3. Preparing an Unassigned Vendor...');
  const regUnassigned = await makeRequest('POST', '/api/auth/register', {
    username: 'unassignedvendor',
    firstName: 'Uninvited',
    lastName: 'Supplier',
    email: 'uninvited@example.com',
    phone: '+911234512345',
    role: 'Vendor',
    country: 'India',
    additionalInfo: 'Not assigned to RFQs.',
    password: 'UninvitedPassword123'
  });
  
  const loginUnassigned = await makeRequest('POST', '/api/auth/login', {
    username: 'unassignedvendor',
    password: 'UninvitedPassword123'
  });
  unassignedVendorToken = loginUnassigned.body.token;

  // 4. Retrieve RFQs to get their DB ObjectIds dynamically
  console.log('\n4. Fetching RFQs list to locate drafts & published entries...');
  const rfqsRes = await makeRequest('GET', '/api/rfqs', null, officerToken);
  
  if (rfqsRes.statusCode === 200) {
    const draft = rfqsRes.body.data.find(r => r.status === 'Draft');
    const published = rfqsRes.body.data.find(r => r.status === 'Published');
    
    if (draft) draftRfqId = draft._id;
    if (published) publishedRfqId = published._id;

    console.log(`✓ Draft RFQ ID: ${draftRfqId}`);
    console.log(`✓ Published RFQ ID: ${publishedRfqId}`);
  } else {
    console.error('✗ Failed to fetch RFQs:', rfqsRes.body);
    process.exit(1);
  }

  if (!draftRfqId || !publishedRfqId) {
    console.error('✗ Test environment not ready: Draft/Published RFQ missing from DB.');
    process.exit(1);
  }

  // 5. Test Block: Unassigned Vendor trying to quote
  console.log('\n5. Testing uninvited vendor rejection...');
  const uninvitedBid = await makeRequest('POST', '/api/quotations', {
    rfqId: publishedRfqId,
    items: [{ item: 'ThinkPad Laptops', unitPrice: 50000, deliveryDays: 7 }],
    taxRate: 18,
    shippingCost: 1500
  }, unassignedVendorToken);

  if (uninvitedBid.statusCode === 403) {
    console.log('✓ Correctly rejected with 403 Forbidden.');
    console.log(`  Message: "${uninvitedBid.body.message}"`);
  } else {
    console.error('✗ System accepted uninvited vendor bid (expected 403):', uninvitedBid.statusCode, uninvitedBid.body);
    process.exit(1);
  }

  // 6. Test Block: Quote for a Draft RFQ
  console.log('\n6. Testing draft RFQ bid submission rejection...');
  const draftBid = await makeRequest('POST', '/api/quotations', {
    rfqId: draftRfqId,
    items: [{ item: 'A4 Printing Sheets', unitPrice: 200, deliveryDays: 3 }],
    taxRate: 18
  }, assignedVendorToken);

  if (draftBid.statusCode === 403) {
    console.log('✓ Correctly rejected with 403 Forbidden.');
    console.log(`  Message: "${draftBid.body.message}"`);
  } else {
    console.error('✗ System accepted bid on draft RFQ (expected 403):', draftBid.statusCode, draftBid.body);
    process.exit(1);
  }

  // 7. Valid Bid Submission & Pricing Math Verification
  console.log('\n7. Submitting valid quotation from invited Vendor...');
  // Items requested in published RFQ: ThinkPad Laptops (qty: 5) and Type-C USB Hubs (qty: 12)
  const validBid = await makeRequest('POST', '/api/quotations', {
    rfqId: publishedRfqId,
    items: [
      { item: 'ThinkPad Laptops', unitPrice: 50000, deliveryDays: 7 },
      { item: 'Type-C USB Hubs', unitPrice: 1500, deliveryDays: 5 }
    ],
    taxRate: 18,
    shippingCost: 1500,
    notes: 'Preferred supplier rates.'
  }, assignedVendorToken);

  if (validBid.statusCode === 201) {
    const data = validBid.body.data;
    console.log(`✓ Quotation submitted successfully. Number: ${data.quotationNumber}`);
    
    // Assert Server-Side Pricing Math
    // 5 * 50,000 = 250,000
    // 12 * 1,500 = 18,000
    // Subtotal (Gross) = 268,000
    // GST (taxAmount @ 18%) = 268,000 * 0.18 = 48,240
    // Shipping = 1,500
    // Net Total (totalAmount) = 268,000 + 48,240 + 1,500 = 317,740
    console.log('--- Math Verification ---');
    console.log(`  Reported Subtotal (Gross): ${data.subtotal} (Expected: 268000)`);
    console.log(`  Reported Tax (GST @ 18%):  ${data.taxAmount} (Expected: 48240)`);
    console.log(`  Reported Net Total:       ${data.totalAmount} (Expected: 317740)`);

    const mathOk = data.subtotal === 268000 && data.taxAmount === 48240 && data.totalAmount === 317740;
    if (mathOk) {
      console.log('✓ Server-side pricing math calculations verified.');
    } else {
      console.error('✗ Pricing math calculations mismatch!');
      process.exit(1);
    }
  } else {
    console.error('✗ Quotation submission failed:', validBid.body);
    process.exit(1);
  }

  // 8. Test Block: Duplicate Quotation submissions
  console.log('\n8. Testing duplicate bid submission blocking...');
  const duplicateBid = await makeRequest('POST', '/api/quotations', {
    rfqId: publishedRfqId,
    items: [
      { item: 'ThinkPad Laptops', unitPrice: 50000, deliveryDays: 7 },
      { item: 'Type-C USB Hubs', unitPrice: 1500, deliveryDays: 5 }
    ],
    taxRate: 18,
    shippingCost: 1500
  }, assignedVendorToken);

  if (duplicateBid.statusCode === 409) {
    console.log('✓ Correctly rejected with 409 Conflict.');
    console.log(`  Message: "${duplicateBid.body.message}"`);
  } else {
    console.error('✗ System accepted duplicate quotation (expected 409):', duplicateBid.statusCode, duplicateBid.body);
    process.exit(1);
  }

  // 9. Verify Role-Based Visibility (Vendors only see their own bids; Officers see all)
  console.log('\n9. Testing secure retrieval (bids visibility)...');
  
  // Unassigned vendor tries to search bids list
  const unassignedBidsList = await makeRequest('GET', '/api/quotations', null, unassignedVendorToken);
  // Should succeed but count must be 0 since they haven't submitted anything
  if (unassignedBidsList.statusCode === 200 && unassignedBidsList.body.count === 0) {
    console.log('✓ Unassigned vendor queries bids list and receives empty list (Correct).');
  } else {
    console.error('✗ Unassigned vendor list check failed:', unassignedBidsList.statusCode, unassignedBidsList.body);
    process.exit(1);
  }

  // Assigned vendor searches bids list
  const vendorBidsList = await makeRequest('GET', '/api/quotations', null, assignedVendorToken);
  if (vendorBidsList.statusCode === 200 && vendorBidsList.body.count === 1) {
    console.log('✓ Assigned vendor queries bids list and only sees their own bid.');
  } else {
    console.error('✗ Assigned vendor list check failed:', vendorBidsList.statusCode, vendorBidsList.body);
    process.exit(1);
  }

  // Procurement Officer searches bids list
  const officerBidsList = await makeRequest('GET', '/api/quotations', null, officerToken);
  if (officerBidsList.statusCode === 200 && officerBidsList.body.count >= 1) {
    console.log(`✓ Officer queries bids list and successfully views all bids (Count: ${officerBidsList.body.count}).`);
  } else {
    console.error('✗ Officer list check failed:', officerBidsList.statusCode, officerBidsList.body);
    process.exit(1);
  }

  console.log('\n=== ALL QUOTATION MODULE TESTS PASSED SUCCESSFULLY! ===');
}

runQuotationTest().catch(console.error);
