const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');

function publicUser(user) {
  return { id: user.id, name: user.name, email: user.email };
}

function readCredentials(body) {
  if (typeof body?.email !== 'string' || typeof body.password !== 'string') return null;
  const email = body.email.trim().toLowerCase();
  const { password } = body;
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
  if (!password.trim() || Buffer.byteLength(password) > 72) return null;
  return { email, password };
}

async function register(req, res) {
  const credentials = readCredentials(req.body);
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  if (!credentials || !name || name.length > 100 || [...credentials.password].length < 8) {
    return res.status(400).json({
      error: 'Provide a name (1–100 characters), valid email and password (at least 8 characters, at most 72 bytes).',
    });
  }

  const { email, password } = credentials;
  const passwordHash = await bcrypt.hash(password, 12);
  // The unique email index also covers simultaneous registration requests.
  const user = await User.create({ name, email, passwordHash });
  return res.status(201).json({ user: publicUser(user) });
}

async function login(req, res) {
  const credentials = readCredentials(req.body);
  if (!credentials) {
    return res.status(400).json({ error: 'Provide a valid email and password.' });
  }

  const { email, password } = credentials;
  const user = await User.findOne({ email }).select('+passwordHash');
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    return res.status(401).json({ error: 'Invalid email or password.' });
  }

  const token = jwt.sign({}, process.env.JWT_SECRET, {
    algorithm: 'HS256',
    subject: user.id,
    expiresIn: '1h',
  });
  return res.json({ token, user: publicUser(user) });
}

function profile(req, res) {
  return res.json({ user: publicUser(req.user) });
}

module.exports = { register, login, profile };
