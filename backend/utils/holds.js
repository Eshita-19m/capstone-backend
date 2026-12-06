const SeatHold = require('../models/SeatHold');
const { bookingEvents } = require('../socket');

async function getActiveHoldsForShow(showId) {
  const now = new Date();
  await SeatHold.deleteMany({ show: showId, expiresAt: { $lte: now } });
  const holds = await SeatHold.find({ show: showId, expiresAt: { $gt: now } })
    .select('seat user expiresAt -_id')
    .lean();

  return holds.map((h) => ({
    seat: h.seat,
    userId: h.user.toString(),
    expiresAt: h.expiresAt,
  }));
}

async function emitHoldsForShow(showId) {
  const holds = await getActiveHoldsForShow(showId);
  bookingEvents.emit('holdsChanged', { showId: showId.toString(), holds });
  return holds;
}

async function sweepExpiredHolds() {
  const now = new Date();
  const expired = await SeatHold.find({ expiresAt: { $lte: now } }).select('show').lean();
  if (expired.length === 0) return;

  const showIds = [...new Set(expired.map((h) => h.show.toString()))];
  await SeatHold.deleteMany({ expiresAt: { $lte: now } });

  await Promise.all(showIds.map((showId) => emitHoldsForShow(showId)));
}

module.exports = {
  getActiveHoldsForShow,
  emitHoldsForShow,
  sweepExpiredHolds,
};
