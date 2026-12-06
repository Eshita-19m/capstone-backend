const User = require('../models/User');
const asyncHandler = require('../utils/asyncHandler');
const generateToken = require('../utils/generateToken');

const userPayload = (u) => ({
  id: u._id,
  name: u.name,
  email: u.email,
  role: u.role,
  avatar: u.avatar,
  wishlist: (u.wishlist || []).map((id) => id.toString()),
});

// POST /api/auth/register
exports.register = asyncHandler(async (req, res) => {
  const { name, email, password } = req.body;
  if (await User.findOne({ email })) {
    return res.status(409).json({ message: 'An account with this email already exists' });
  }
  // role is never taken from the request body, so nobody can self-assign admin
  const user = await User.create({ name, email, password });
  res.status(201).json({ token: generateToken(user), user: userPayload(user) });
});

// POST /api/auth/login
exports.login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const user = await User.findOne({ email }).select('+password');
  if (!user || !(await user.comparePassword(password))) {
    return res.status(401).json({ message: 'Invalid email or password' });
  }
  res.json({ token: generateToken(user), user: userPayload(user) });
});

// GET /api/auth/me
exports.me = asyncHandler(async (req, res) => {
  res.json({ user: userPayload(req.user) });
});

// POST /api/auth/logout  (JWT is stateless: the client deletes the token)
exports.logout = (req, res) => {
  res.json({ message: 'Logged out successfully' });
};
