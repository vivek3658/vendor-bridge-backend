const http = require('http');

const PORT = process.env.PORT || 5000;
const BASE_URL = `http://localhost:${PORT}`;

// HTTP request helper supporting GET, POST, PUT, with headers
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
          parsedBody = body; // return raw text if not JSON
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

async function testSuite() {
  console.log('=== STARTING VENDOR MANAGEMENT & PROFILE EDIT TEST SUITE ===\n');

  let adminToken = '';
  let vendor1Token = '';
  let newlyCreatedVendorId = '';

  // 1. Register Admin User
  console.log('1. Registering an Admin User...');
  const adminReg = await makeRequest('POST', '/api/auth/register', {
    username: 'adminuser',
    firstName: 'System',
    lastName: 'Administrator',
    email: 'admin@vendorbridge.com',
    phone: '+1111111111',
    role: 'Admin',
    country: 'USA',
    additionalInfo: 'Main Administrator.',
    password: 'AdminPassword123'
  });
  
  if (adminReg.statusCode === 201 || adminReg.statusCode === 409) {
    console.log('✓ Admin user ready.');
  } else {
    console.error('✗ Admin registration failed:', adminReg.body);
    process.exit(1);
  }

  // 2. Login as Admin
  console.log('\n2. Logging in as Admin...');
  const adminLog = await makeRequest('POST', '/api/auth/login', {
    username: 'adminuser',
    password: 'AdminPassword123'
  });

  if (adminLog.statusCode === 200) {
    adminToken = adminLog.body.token;
    console.log('✓ Admin logged in successfully.');
  } else {
    console.error('✗ Admin login failed:', adminLog.body);
    process.exit(1);
  }

  // 3. Register a regular Vendor user
  console.log('\n3. Registering Vendor 1...');
  const vendor1Reg = await makeRequest('POST', '/api/auth/register', {
    username: 'vendor1',
    firstName: 'Abc',
    lastName: 'Suppliers',
    email: 'vendor1@example.com',
    phone: '+919999888877',
    role: 'Vendor',
    country: 'India',
    additionalInfo: 'Initial profile info.',
    password: 'VendorPassword123'
  });

  if (vendor1Reg.statusCode === 201 || vendor1Reg.statusCode === 409) {
    console.log('✓ Vendor 1 user ready.');
  } else {
    console.error('✗ Vendor 1 registration failed:', vendor1Reg.body);
    process.exit(1);
  }

  // 4. Login as Vendor 1
  console.log('\n4. Logging in as Vendor 1...');
  const vendor1Log = await makeRequest('POST', '/api/auth/login', {
    username: 'vendor1',
    password: 'VendorPassword123'
  });

  if (vendor1Log.statusCode === 200) {
    vendor1Token = vendor1Log.body.token;
    console.log('✓ Vendor 1 logged in successfully.');
  } else {
    console.error('✗ Vendor 1 login failed:', vendor1Log.body);
    process.exit(1);
  }

  // 5. Vendor 1 Edits Profile (Add Category and GST)
  console.log('\n5. Testing Profile Update (Edit Category & GST Number)...');
  const updateProfileRes = await makeRequest('PUT', '/api/auth/profile', {
    firstName: 'Abc Updated',
    gstNumber: '29AAAAA1111A1Z1',
    category: 'Logistics'
  }, vendor1Token);

  if (updateProfileRes.statusCode === 200 && updateProfileRes.body.data.gstNumber === '29AAAAA1111A1Z1') {
    console.log('✓ Profile updated successfully with Category and GST.');
  } else {
    console.error('✗ Profile update failed:', updateProfileRes.body);
    process.exit(1);
  }

  // 6. Admin Adds a New Vendor
  console.log('\n6. Admin creating a new Vendor (newvendor)...');
  const createVendorRes = await makeRequest('POST', '/api/vendors', {
    username: 'newvendor',
    firstName: 'Xyz',
    lastName: 'Logistics',
    email: 'newvendor@example.com',
    phone: '+917777777777',
    country: 'India',
    additionalInfo: 'Admin added vendor.',
    gstNumber: '36BBBBB2222B2Z2',
    category: 'Logistics',
    password: 'NewVendorPassword123',
    status: 'Active'
  }, adminToken);

  if (createVendorRes.statusCode === 201) {
    newlyCreatedVendorId = createVendorRes.body.data._id;
    console.log(`✓ Admin successfully created new vendor. ID: ${newlyCreatedVendorId}`);
  } else if (createVendorRes.statusCode === 409) {
    // Already created in a prior run; let's fetch to get ID
    console.log('✓ Vendor already exists, fetching existing vendor...');
    const searchRes = await makeRequest('GET', '/api/vendors?name=Xyz', null, adminToken);
    newlyCreatedVendorId = searchRes.body.data[0]._id;
    console.log(`✓ Fetched existing vendor. ID: ${newlyCreatedVendorId}`);
  } else {
    console.error('✗ Admin failed to create vendor:', createVendorRes.body);
    process.exit(1);
  }

  // 7. Admin Searches for Vendors (Filter test)
  console.log('\n7. Admin searching vendors by category="Logistics"...');
  const searchCatRes = await makeRequest('GET', '/api/vendors?category=Logistics&page=1&limit=5', null, adminToken);
  if (searchCatRes.statusCode === 200 && searchCatRes.body.count > 0) {
    console.log(`✓ Search successful. Found ${searchCatRes.body.count} vendor(s) in category Logistics.`);
    console.log(`  Pagination info: Page ${searchCatRes.body.pagination.page}/${searchCatRes.body.pagination.totalPages}, TotalResults: ${searchCatRes.body.pagination.totalResults}`);
  } else {
    console.error('✗ Search failed:', searchCatRes.body);
    process.exit(1);
  }

  // 8. Admin searches for Vendors by GST No
  console.log('\n8. Admin searching vendors by gstNo="36BBBBB2222B2Z2"...');
  const searchGstRes = await makeRequest('GET', '/api/vendors?gstNo=36BBBBB2222B2Z2', null, adminToken);
  if (searchGstRes.statusCode === 200 && searchGstRes.body.count > 0) {
    console.log(`✓ Search by GST successful. Found: ${searchGstRes.body.data[0].username}`);
  } else {
    console.error('✗ Search by GST failed:', searchGstRes.body);
    process.exit(1);
  }

  // 9. Admin Blocks the Newly Created Vendor
  console.log(`\n9. Admin blocking vendor with ID ${newlyCreatedVendorId}...`);
  const blockRes = await makeRequest('PUT', `/api/vendors/${newlyCreatedVendorId}/status`, {
    status: 'Blocked'
  }, adminToken);

  if (blockRes.statusCode === 200 && blockRes.body.data.status === 'Blocked') {
    console.log('✓ Vendor blocked successfully.');
  } else {
    console.error('✗ Blocking vendor failed:', blockRes.body);
    process.exit(1);
  }

  // 10. Verify Blocked Vendor cannot Login
  console.log('\n10. Testing login as Blocked Vendor...');
  const blockedLoginRes = await makeRequest('POST', '/api/auth/login', {
    username: 'newvendor',
    password: 'NewVendorPassword123'
  });

  if (blockedLoginRes.statusCode === 403) {
    console.log('✓ Login rejected with 403 Forbidden. Correct behavior.');
    console.log(`  Response message: "${blockedLoginRes.body.message}"`);
  } else {
    console.error('✗ Login was not blocked (expected 403):', blockedLoginRes.statusCode, blockedLoginRes.body);
    process.exit(1);
  }

  // 11. Admin Unblocks Vendor to restore initial status
  console.log(`\n11. Restoring vendor status to Active...`);
  const unblockRes = await makeRequest('PUT', `/api/vendors/${newlyCreatedVendorId}/status`, {
    status: 'Active'
  }, adminToken);
  
  if (unblockRes.statusCode === 200 && unblockRes.body.data.status === 'Active') {
    console.log('✓ Vendor unblocked (restored to Active).');
  } else {
    console.error('✗ Restoring status failed:', unblockRes.body);
    process.exit(1);
  }

  console.log('\n=== ALL TESTS PASSED SUCCESSFULLY! ===');
}

testSuite().catch(console.error);
