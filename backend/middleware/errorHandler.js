function errorHandler(err, _req, res, _next) {
  if (err && err.name === 'MulterError') {
    return res.status(400).json({ success: false, message: `Upload error: ${err.message}` });
  }
  if (err && err.message && err.message.includes('Only JPEG, PNG, and WEBP')) {
    return res.status(400).json({ success: false, message: err.message });
  }
  if (err && err.name === 'ValidationError') {
    return res.status(400).json({ success: false, message: err.message });
  }
  if (err && err.code === 11000) {
    return res.status(409).json({ success: false, message: 'Duplicate record conflict.' });
  }
  const status = err.statusCode || 500;
  const message = status >= 500 ? 'Internal server error' : err.message;
  if (status >= 500) {
    console.error('[CivicFix Error]', err);
  }
  return res.status(status).json({ success: false, message });
}

module.exports = { errorHandler };
