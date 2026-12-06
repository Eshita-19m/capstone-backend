const express = require('express');
const { body } = require('express-validator');
const passport = require('../config/passport');
const validate = require('../middleware/validate');
const { protect } = require('../middleware/auth');
const { authLimiter } = require('../middleware/security');
const generateToken = require('../utils/generateToken');
const { register, login, me, logout } = require('../controllers/authController');

const router = express.Router();
const CLIENT_URL = () => process.env.CLIENT_URL || 'http://localhost:5173';

router.post(
  '/register',
  authLimiter,
  [
    body('name').trim().isLength({ min: 2, max: 60 }).withMessage('Name must be between 2 and 60 characters'),
    body('email').isEmail().withMessage('Enter a valid email').normalizeEmail(),
    body('password').isLength({ min: 6, max: 128 }).withMessage('Password must be at least 6 characters'),
  ],
  validate,
  register
);

router.post(
  '/login',
  authLimiter,
  [
    body('email').isEmail().withMessage('Enter a valid email').normalizeEmail(),
    body('password').notEmpty().withMessage('Password is required'),
  ],
  validate,
  login
);

router.get('/me', protect, me);
router.post('/logout', protect, logout);

// ---- GitHub OAuth ----
router.get('/github', (req, res, next) => {
  if (!process.env.GITHUB_CLIENT_ID) return res.status(503).json({ message: 'GitHub login is not configured' });
  passport.authenticate('github', { session: false, scope: ['user:email'] })(req, res, next);
});

router.get(
  '/github/callback',
  (req, res, next) =>
    passport.authenticate('github', { session: false, failureRedirect: `${CLIENT_URL()}/login?error=github` })(req, res, next),
  (req, res) => {
    // Hand the JWT to the React app, which stores it and loads the user
    res.redirect(`${CLIENT_URL()}/oauth-success?token=${generateToken(req.user)}`);
  }
);

module.exports = router;
