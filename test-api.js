const axios = require('axios');

const BASE_URL = 'http://localhost:5000/api';

async function runVerification() {
  const randomSuffix = Math.floor(Math.random() * 10000);
  const testEmail = `test_${randomSuffix}@example.com`;
  const testPassword = 'password123';
  const firstName = 'Jane';
  const lastName = 'Doe';
  const headline = 'Software Engineer at TechSphere';

  console.log(`🚀 Starting verification using test email: ${testEmail}`);

  try {
    // 1. Register User
    console.log('1. Registering user...');
    const registerRes = await axios.post(`${BASE_URL}/auth/register`, {
      email: testEmail,
      password: testPassword,
      first_name: firstName,
      last_name: lastName,
      headline: headline
    });
    console.log('✅ User registered successfully. Response:', JSON.stringify(registerRes.data.user));

    const token = registerRes.data.token;

    // 2. Login User
    console.log('2. Logging in...');
    const loginRes = await axios.post(`${BASE_URL}/auth/login`, {
      email: testEmail,
      password: testPassword
    });
    console.log('✅ User logged in successfully.');

    // 3. Create Post
    console.log('3. Creating a test post...');
    const createPostRes = await axios.post(`${BASE_URL}/posts`, {
      content: 'Hello, TechSphere! Connecting to Neon database was successful.',
      visibility: 'public'
    }, {
      headers: {
        'Authorization': `Bearer ${token}`
      }
    });
    console.log('✅ Post created successfully. Response:', JSON.stringify(createPostRes.data));

    // 4. Retrieve Feed
    console.log('4. Retrieving feed...');
    const feedRes = await axios.get(`${BASE_URL}/posts`, {
      headers: {
        'Authorization': `Bearer ${token}`
      }
    });
    console.log(`✅ Feed retrieved. Number of posts: ${feedRes.data.length}`);
    console.log('Feed sample:', JSON.stringify(feedRes.data[0]));

    console.log('\n🎉 ALL VERIFICATION CHECKS PASSED SUCCESSFULLY!');
    process.exit(0);
  } catch (err) {
    console.error('❌ Verification failed:', err.response ? err.response.data : err.message);
    process.exit(1);
  }
}

runVerification();
