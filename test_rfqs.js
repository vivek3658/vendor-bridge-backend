const http = require('http');

const PORT = process.env.PORT || 5000;
const BASE_URL = `http://localhost:${PORT}`;

// Standard JSON request helper
function makeJsonRequest(method, path, data = null, token = null) {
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

// Multipart request helper to simulate form-data uploads programmatically
function makeMultipartRequest(path, fields, files = [], token = null) {
  return new Promise((resolve, reject) => {
    const boundary = '----WebKitFormBoundary' + Math.random().toString(36).substring(2);
    const parts = [];

    // Add string fields
    for (const [key, value] of Object.entries(fields)) {
      parts.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${key}"\r\n\r\n${value}\r\n`));
    }

    // Add buffer files
    for (const file of files) {
      parts.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${file.fieldname}"; filename="${file.filename}"\r\nContent-Type: ${file.contentType}\r\n\r\n`));
      parts.push(file.content);
      parts.push(Buffer.from('\r\n'));
    }

    parts.push(Buffer.from(`--${boundary}--\r\n`));
    const payload = Buffer.concat(parts);

    const parsedUrl = new URL(`${BASE_URL}${path}`);
    const options = {
      hostname: parsedUrl.hostname,
      port: parsedUrl.port,
      path: parsedUrl.pathname,
      method: 'POST',
      headers: {
        'Content-Type': `multipart/form-data; boundary=${boundary}`,
        'Content-Length': payload.length,
      }
    };

    if (token) {
      options.headers['Authorization'] = `Bearer ${token}`;
    }

    const req = http.request(options, (res) => {
      let body = '';
      res.on('data', (chunk) => (body += chunk));
      res.on('end', () => {
        let parsed = null;
        try {
          parsed = body ? JSON.parse(body) : null;
        } catch (e) {
          parsed = body;
        }
        resolve({
          statusCode: res.statusCode,
          body: parsed
        });
      });
    });

    req.on('error', (err) => reject(err));
    req.write(payload);
    req.end();
  });
}

async function runRfqTest() {
  console.log('=== STARTING RFQ CREATION & WORKFLOW TEST SUITE ===\n');

  let officerToken = '';
  let vendorToken = '';

  // 1. Register a Procurement Officer
  console.log('1. Registering Procurement Officer...');
  const regOfficer = await makeJsonRequest('POST', '/api/auth/register', {
    username: 'officer1',
    firstName: 'Alice',
    lastName: 'Buyer',
    email: 'alice.buyer@vendorbridge.com',
    phone: '+1222222222',
    role: 'Procurement Officer',
    country: 'USA',
    additionalInfo: 'Lead Buyer.',
    password: 'OfficerPassword123'
  });

  if (regOfficer.statusCode === 201 || regOfficer.statusCode === 409) {
    console.log('✓ Procurement Officer ready.');
  } else {
    console.error('✗ Registration failed:', regOfficer.body);
    process.exit(1);
  }

  // 2. Login as Procurement Officer
  console.log('\n2. Logging in as Procurement Officer...');
  const loginOfficer = await makeJsonRequest('POST', '/api/auth/login', {
    username: 'officer1',
    password: 'OfficerPassword123'
  });

  if (loginOfficer.statusCode === 200) {
    officerToken = loginOfficer.body.token;
    console.log('✓ Procurement Officer logged in.');
  } else {
    console.error('✗ Login failed:', loginOfficer.body);
    process.exit(1);
  }

  // 3. Login as our existing Vendor (vendor1) to test retrieve access
  console.log('\n3. Logging in as Vendor (vendor1)...');
  const loginVendor = await makeJsonRequest('POST', '/api/auth/login', {
    username: 'vendor1',
    password: 'VendorPassword123'
  });

  if (loginVendor.statusCode === 200) {
    vendorToken = loginVendor.body.token;
    console.log('✓ Vendor logged in.');
  } else {
    console.error('✗ Vendor login failed. Please ensure test_vendors.js was run first.', loginVendor.body);
    process.exit(1);
  }

  // 4. Test Deadline Validation (Date in the past)
  console.log('\n4. Testing past deadline validation...');
  const pastDeadline = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(); // 1 day ago
  const invalidRfq = await makeMultipartRequest('/api/rfqs', {
    title: 'Invalid Past RFQ',
    deadline: pastDeadline,
    items: JSON.stringify([{ item: 'Paper', quantity: 10, unit: 'reams' }]),
    status: 'Draft'
  }, [], officerToken);

  if (invalidRfq.statusCode === 400) {
    console.log('✓ Correctly rejected with 400 Bad Request.');
    console.log(`  Validation message: "${invalidRfq.body.message}"`);
  } else {
    console.error('✗ System accepted past date (expected 400):', invalidRfq.statusCode, invalidRfq.body);
    process.exit(1);
  }

  // 5. Create RFQ as Draft
  console.log('\n5. Creating a Draft RFQ...');
  const futureDeadline = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString(); // 10 days in future
  const draftRfq = await makeMultipartRequest('/api/rfqs', {
    title: 'Stationery Draft RFQ',
    category: 'Office Supplies',
    deadline: futureDeadline,
    description: 'Internal draft specs; not shared yet.',
    items: JSON.stringify([
      { item: 'A4 Printing Sheets', quantity: 50, unit: 'boxes' },
      { item: 'Red/Blue Ink Pens', quantity: 200, unit: 'pcs' }
    ]),
    assignedVendors: JSON.stringify(['vendor1']),
    status: 'Draft'
  }, [], officerToken);

  if (draftRfq.statusCode === 201 && draftRfq.body.data.status === 'Draft') {
    console.log(`✓ Draft RFQ created successfully. Number: ${draftRfq.body.data.rfqNumber}`);
  } else {
    console.error('✗ Failed to create Draft RFQ:', draftRfq.body);
    process.exit(1);
  }

  // 6. Create RFQ as Published (With Mock Attachments & Email Invitation Trigger)
  console.log('\n6. Creating and Publishing RFQ (with mock PDF/Image attachments)...');
  const mockAttachments = [
    {
      fieldname: 'attachments',
      filename: 'specification_doc.pdf',
      contentType: 'application/pdf',
      content: Buffer.from('%PDF-1.4 mock pdf structure details')
    },
    {
      fieldname: 'attachments',
      filename: 'hardware_layout.png',
      contentType: 'image/png',
      content: Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]) // mock png signature
    }
  ];

  const publishRfq = await makeMultipartRequest('/api/rfqs', {
    title: 'Hardware Upgrade Published RFQ',
    category: 'IT Hardware',
    deadline: futureDeadline,
    description: 'Bulk supply request for technical team.',
    items: JSON.stringify([
      { item: 'ThinkPad Laptops', quantity: 5, unit: 'pcs' },
      { item: 'Type-C USB Hubs', quantity: 12, unit: 'pcs' }
    ]),
    assignedVendors: JSON.stringify(['vendor1']),
    status: 'Published'
  }, mockAttachments, officerToken);

  if (publishRfq.statusCode === 201 && publishRfq.body.data.status === 'Published') {
    console.log(`✓ Published RFQ created successfully. Number: ${publishRfq.body.data.rfqNumber}`);
    console.log(`  Attachments saved: ${JSON.stringify(publishRfq.body.data.attachments)}`);
  } else {
    console.error('✗ Failed to create Published RFQ:', publishRfq.body);
    process.exit(1);
  }

  // 7. Verify List visibility: Procurement Officer (Sees both Draft and Published)
  console.log('\n7. Procurement Officer fetching RFQs...');
  const officerList = await makeJsonRequest('GET', '/api/rfqs', null, officerToken);
  if (officerList.statusCode === 200 && officerList.body.count >= 2) {
    console.log(`✓ Fetch successful. Officer sees ${officerList.body.count} RFQs (includes drafts).`);
  } else {
    console.error('✗ Officer retrieval failed:', officerList.body);
    process.exit(1);
  }

  // 8. Verify List visibility: Vendor (Only sees Published RFQs they are assigned to)
  console.log('\n8. Vendor (vendor1) fetching RFQs...');
  const vendorList = await makeJsonRequest('GET', '/api/rfqs', null, vendorToken);
  if (vendorList.statusCode === 200) {
    const hasDraft = vendorList.body.data.some(rfq => rfq.status === 'Draft');
    console.log(`✓ Fetch successful. Vendor sees ${vendorList.body.count} RFQ(s).`);
    if (hasDraft) {
      console.error('✗ Security Failure: Vendor is seeing Draft RFQs!');
      process.exit(1);
    } else {
      console.log('✓ Security Check: Vendor cannot see Draft RFQs. Correct behavior.');
    }
  } else {
    console.error('✗ Vendor retrieval failed:', vendorList.body);
    process.exit(1);
  }

  console.log('\n=== ALL RFQ MODULE TESTS PASSED SUCCESSFULLY! ===');
}

runRfqTest().catch(console.error);
