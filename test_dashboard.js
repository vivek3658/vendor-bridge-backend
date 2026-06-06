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

async function runDashboardTests() {
  console.log('=== STARTING DASHBOARD OVERVIEW INTEGRATION TESTS ===\n');

  let officerToken = '';
  let vendor1Token = '';
  let vendor2Token = '';

  // 1. Logins
  console.log('1. Logging in test users...');
  
  // Login Officer (officer1)
  const officerLogin = await makeRequest('POST', '/api/auth/login', {
    username: 'officer1',
    password: 'OfficerPassword123'
  });
  if (officerLogin.statusCode === 200) {
    officerToken = officerLogin.body.token;
    console.log('✓ Logged in as Procurement Officer.');
  } else {
    console.error('✗ Officer login failed:', officerLogin.body);
    process.exit(1);
  }

  // Login Vendor 1 (vendor1)
  const v1Login = await makeRequest('POST', '/api/auth/login', {
    username: 'vendor1',
    password: 'VendorPassword123'
  });
  if (v1Login.statusCode === 200) {
    vendor1Token = v1Login.body.token;
    console.log('✓ Logged in as Vendor 1 (TechCore Ltd).');
  } else {
    console.error('✗ Vendor 1 login failed:', v1Login.body);
    process.exit(1);
  }

  // Login Vendor 2 (vendor2)
  const v2Login = await makeRequest('POST', '/api/auth/login', {
    username: 'vendor2',
    password: 'Vendor2Password123'
  });
  if (v2Login.statusCode === 200) {
    vendor2Token = v2Login.body.token;
    console.log('✓ Logged in as Vendor 2 (Infra Supplies).');
  } else {
    console.error('✗ Vendor 2 login failed:', v2Login.body);
    process.exit(1);
  }

  // 2. Fetch Dashboard Overview as Procurement Officer (sees global view)
  console.log('\n2. Fetching Dashboard Overview as Procurement Officer...');
  const officerDashboard = await makeRequest('GET', '/api/dashboard/overview', null, officerToken);
  
  if (officerDashboard.statusCode === 200) {
    console.log('✓ Retrieved dashboard successfully.');
    const data = officerDashboard.body.data;
    
    console.log(`  Welcome Message: "${data.welcomeMessage}"`);
    console.log(`  Active RFQs:     ${data.cards.activeRfqs}`);
    console.log(`  Pending Approvals: ${data.cards.pendingApprovals}`);
    console.log(`  POs Spend This Month: Raw=${data.cards.posThisMonth.raw}, Formatted="${data.cards.posThisMonth.formatted}"`);
    console.log(`  Overdue Invoices:  ${data.cards.overdueInvoices}`);
    console.log(`  Recent POs Count:  ${data.recentPurchaseOrders.length}`);
    console.log(`  Spending Trends (6 Months): ${JSON.stringify(data.spendingTrends)}`);

    // Assert structures
    if (
      typeof data.cards.activeRfqs === 'number' &&
      typeof data.cards.pendingApprovals === 'number' &&
      typeof data.cards.posThisMonth.raw === 'number' &&
      typeof data.cards.posThisMonth.formatted === 'string' &&
      typeof data.cards.overdueInvoices === 'number' &&
      Array.isArray(data.recentPurchaseOrders) &&
      Array.isArray(data.spendingTrends) &&
      data.spendingTrends.length === 6
    ) {
      console.log('✓ Dashboard payload structure is fully correct.');
    } else {
      console.error('✗ Dashboard payload structure mismatch!');
      process.exit(1);
    }
  } else {
    console.error('✗ Failed to fetch officer dashboard:', officerDashboard.statusCode, officerDashboard.body);
    process.exit(1);
  }

  // 3. Fetch Dashboard Overview as Vendor 1 (scoped view)
  console.log('\n3. Fetching Dashboard Overview as Vendor 1 (TechCore Ltd)...');
  const v1Dashboard = await makeRequest('GET', '/api/dashboard/overview', null, vendor1Token);
  
  if (v1Dashboard.statusCode === 200) {
    const data = v1Dashboard.body.data;
    console.log(`  Welcome Message: "${data.welcomeMessage}"`);
    console.log(`  Active RFQs (Assigned to Vendor 1): ${data.cards.activeRfqs}`);
    console.log(`  Pending Approvals (Vendor 1 bids):  ${data.cards.pendingApprovals}`);
    console.log(`  POs Spend This Month (Vendor 1):     Raw=${data.cards.posThisMonth.raw}, Formatted="${data.cards.posThisMonth.formatted}"`);
    console.log(`  Recent POs for Vendor 1:             ${data.recentPurchaseOrders.length}`);
    
    // Check scoping: Vendor 1 should see only their POs
    const notV1POs = data.recentPurchaseOrders.filter(po => po.vendor !== 'TechCore Ltd');
    if (notV1POs.length === 0) {
      console.log('✓ Scoping verified: Vendor 1 only sees their own POs.');
    } else {
      console.error('✗ Scoping failed: Vendor 1 sees POs from other vendors!', notV1POs);
      process.exit(1);
    }
  } else {
    console.error('✗ Failed to fetch Vendor 1 dashboard:', v1Dashboard.statusCode, v1Dashboard.body);
    process.exit(1);
  }

  // 4. Fetch Dashboard Overview as Vendor 2 (scoped view)
  console.log('\n4. Fetching Dashboard Overview as Vendor 2 (Infra Supplies)...');
  const v2Dashboard = await makeRequest('GET', '/api/dashboard/overview', null, vendor2Token);
  
  if (v2Dashboard.statusCode === 200) {
    const data = v2Dashboard.body.data;
    console.log(`  Welcome Message: "${data.welcomeMessage}"`);
    console.log(`  Active RFQs (Assigned to Vendor 2): ${data.cards.activeRfqs}`);
    console.log(`  POs Spend This Month (Vendor 2):     Raw=${data.cards.posThisMonth.raw}, Formatted="${data.cards.posThisMonth.formatted}"`);
    console.log(`  Recent POs for Vendor 2:             ${data.recentPurchaseOrders.length}`);
    
    // Check scoping: Vendor 2 should see only their POs
    const notV2POs = data.recentPurchaseOrders.filter(po => po.vendor !== 'Infra Supplies');
    if (notV2POs.length === 0) {
      console.log('✓ Scoping verified: Vendor 2 only sees their own POs.');
    } else {
      console.error('✗ Scoping failed: Vendor 2 sees POs from other vendors!', notV2POs);
      process.exit(1);
    }
  } else {
    console.error('✗ Failed to fetch Vendor 2 dashboard:', v2Dashboard.statusCode, v2Dashboard.body);
    process.exit(1);
  }

  console.log('\n=== ALL DASHBOARD OVERVIEW TESTS PASSED SUCCESSFULLY! ===');
  process.exit(0);
}

runDashboardTests().catch(console.error);
