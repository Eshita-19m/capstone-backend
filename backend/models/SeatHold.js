const mongoose = require('mongoose');

const seatHoldSchema = new mongoose.Schema(
  {
    show: { type: mongoose.Schema.Types.ObjectId, ref: 'Show', required: true },
    seat: { type: String, required: true, trim: true, uppercase: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true }
);

// Guarantees at most one hold per (show, seat) at the DB level
seatHoldSchema.index({ show: 1, seat: 1 }, { unique: true });
// TTL index cleans up expired holds automatically in MongoDB
seatHoldSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
seatHoldSchema.index({ show: 1, user: 1 });

module.exports = mongoose.model('SeatHold', seatHoldSchema);
