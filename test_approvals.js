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

// Seeding function to establish starting DB state
async function seedDatabase() {
  console.log('Seeding database with testing vendors, officers, and RFQ assignments...');
  await mongoose.connect(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/vendorbridge');

  const User = require('./src/models/User');
  const RFQ = require('./src/models/RFQ');
  const Quotation = require('./src/models/Quotation');
  const PurchaseOrder = require('./src/models/PurchaseOrder');
  const ActivityLog = require('./src/models/ActivityLog');

  // Clear previous POs, Quotations, and ActivityLogs for testing
  await PurchaseOrder.deleteMany({});
  await ActivityLog.deleteMany({});
  
  // Find the latest published RFQ
  const rfq = await RFQ.findOne({ status: 'Published' }).sort({ createdAt: -1 });
  if (!rfq) {
    console.error('Published RFQ not found. Please run test_rfqs.js first.');
    process.exit(1);
  }
  
  await Quotation.deleteMany({ rfqId: rfq._id });

  // 1. Seed or update vendors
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
  }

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
  }

  // Assign them to RFQ
  rfq.assignedVendors = [v1._id, v2._id];
  await rfq.save();

  console.log('✓ Seeding complete.');
  return {
    rfqId: rfq._id,
    vendor1Id: v1._id,
    vendor2Id: v2._id
  };
}

async function runApprovalsTest() {
  console.log('=== STARTING QUOTATION APPROVAL & PURCHASE ORDER TEST SUITE ===\n');

  // Seed
  const { rfqId } = await seedDatabase();

  let officerToken = '';
  let managerToken = '';
  let v1Token = '';
  let v2Token = '';

  // 1. Logins & Registrations
  console.log('\n1. Setting up and logging in users...');
  
  // Register Procurement Officer (if not exist)
  await makeRequest('POST', '/api/auth/register', {
    username: 'officer1',
    firstName: 'John',
    lastName: 'Officer',
    email: 'officer1@example.com',
    phone: '+919999911111',
    role: 'Procurement Officer',
    country: 'India',
    additionalInfo: 'Handles IT RFQs',
    password: 'OfficerPassword123'
  });

  const loginOfficer = await makeRequest('POST', '/api/auth/login', {
    username: 'officer1',
    password: 'OfficerPassword123'
  });
  officerToken = loginOfficer.body.token;
  console.log('✓ Logged in as Procurement Officer.');

  // Register Manager (approver)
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

  const loginV1 = await makeRequest('POST', '/api/auth/login', {
    username: 'vendor1',
    password: 'VendorPassword123'
  });
  v1Token = loginV1.body.token;
  console.log('✓ Logged in as Vendor 1 (vendor1).');

  const loginV2 = await makeRequest('POST', '/api/auth/login', {
    username: 'vendor2',
    password: 'Vendor2Password123'
  });
  v2Token = loginV2.body.token;
  console.log('✓ Logged in as Vendor 2 (vendor2).');

  // 2. Update Vendor 1 profile (adding address and GST number)
  console.log('\n2. Updating Vendor 1 profile with structured address and GSTIN...');
  const updateProfileRes = await makeRequest('PUT', '/api/auth/profile', {
    country: 'India',
    gstNumber: '27AAAAA1111A1Z1',
    address: {
      street: '123 Vendor Lane, Andheri East',
      city: 'Mumbai',
      state: 'Maharashtra',
      zipCode: '400069'
    }
  }, v1Token);

  if (updateProfileRes.statusCode === 200) {
    const updated = updateProfileRes.body.data;
    console.log('✓ Profile updated successfully.');
    console.log(`  GST Number: ${updated.gstNumber}`);
    console.log(`  Address: ${JSON.stringify(updated.address)}`);
    if (updated.address.city === 'Mumbai' && updated.gstNumber === '27AAAAA1111A1Z1') {
      console.log('✓ Address and GST validation checks passed.');
    } else {
      console.error('✗ Profile update payload mismatch!');
      process.exit(1);
    }
  } else {
    console.error('✗ Profile update failed:', updateProfileRes.statusCode, updateProfileRes.body);
    process.exit(1);
  }

  // 3. Submit Quotation 1 (Vendor 1)
  console.log('\n3. Submitting Quotation 1 (Vendor 1)...');
  const submitQ1 = await makeRequest('POST', '/api/quotations', {
    rfqId,
    items: [
      { item: 'ThinkPad Laptops', unitPrice: 50000, deliveryDays: 7 },
      { item: 'Type-C USB Hubs', unitPrice: 1500, deliveryDays: 5 }
    ],
    taxRate: 18,
    shippingCost: 1500,
    notes: 'Net 45 Days payment terms. High quality stock.'
  }, v1Token);

  if (submitQ1.statusCode !== 201) {
    console.error('✗ Quotation 1 submission failed:', submitQ1.statusCode, submitQ1.body);
    process.exit(1);
  }
  const q1Id = submitQ1.body.data._id;
  const q1Num = submitQ1.body.data.quotationNumber;
  console.log(`✓ Bid 1 Submitted. ID: ${q1Id}, Number: ${q1Num}`);

  // 4. Submit Quotation 2 (Vendor 2)
  console.log('\n4. Submitting Quotation 2 (Vendor 2)...');
  const submitQ2 = await makeRequest('POST', '/api/quotations', {
    rfqId,
    items: [
      { item: 'ThinkPad Laptops', unitPrice: 52000, deliveryDays: 5 },
      { item: 'Type-C USB Hubs', unitPrice: 1600, deliveryDays: 3 }
    ],
    taxRate: 18,
    shippingCost: 2000,
    notes: 'Payment net 15 days upon receipt.'
  }, v2Token);

  if (submitQ2.statusCode !== 201) {
    console.error('✗ Quotation 2 submission failed:', submitQ2.statusCode, submitQ2.body);
    process.exit(1);
  }
  const q2Id = submitQ2.body.data._id;
  console.log(`✓ Bid 2 Submitted. ID: ${q2Id}`);

  // 5. Test Approval Restrictions (Procurement Officer should fail)
  console.log('\n5. Testing approval role restriction blocks (Officer)...');
  const officerApproveRes = await makeRequest('PUT', `/api/quotations/${q1Id}/approve`, null, officerToken);
  if (officerApproveRes.statusCode === 403) {
    console.log('✓ Officer correctly blocked with 403 Forbidden.');
    console.log(`  Message: "${officerApproveRes.body.message}"`);
  } else {
    console.error('✗ System allowed Officer to approve quotation (expected 403):', officerApproveRes.statusCode, officerApproveRes.body);
    process.exit(1);
  }

  // 5b. Approve Quotation 1 as Manager (should succeed)
  console.log('\n5b. Approving Quotation 1 as Manager...');
  const approveRes = await makeRequest('PUT', `/api/quotations/${q1Id}/approve`, null, managerToken);

  let poId = '';
  if (approveRes.statusCode === 200) {
    console.log('✓ Quotation approved successfully.');
    const data = approveRes.body.data;
    
    // Check quotation status
    console.log(`  Quotation status: ${data.quotation.status} (Expected: Approved)`);
    
    // Check created PO fields
    const po = data.purchaseOrder;
    poId = po._id;
    console.log(`  PO Number: ${po.poNumber}`);
    console.log(`  Bill To: ${po.billTo.companyName} - ${po.billTo.address}`);
    console.log(`  Vendor Billing: ${po.vendorBilling.companyName} - ${po.vendorBilling.address}`);
    console.log(`  Vendor GST: ${po.vendorBilling.gstNumber} (Expected: 27AAAAA1111A1Z1)`);
    console.log(`  PO Date: ${po.poDate}`);
    console.log(`  Due Date: ${po.dueDate}`);
    
    // Math verification
    // Subtotal = 268000
    // CGST Rate = 9%, SGST Rate = 9%
    // CGST Amount = 24120, SGST Amount = 24120 (total GST = 48240)
    // Shipping = 1500
    // Grand Total = 317740
    console.log('  --- PO Tax & Math Verification ---');
    console.log(`    Subtotal:     ${po.subtotal} (Expected: 268000)`);
    console.log(`    CGST Rate:    ${po.cgstRate}% (Expected: 9%)`);
    console.log(`    SGST Rate:    ${po.sgstRate}% (Expected: 9%)`);
    console.log(`    CGST Amount:  ${po.cgstAmount} (Expected: 24120)`);
    console.log(`    SGST Amount:  ${po.sgstAmount} (Expected: 24120)`);
    console.log(`    Grand Total:  ${po.grandTotal} (Expected: 317740)`);
    console.log(`    PO Status:    ${po.status} (Expected: Pending Payment)`);

    const mathOk = po.subtotal === 268000 && 
                   po.cgstRate === 9 && 
                   po.sgstRate === 9 && 
                   po.cgstAmount === 24120 && 
                   po.sgstAmount === 24120 && 
                   po.grandTotal === 317740;
    
    if (mathOk) {
      console.log('✓ Tax splitting and PO math verified successfully.');
    } else {
      console.error('✗ Tax splitting and PO math mismatch!');
      process.exit(1);
    }

    // Verify vendor address format contains country
    if (po.vendorBilling.address.includes('India')) {
      console.log('✓ Vendor address successfully format-constructed and contains Country.');
    } else {
      console.error('✗ Vendor address does not contain Country!');
      process.exit(1);
    }

    // Due date parsing verification (notes says "Net 45 Days", due date should be 45 days in future)
    const poDateVal = new Date(po.poDate);
    const dueDateVal = new Date(po.dueDate);
    const timeDiff = dueDateVal - poDateVal;
    const diffDays = Math.round(timeDiff / (1000 * 60 * 60 * 24));
    console.log(`    Parsed credit period: ${diffDays} days (Expected: 45)`);
    if (diffDays === 45) {
      console.log('✓ Due date credit term parsing verified successfully.');
    } else {
      console.error('✗ Due date credit term parsing mismatch!');
      process.exit(1);
    }
  } else {
    console.error('✗ Quotation approval failed:', approveRes.statusCode, approveRes.body);
    process.exit(1);
  }

  // 6. Verify competitor quotation was auto-rejected
  console.log('\n6. Checking competitor quotation auto-rejection...');
  const quotationsRes = await makeRequest('GET', `/api/quotations?rfqId=${rfqId}`, null, managerToken);
  const q2 = quotationsRes.body.data.find(q => q._id === q2Id);
  if (q2 && q2.status === 'Rejected') {
    console.log('✓ Competitor quotation was successfully auto-rejected.');
  } else {
    console.error('✗ Competitor quotation status not updated (expected Rejected):', q2 ? q2.status : 'Not found');
    process.exit(1);
  }

  // 7. Verify only one quotation can be approved for the RFQ
  console.log('\n7. Testing double approval block...');
  const doubleApproveRes = await makeRequest('PUT', `/api/quotations/${q2Id}/approve`, null, managerToken);
  if (doubleApproveRes.statusCode === 400) {
    console.log('✓ Double approval correctly blocked (400 Bad Request).');
    console.log(`  Message: "${doubleApproveRes.body.message}"`);
  } else {
    console.error('✗ System allowed duplicate approval on same RFQ:', doubleApproveRes.statusCode, doubleApproveRes.body);
    process.exit(1);
  }

  // 8. Test Role-Based PO Access (Vendor 1 sees their PO, Vendor 2 does not, Officer sees all)
  console.log('\n8. Verifying role-based Purchase Order visibility rules...');
  
  // Vendor 1 queries PO list
  const v1List = await makeRequest('GET', '/api/pos', null, v1Token);
  if (v1List.statusCode === 200 && v1List.body.count === 1) {
    console.log('✓ Vendor 1 sees their generated Purchase Order (Count: 1).');
  } else {
    console.error('✗ Vendor 1 PO list query failure:', v1List.statusCode, v1List.body);
    process.exit(1);
  }

  // Vendor 2 queries PO list
  const v2List = await makeRequest('GET', '/api/pos', null, v2Token);
  if (v2List.statusCode === 200 && v2List.body.count === 0) {
    console.log('✓ Vendor 2 sees 0 Purchase Orders in list (Correct, belongs to Vendor 1).');
  } else {
    console.error('✗ Vendor 2 PO list query leak/failure:', v2List.statusCode, v2List.body);
    process.exit(1);
  }

  // Vendor 2 tries to query PO 1 detail directly
  const v2POGet = await makeRequest('GET', `/api/pos/${poId}`, null, v2Token);
  if (v2POGet.statusCode === 403) {
    console.log('✓ Vendor 2 detail query blocked with 403 Forbidden (Correct).');
  } else {
    console.error('✗ Vendor 2 allowed to access Vendor 1 PO details:', v2POGet.statusCode, v2POGet.body);
    process.exit(1);
  }

  // Procurement Officer queries PO list
  const officerList = await makeRequest('GET', '/api/pos', null, officerToken);
  if (officerList.statusCode === 200 && officerList.body.count >= 1) {
    console.log(`✓ Officer successfully sees all Purchase Orders (Count: ${officerList.body.count}).`);
  } else {
    console.error('✗ Officer PO list query failure:', officerList.statusCode, officerList.body);
    process.exit(1);
  }

  // 9. Mark Purchase Order as Paid
  console.log('\n9. Testing payment transition: Mark as paid...');
  const payRes = await makeRequest('PUT', `/api/pos/${poId}/pay`, null, managerToken);
  if (payRes.statusCode === 200 && payRes.body.data.status === 'Paid') {
    console.log('✓ PO status updated to Paid successfully.');
  } else {
    console.error('✗ Failed to mark PO as paid:', payRes.statusCode, payRes.body);
    process.exit(1);
  }

  // Check PO status again via detail retrieval
  const finalCheck = await makeRequest('GET', `/api/pos/${poId}`, null, officerToken);
  if (finalCheck.statusCode === 200 && finalCheck.body.data.status === 'Paid') {
    console.log('✓ PO status is verified as Paid on subsequent retrieval.');
  } else {
    console.error('✗ Status update check failed:', finalCheck.statusCode, finalCheck.body);
    process.exit(1);
  }

  // 10. Check Activity Logs & Notifications
  console.log('\n10. Checking Activity Logs & Notifications...');
  
  // Manager fetches system audit logs
  const logsRes = await makeRequest('GET', '/api/activities', null, managerToken);
  if (logsRes.statusCode === 200 && logsRes.body.count > 0) {
    console.log(`✓ Manager successfully retrieved ${logsRes.body.count} system activity logs.`);
    
    // Verify some expected logs
    const actionTypes = logsRes.body.data.map(l => l.action);
    console.log(`  Logged Actions found: ${actionTypes.join(', ')}`);
    if (actionTypes.includes('QUOTATION_APPROVED') && actionTypes.includes('PO_GENERATED')) {
      console.log('✓ Expected audit log actions verified.');
    } else {
      console.error('✗ Missing expected audit log actions in timeline!');
      process.exit(1);
    }
  } else {
    console.error('✗ Failed to fetch system activity logs:', logsRes.statusCode, logsRes.body);
    process.exit(1);
  }

  // Vendor 1 fetches inbox notifications
  const v1NotifRes = await makeRequest('GET', '/api/notifications', null, v1Token);
  if (v1NotifRes.statusCode === 200 && v1NotifRes.body.count > 0) {
    console.log(`✓ Vendor 1 successfully fetched ${v1NotifRes.body.count} notifications.`);
    const approvalNotif = v1NotifRes.body.data.find(n => n.action === 'QUOTATION_APPROVED');
    
    if (approvalNotif) {
      console.log(`  Notification Message: "${approvalNotif.message}"`);
      console.log(`  Read Status: ${approvalNotif.isRead} (Expected: false)`);
      
      // Mark notification as read
      const readRes = await makeRequest('PUT', `/api/notifications/${approvalNotif._id}/read`, null, v1Token);
      if (readRes.statusCode === 200 && readRes.body.data.isRead === true) {
        console.log('✓ Successfully marked notification as read.');
      } else {
        console.error('✗ Failed to mark notification as read:', readRes.statusCode, readRes.body);
        process.exit(1);
      }
    } else {
      console.error('✗ Winning vendor did not receive a QUOTATION_APPROVED notification!');
      process.exit(1);
    }
  } else {
    console.error('✗ Failed to fetch vendor notifications:', v1NotifRes.statusCode, v1NotifRes.body);
    process.exit(1);
  }

  console.log('\n=== ALL QUOTATION APPROVAL & PURCHASE ORDER TESTS PASSED SUCCESSFULLY! ===');
  process.exit(0);
}

runApprovalsTest().catch(console.error);
