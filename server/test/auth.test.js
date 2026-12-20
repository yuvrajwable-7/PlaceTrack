const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { randomBytes, randomInt } = require('node:crypto');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { mkdtemp, rm } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const app = require('../app');
const User = require('../models/User');

const secret = randomBytes(32).toString('hex');
const credentials = { email: 'student@example.test', password: 'local-test-only' };
const signup = { ...credentials, name: ' Student ', email: ' Student@Example.test ' };
let directory, mongo, server, base;

before(async () => {
  // Never read .env or use the application database.
  process.env.JWT_SECRET = secret;
  directory = await mkdtemp(join(tmpdir(), 'placetrack-'));
  const port = randomInt(30000, 49000);
  mongo = spawn('mongod', [
    '--dbpath', directory, '--bind_ip', '127.0.0.1', '--port', String(port),
  ], { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] });
  await new Promise((resolve, reject) => {
    mongo.once('error', reject);
    mongo.once('exit', code => reject(new Error('mongod exited with code ' + code)));
    let log = '';
    mongo.stdout.on('data', chunk => {
      log = (log + chunk).slice(-8192);
      if (log.includes('Waiting for connections')) resolve();
    });
  });
  await mongoose.connect('mongodb://127.0.0.1:' + port + '/placetrack_test');
  await User.init();
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = 'http://127.0.0.1:' + server.address().port + '/api/';
}, { timeout: 30000 });

after(async () => {
  server?.close();
  await mongoose.disconnect();
  if (mongo?.pid && mongo.exitCode === null && mongo.signalCode === null) {
    const exited = once(mongo, 'exit');
    mongo.kill();
    await exited;
  }
  if (directory) await rm(directory, { recursive: true, maxRetries: 3 });
});

async function request(path, status, body, token, method) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = 'Bearer ' + token;
  const response = await fetch(base + path, {
    method: method || (body === undefined ? 'GET' : 'POST'),
    headers,
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
  const text = await response.text();
  assert.ok(!/"password(?:Hash)?"\s*:|\$2[aby]\$/i.test(text) &&
    !text.includes(credentials.password), 'Unexpected credential exposure');
  assert.equal(response.status, status);
  const data = JSON.parse(text);
  if (status >= 400) assert.deepEqual(Object.keys(data), ['error']);
  return data;
}

test('health works without a JWT secret and auth fails closed', async () => {
  delete process.env.JWT_SECRET;
  try {
    assert.equal((await request('health', 200)).database, 'connected');
    await request('auth/register', 503, signup);
  } finally {
    process.env.JWT_SECRET = secret;
  }
});

test('registration rejects invalid fields and malformed JSON', async () => {
  await request('auth/register', 400, '{');
  await request('auth/register', 400, {});
  for (const body of [{ name: ' ' }, { email: 'bad' }, { password: 'short' },
    { password: '😀'.repeat(19) }, { password: 12345678 }]) {
    await request('auth/register', 400, { ...signup, ...body });
  }
});

test('login rejects missing fields, objects and invalid emails', async () => {
  await request('auth/login', 400, {});
  for (const body of [{ email: { $ne: null } }, { email: 'bad' }, { password: [] }]) {
    await request('auth/login', 400, { ...credentials, ...body });
  }
});

test('registration stores bcrypt, hides hashes and rejects duplicate emails', async () => {
  const { user } = await request('auth/register', 201, signup);
  assert.deepEqual(user, { id: user.id, email: credentials.email, name: 'Student' });
  assert.equal((await User.findById(user.id)).passwordHash, undefined);
  const saved = await User.findById(user.id).select('+passwordHash');
  assert.ok(await bcrypt.compare(credentials.password, saved.passwordHash));
  assert.equal(saved.toJSON().passwordHash, undefined);
  assert.equal(saved.toObject().passwordHash, undefined);
  saved.passwordHash = 'plaintext';
  await assert.rejects(saved.validate(), e => !!e.errors.passwordHash);
  await request('auth/register', 409, { ...signup, ...credentials });
  assert.equal(await User.countDocuments(), 1);
});

test('wrong password and unknown email return the same error', async () => {
  const wrong = await request('auth/login', 401, { ...credentials, password: 'wrong-password' });
  const unknown = await request('auth/login', 401, { ...credentials, email: 'other@example.test' });
  assert.deepEqual(wrong, unknown);
});

test('login issues a one-hour token and profile returns the matching user', async () => {
  const { token, user } = await request('auth/login', 200, credentials);
  const claims = jwt.verify(token, secret);
  assert.equal(claims.exp - claims.iat, 3600);
  assert.equal(claims.sub, user.id);
  assert.deepEqual(Object.keys(claims).sort(), ['exp', 'iat', 'sub']);
  assert.deepEqual(await request('auth/profile', 200, undefined, token), { user });
});

test('profile rejects missing, malformed, expired and wrongly signed tokens', async () => {
  const sub = (await User.findOne()).id;
  for (const token of [undefined, 'broken', jwt.sign({ sub }, secret, { expiresIn: -1 }),
    jwt.sign({ sub }, randomBytes(32), { expiresIn: 60 })]) {
    await request('auth/profile', 401, undefined, token);
  }
});

// Exercise the protected routes in the same temporary database as the auth tests.
const job = { company: 'Example', position: 'Developer' };

test('all five application routes require authentication', async () => {
  const path = 'applications/' + new mongoose.Types.ObjectId();
  await request('applications', 401, job);
  await request('applications', 401);
  await request(path, 401);
  await request(path, 401, job, undefined, 'PUT');
  await request(path, 401, undefined, undefined, 'DELETE');
});

test('owner can create, list, read, update and delete an application', async () => {
  const { token, user } = await request('auth/login', 200, credentials);
  const body = {
    ...job, appliedAt: '2028-02-29', deadline: '2028-03-12',
    applicationLink: 'https://example.test/jobs/1',
  };
  const { application } = await request('applications', 201, body, token);
  assert.equal(application.userId, user.id);
  assert.equal(application.status, 'Applied');
  const path = 'applications/' + application._id;
  const list = await request('applications', 200, undefined, token);
  assert.deepEqual(list.applications, [application]);
  const changes = {
    status: 'Interview', notes: 'Round one', assessmentDate: null,
    interviewDate: '2028-03-10T09:00:00.000Z',
  };
  const updated = await request(path, 200, changes, token, 'PUT');
  assert.equal(updated.application.company, job.company);
  assert.equal(updated.application.status, changes.status);
  assert.equal(updated.application.interviewDate, changes.interviewDate);
  assert.deepEqual(await request(path, 200, undefined, token), updated);
  await request(path, 200, undefined, token, 'DELETE');
  await request(path, 404, undefined, token);
  assert.deepEqual(await request('applications', 200, undefined, token), { applications: [] });
});

test('invalid IDs, fields, dates, links and ownership changes are rejected', async () => {
  const { token, user } = await request('auth/login', 200, credentials);
  const invalid = 'applications/bad-id';
  await request(invalid, 400, undefined, token);
  await request(invalid, 400, job, token, 'PUT');
  await request(invalid, 400, undefined, token, 'DELETE');
  await request('applications', 400, { company: job.company }, token);
  await request('applications', 400, { position: job.position }, token);
  const created = await request('applications', 201, job, token);
  const path = 'applications/' + created.application._id;
  await request(path, 400, {}, token, 'PUT');
  for (const fields of [
    { company: ' ' }, { position: 42 }, { status: 'Unknown' }, { notes: {} },
    { appliedAt: '2027-02-29' }, { deadline: 'bad' }, { interviewDate: false },
    { assessmentDate: '2027-13-01' }, { applicationLink: 'ftp://example.test' },
    { applicationLink: 'bad' }, { userId: user.id }, { _id: user.id }, { $set: job },
  ]) {
    await request('applications', 400, { ...job, ...fields }, token);
    await request(path, 400, fields, token, 'PUT');
  }
  assert.deepEqual(await request(path, 200, undefined, token), created);
  await request(path, 200, undefined, token, 'DELETE');
});

test('a second user cannot list, read, change or delete the first user’s application', async () => {
  const first = await request('auth/login', 200, credentials);
  const other = { ...credentials, email: 'second@example.test' };
  await request('auth/register', 201, { ...other, name: 'Second' });
  const second = await request('auth/login', 200, other);
  const created = await request('applications', 201, job, first.token);
  const own = await request('applications', 201, job, second.token);
  const path = 'applications/' + created.application._id;
  const list = await request('applications', 200, undefined, second.token);
  assert.deepEqual(list.applications, [own.application]);
  await request(path, 404, undefined, second.token);
  await request(path, 404, { status: 'Rejected' }, second.token, 'PUT');
  await request(path, 404, undefined, second.token, 'DELETE');
  await request(path, 400, { userId: second.user.id }, first.token, 'PUT');
  assert.deepEqual(await request(path, 200, undefined, first.token), created);
  await request(path, 200, undefined, first.token, 'DELETE');
  await request('applications/' + own.application._id, 200, undefined, second.token, 'DELETE');
});

test('application search, sorting and dashboard', async (t) => {
  async function registerUser(email) {
    const login = { ...credentials, email };
    await request('auth/register', 201, { ...login, name: 'Student' });
    const { token } = await request('auth/login', 200, login);
    return token;
  }

  const owner = await registerUser('owner@example.test');
  const other = await registerUser('other@example.test');
  const statsPath = 'applications/stats';
  const now = Date.now();
  function inHours(hours) {
    return new Date(now + hours * 3600000).toISOString();
  }

  await t.test('stats require authentication and start at zero', async () => {
    await request(statsPath, 401);
    const { stats } = await request(statsPath, 200, undefined, owner);
    assert.deepEqual(stats, {
      total: 0, applied: 0, assessment: 0, interview: 0, selected: 0, rejected: 0,
      upcomingDeadlines: 0,
    });
  });

  const jobs = [
    { company: 'North Labs', position: 'C++ Engineer', deadline: inHours(167) },
    { company: 'West', position: 'North Analyst', status: 'Interview', deadline: inHours(4) },
    { company: 'East', status: 'Assessment', deadline: inHours(169) },
    { company: 'South', status: 'Rejected', deadline: inHours(-1) },
    { company: 'Central', status: 'Selected' },
    { company: 'West Labs', deadline: null },
  ];
  for (const fields of jobs) {
    await request('applications', 201, { ...job, ...fields }, owner);
  }
  await request('applications', 201, { ...job, company: 'North Private', deadline: inHours(1) }, other);

  async function companies(query, token = owner) {
    const { applications } = await request('applications?' + query, 200, undefined, token);
    return applications.map(application => application.company);
  }

  await t.test('search matches company or position ignoring case and treats punctuation literally', async () => {
    assert.deepEqual(await companies('search=nOrTh'), ['West', 'North Labs']);
    assert.deepEqual(await companies('search=C%2B%2B'), ['North Labs']);
    assert.deepEqual(await companies('search=.*'), []);
    assert.deepEqual(await companies('search=%5B'), []);
  });

  await t.test('status works alone and together with search and sort', async () => {
    assert.deepEqual(await companies('status=Applied'), ['West Labs', 'North Labs']);
    assert.deepEqual(await companies('search=north&status=Interview'), ['West']);
    assert.deepEqual(await companies('search=labs&status=Applied&sort=deadline'), ['North Labs', 'West Labs']);
    assert.deepEqual(await companies('search=north&status=Selected'), []);
  });

  await t.test('newest and nearest upcoming deadline orders retain every record', async () => {
    const newest = jobs.map(item => item.company).reverse();
    assert.deepEqual(await companies(''), newest);
    assert.deepEqual(await companies('sort=newest'), newest);
    assert.deepEqual(await companies('sort=deadline'),
      ['West', 'North Labs', 'East', 'West Labs', 'Central', 'South']);
  });

  await t.test('invalid, repeated and unsupported query parameters return 400', async () => {
    for (const query of [
      'search=', 'search=%20', 'search=%00', 'search=' + 'a'.repeat(101),
      'status=Unknown', 'sort=oldest', 'userId=other', 'status[$ne]=Applied',
      'search=a&search=b', 'status=Applied&status=Selected', 'sort=newest&sort=deadline',
    ]) {
      await request('applications?' + query, 400, undefined, owner);
    }
  });

  await t.test('search and seven-day statistics stay separate for both users', async () => {
    assert.deepEqual(await companies('search=north&status=Applied', other), ['North Private']);
    assert.deepEqual(await companies('search=north&status=Applied'), ['North Labs']);
    const first = await request(statsPath, 200, undefined, owner);
    const second = await request(statsPath, 200, undefined, other);
    assert.deepEqual(first.stats, {
      total: 6, applied: 2, assessment: 1, interview: 1, selected: 1, rejected: 1,
      upcomingDeadlines: 2,
    });
    assert.deepEqual(second.stats, {
      total: 1, applied: 1, assessment: 0, interview: 0, selected: 0, rejected: 0,
      upcomingDeadlines: 1,
    });
  });
});
