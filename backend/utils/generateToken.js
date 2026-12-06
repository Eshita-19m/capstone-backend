const jwt = require('jsonwebtoken');

// Token carries id, role and name so Socket.IO and middleware can use them without a DB hit
module.exports = (user) =>
  jwt.sign({ id: user._id, role: user.role, name: user.name }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  });
