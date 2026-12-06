const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const mongoose = require('mongoose');

// Security HTTP headers
const securityHeaders = helmet({
  crossOriginResourcePolicy: { policy: 'cross-origin' },
});

// Rate limiters
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many requests, please try again in a few minutes' },
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many authentication attempts, please wait 15 minutes' },
});

const holdLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many seat hold updates, please slow down' },
});

// Recursively strip MongoDB operator keys ($...) and dotted keys from user input
function cleanValue(val) {
  if (typeof val === 'string') {
    return val.replace(/\0/g, '');
  }
  if (Array.isArray(val)) {
    return val.map(cleanValue);
  }
  if (val && typeof val === 'object') {
    const cleaned = {};
    for (const [key, v] of Object.entries(val)) {
      if (key.startsWith('$') || key.includes('.')) continue;
      cleaned[key] = cleanValue(v);
    }
    return cleaned;
  }
  return val;
}

const sanitizeInputs = (req, res, next) => {
  if (req.body && typeof req.body === 'object') req.body = cleanValue(req.body);
  if (req.query && typeof req.query === 'object') req.query = cleanValue(req.query);
  if (req.params && typeof req.params === 'object') req.params = cleanValue(req.params);
  next();
};

const validateObjectId = (...paramNames) => (req, res, next) => {
  const names = paramNames.length > 0 ? paramNames : ['id'];
  for (const name of names) {
    const val = req.params[name];
    if (val && !mongoose.Types.ObjectId.isValid(val)) {
      return res.status(400).json({ message: `Invalid ${name}` });
    }
  }
  next();
};

module.exports = {
  securityHeaders,
  apiLimiter,
  authLimiter,
  holdLimiter,
  sanitizeInputs,
  validateObjectId,
};
