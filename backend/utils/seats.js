const MAX_SEATS = 8;
const HOLD_DURATION_MS = 5 * 60 * 1000; // 5 minutes

function normalizeSeats(seats) {
  if (!Array.isArray(seats)) return [];
  return [...new Set(seats.map((s) => String(s).trim().toUpperCase()).filter(Boolean))];
}

function isValidSeatForShow(seat, show) {
  const m = /^([A-Z])(\d+)$/.exec(seat);
  if (!m) return false;
  const row = m[1].charCodeAt(0) - 64;
  const num = Number(m[2]);
  return row >= 1 && row <= show.rows && num >= 1 && num <= show.seatsPerRow;
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

module.exports = {
  MAX_SEATS,
  HOLD_DURATION_MS,
  normalizeSeats,
  isValidSeatForShow,
  escapeHtml,
};
