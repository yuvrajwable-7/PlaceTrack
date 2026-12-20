function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);

  if (err.code === 11000 && err.keyPattern?.email) {
    return res.status(409).json({ error: 'Email already registered.' });
  }
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Request body too large.' });
  }
  if (err.type === 'entity.parse.failed' || err.name === 'ValidationError') {
    return res.status(400).json({ error: 'Invalid request body.' });
  }
  if (err.status === 415) {
    return res.status(415).json({ error: 'Unsupported request encoding.' });
  }
  return res.status(500).json({ error: 'Internal server error.' });
}

module.exports = errorHandler;
