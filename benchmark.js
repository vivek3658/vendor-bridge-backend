const autocannon = require('autocannon');
const http = require('http');

const PORT = process.env.PORT || 5000;
const BASE_URL = `http://localhost:${PORT}`;

// Helper function to make an HTTP POST request (works on all Node versions)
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
  console.log('Starting Benchmark Setup...');

  // 1. Register a user to ensure they exist for the login test
  const testUser = {
    username: 'benchmarkuser',
    firstName: 'Benchmark',
    lastName: 'User',
    email: 'benchmark@example.com',
    phone: '+919999999999',
    role: 'Procurement Officer',
    country: 'India',
    additionalInfo: 'Load testing user.',
    password: 'Password123',
  };

  try {
    console.log(`Registering test user at ${BASE_URL}/api/auth/register...`);
    const regResult = await makePostRequest(`${BASE_URL}/api/auth/register`, testUser);
    
    if (regResult.statusCode === 201 || regResult.statusCode === 409) {
      console.log('✓ Test user ready (either newly registered or already exists).');
    } else {
      console.error('✗ Failed to prepare test user:', regResult.body);
      process.exit(1);
    }
  } catch (error) {
    console.error('✗ Connection to server failed. Please ensure the server is running on port 5000 before running the benchmark.', error.message);
    process.exit(1);
  }

  // 2. Load-test Login API (Bcrypt is CPU-intensive, which is the main bottleneck here)
  console.log('\n==================================================');
  console.log('Running 5-second load test on Login API (POST /api/auth/login)...');
  console.log('==================================================');
  
  const loginResult = await autocannon({
    url: `${BASE_URL}/api/auth/login`,
    method: 'POST',
    connections: 50, // 50 concurrent connections
    duration: 5,     // 5 seconds
    headers: {
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      username: 'benchmarkuser',
      password: 'Password123',
    }),
  });
  
  console.log(`Login API Throughput: ${loginResult.requests.average.toFixed(2)} req/sec`);
  console.log(`Average Latency: ${loginResult.latency.average} ms`);
  console.log(`Max Latency: ${loginResult.latency.max} ms`);

  // 3. Load-test User Image API (Reads from DB and generates/streams SVG, optimized with Cache-Control)
  console.log('\n==================================================');
  console.log('Running 5-second load test on User Image API (GET /api/auth/user-image/benchmarkuser)...');
  console.log('==================================================');

  const imageResult = await autocannon({
    url: `${BASE_URL}/api/auth/user-image/benchmarkuser`,
    method: 'GET',
    connections: 50,
    duration: 5,
  });

  console.log(`User Image API Throughput: ${imageResult.requests.average.toFixed(2)} req/sec`);
  console.log(`Average Latency: ${imageResult.latency.average} ms`);
  console.log(`Max Latency: ${imageResult.latency.max} ms`);
}

run().catch(console.error);
