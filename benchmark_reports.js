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

async function run() {
  console.log('Starting Reports & Analytics Benchmark Setup...');

  let token = '';

  // 1. Log in as Manager to get token
  try {
    const loginResult = await makePostRequest(`${BASE_URL}/api/auth/login`, {
      username: 'manager1',
      password: 'ManagerPassword123'
    });
    
    if (loginResult.statusCode === 200) {
      token = loginResult.body.token;
      console.log('✓ Logged in successfully as Manager.');
    } else {
      console.error('✗ Login failed:', loginResult.body);
      process.exit(1);
    }
  } catch (err) {
    console.error('✗ Server connection failed. Make sure the server is running on port 5000.', err.message);
    process.exit(1);
  }

  // 2. Load-test GET /api/reports/summary
  console.log('\n==================================================');
  console.log(`Running 5-second load test on Reports Summary API...`);
  console.log(`GET /api/reports/summary?month=5&year=2025`);
  console.log('==================================================');

  const result = await autocannon({
    url: `${BASE_URL}/api/reports/summary?month=5&year=2025`,
    method: 'GET',
    connections: 50, // 50 concurrent connections
    duration: 5,     // 5 seconds
    headers: {
      'Authorization': `Bearer ${token}`
    }
  });

  console.log(`Reports Summary API Throughput: ${result.requests.average.toFixed(2)} req/sec`);
  console.log(`Average Latency: ${result.latency.average} ms`);
  console.log(`Max Latency: ${result.latency.max} ms`);
}

run().catch(console.error);
