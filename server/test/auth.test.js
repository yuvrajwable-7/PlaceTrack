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

async function request(path, status, body, token) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = 'Bearer ' + token;
  const response = await fetch(base + path, {
    method: body === undefined ? 'GET' : 'POST',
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
