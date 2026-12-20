const jwt = require('jsonwebtoken');
const User = require('../models/User');

function requireSecret(req, res, next) {
  res.set('Cache-Control', 'no-store');
  if (Buffer.byteLength(process.env.JWT_SECRET?.trim() || '') < 32) {
    return res.status(503).json({ error: 'Authentication is not configured.' });
  }
  next();
}

async function authenticate(req, res, next) {
  const token = /^Bearer (\S+)$/i.exec(req.get('Authorization') || '')?.[1];
  const unauthorized = () => res.status(401).json({ error: 'Missing or invalid token.' });
  if (!token) return unauthorized();

  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
  } catch {
    return unauthorized();
  }
  if (!Number.isInteger(payload.exp) || typeof payload.sub !== 'string' ||
      !/^[a-f\d]{24}$/i.test(payload.sub)) {
    return unauthorized();
  }
  req.user = await User.findById(payload.sub);
  if (!req.user) return unauthorized();
  next();
}

module.exports = { requireSecret, authenticate };
