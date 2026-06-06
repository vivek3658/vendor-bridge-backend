const autocannon = require('autocannon');
const http = require('http');

const PORT = process.env.PORT || 5000;
const BASE_URL = `http://localhost:${PORT}`;

// Helper to make POST request
function makePostRequest(url, data) {
  return new Promise((resolve, reject) => {
    const parsedUrl = new URL(url);
    const postData = JSON.stringify(data);

    const options = {
      hostname: parsedUrl.hostname,
      port: parsedUrl.port,
      path: parsedUrl.pathname,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(postData),
      },
    };

    const req = http.request(options, (res) => {
      let body = '';
      res.on('data', (chunk) => (body += chunk));
      res.on('end', () => {
        resolve({
          statusCode: res.statusCode,
          body: body ? JSON.parse(body) : null,
        });
      });
    });

    req.on('error', (err) => reject(err));
    req.write(postData);
    req.end();
  });
}

// Helper to make GET request
function makeGetRequest(url, token) {
  return new Promise((resolve, reject) => {
    const parsedUrl = new URL(url);
    const options = {
      hostname: parsedUrl.hostname,
      port: parsedUrl.port,
      path: parsedUrl.pathname + parsedUrl.search,
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${token}`
      }
    };

    const req = http.request(options, (res) => {
      let body = '';
      res.on('data', (chunk) => (body += chunk));
      res.on('end', () => {
        resolve({
          statusCode: res.statusCode,
          body: body ? JSON.parse(body) : null,
        });
      });
    });

    req.on('error', (err) => reject(err));
    req.end();
  });
}

async function run() {
  console.log('Starting Quotation Benchmark Setup...');

  let token = '';
  let rfqId = '';

  // 1. Log in as Procurement Officer to get token
  try {
    const loginResult = await makePostRequest(`${BASE_URL}/api/auth/login`, {
      username: 'officer1',
      password: 'OfficerPassword123'
    });
    
    if (loginResult.statusCode === 200) {
      token = loginResult.body.token;
      console.log('✓ Logged in successfully as Procurement Officer.');
    } else {
      console.error('✗ Login failed:', loginResult.body);
      process.exit(1);
    }
  } catch (err) {
    console.error('✗ Server connection failed. Make sure the server is running on port 5000.', err.message);
    process.exit(1);
  }

  // 2. Fetch RFQs to get the published RFQ ID
  try {
    const rfqsRes = await makeGetRequest(`${BASE_URL}/api/rfqs`, token);
    const published = rfqsRes.body.data.find(r => r.status === 'Published');
    if (published) {
      rfqId = published._id;
      console.log(`✓ Located published RFQ ID: ${rfqId}`);
    } else {
      console.error('✗ No published RFQ found in DB. Run test_rfqs.js first.');
      process.exit(1);
    }
  } catch (err) {
    console.error('✗ Fetching RFQs failed:', err.message);
    process.exit(1);
  }

  // 3. Load-test GET /api/quotations/compare/:rfqId (Scoring matrix calculation + DB read)
  console.log('\n==================================================');
  console.log(`Running 5-second load test on Quotation Comparison API...`);
  console.log(`GET /api/quotations/compare/${rfqId}`);
  console.log('==================================================');

  const result = await autocannon({
    url: `${BASE_URL}/api/quotations/compare/${rfqId}`,
    method: 'GET',
    connections: 50, // 50 concurrent connections
    duration: 5,     // 5 seconds
    headers: {
      'Authorization': `Bearer ${token}`
    }
  });

  console.log(`Comparison API Throughput: ${result.requests.average.toFixed(2)} req/sec`);
  console.log(`Average Latency: ${result.latency.average} ms`);
  console.log(`Max Latency: ${result.latency.max} ms`);
}

run().catch(console.error);
