const mongoose = require('mongoose');
const Show = require('../models/Show');
const Booking = require('../models/Booking');
const User = require('../models/User');
const SeatHold = require('../models/SeatHold');
const asyncHandler = require('../utils/asyncHandler');
const sendEmail = require('../utils/sendEmail');
const { bookingEvents } = require('../socket');
const { getActiveHoldsForShow, emitHoldsForShow } = require('../utils/holds');
const {
  MAX_SEATS,
  HOLD_DURATION_MS,
  normalizeSeats,
  isValidSeatForShow,
  escapeHtml,
} = require('../utils/seats');

const ticketEmail = (user, show, booking) => `
  <div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;border:1px solid #ddd;border-radius:8px;padding:24px">
    <h2 style="margin:0 0 4px;color:#8c1d3a">Booking confirmed</h2>
    <p>Hi ${escapeHtml(user.name)}, your tickets are booked.</p>
    <table style="width:100%;font-size:14px;line-height:1.7">
      <tr><td><b>Booking ref</b></td><td>${escapeHtml(booking.bookingRef)}</td></tr>
      <tr><td><b>Show</b></td><td>${escapeHtml(show.title)}</td></tr>
      <tr><td><b>Venue</b></td><td>${escapeHtml(show.venue)}, ${escapeHtml(show.city)}</td></tr>
      <tr><td><b>When</b></td><td>${new Date(show.date).toLocaleString('en-IN')}</td></tr>
      <tr><td><b>Seats</b></td><td>${escapeHtml(booking.seats.join(', '))}</td></tr>
      <tr><td><b>Total paid</b></td><td>Rs. ${booking.totalAmount}</td></tr>
    </table>
    <p style="color:#666;font-size:12px">Show this reference at the venue. Enjoy the show!</p>
  </div>`;

// POST /api/bookings/hold   { showId, seats: ["A1","A2"] }
exports.holdSeats = asyncHandler(async (req, res) => {
  const { showId, seats } = req.body;
  if (!mongoose.Types.ObjectId.isValid(showId)) {
    return res.status(400).json({ message: 'Invalid showId' });
  }

  const uniqueSeats = normalizeSeats(seats);
  const show = await Show.findById(showId);
  if (!show) return res.status(404).json({ message: 'Show not found' });

  if (uniqueSeats.length === 0) {
    await SeatHold.deleteMany({ show: showId, user: req.user._id });
    const holds = await emitHoldsForShow(showId);
    return res.json({ holds, expiresAt: null, myHeldSeats: [] });
  }

  if (uniqueSeats.length > MAX_SEATS) {
    return res.status(400).json({ message: `You can hold at most ${MAX_SEATS} seats at a time` });
  }
  if (new Date(show.date) < new Date()) {
    return res.status(400).json({ message: 'This show has already taken place' });
  }
  if (!uniqueSeats.every((s) => isValidSeatForShow(s, show))) {
    return res.status(400).json({ message: 'One or more seats are invalid for this show' });
  }

  const now = new Date();
  await SeatHold.deleteMany({ show: showId, expiresAt: { $lte: now } });

  const bookedConflict = uniqueSeats.some((s) => show.bookedSeats.includes(s));
  if (bookedConflict) {
    return res.status(409).json({ message: 'One or more selected seats are already booked' });
  }

  const heldByOther = await SeatHold.findOne({
    show: showId,
    seat: { $in: uniqueSeats },
    user: { $ne: req.user._id },
    expiresAt: { $gt: now },
  });
  if (heldByOther) {
    return res.status(409).json({
      message: `Seat ${heldByOther.seat} is currently held by another user`,
    });
  }

  const expiresAt = new Date(Date.now() + HOLD_DURATION_MS);

  try {
    await Promise.all(
      uniqueSeats.map((seat) =>
        SeatHold.findOneAndUpdate(
          {
            show: showId,
            seat,
            $or: [{ user: req.user._id }, { expiresAt: { $lte: now } }],
          },
          { $set: { user: req.user._id, expiresAt } },
          { upsert: true, new: true }
        )
      )
    );
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ message: 'One or more seats were just held by someone else' });
    }
    throw err;
  }

  // Release any seats the user deselected on this show
  await SeatHold.deleteMany({
    show: showId,
    user: req.user._id,
    seat: { $nin: uniqueSeats },
  });

  const holds = await emitHoldsForShow(showId);
  res.json({ holds, expiresAt, myHeldSeats: uniqueSeats });
});

// DELETE /api/bookings/hold/:showId
exports.releaseHold = asyncHandler(async (req, res) => {
  const { showId } = req.params;
  await SeatHold.deleteMany({ show: showId, user: req.user._id });
  const holds = await emitHoldsForShow(showId);
  res.json({ holds, myHeldSeats: [] });
});

// POST /api/bookings   { showId, seats: ["A1","A2"] }
exports.createBooking = asyncHandler(async (req, res) => {
  const { showId, seats } = req.body;
  if (!mongoose.Types.ObjectId.isValid(showId)) {
    return res.status(400).json({ message: 'Invalid showId' });
  }

  const uniqueSeats = normalizeSeats(seats);
  if (uniqueSeats.length === 0) {
    return res.status(400).json({ message: 'Select at least one seat' });
  }
  if (uniqueSeats.length > MAX_SEATS) {
    return res.status(400).json({ message: `You can book at most ${MAX_SEATS} seats at a time` });
  }

  const show = await Show.findById(showId);
  if (!show) return res.status(404).json({ message: 'Show not found' });
  if (new Date(show.date) < new Date()) {
    return res.status(400).json({ message: 'This show has already taken place' });
  }

  if (!uniqueSeats.every((s) => isValidSeatForShow(s, show))) {
    return res.status(400).json({ message: 'One or more seats are invalid for this show' });
  }

  // Ensure none of the seats are actively held by another user
  const now = new Date();
  await SeatHold.deleteMany({ show: showId, expiresAt: { $lte: now } });
  const heldByOther = await SeatHold.findOne({
    show: showId,
    seat: { $in: uniqueSeats },
    user: { $ne: req.user._id },
    expiresAt: { $gt: now },
  });
  if (heldByOther) {
    return res.status(409).json({
      message: `Seat ${heldByOther.seat} is currently held by another user`,
    });
  }

  // ATOMIC double-booking guard: the update only matches if NONE of the seats is already booked.
  const updated = await Show.findOneAndUpdate(
    { _id: showId, bookedSeats: { $nin: uniqueSeats } },
    { $push: { bookedSeats: { $each: uniqueSeats } } },
    { new: true }
  );
  if (!updated) {
    return res.status(409).json({ message: 'Sorry, one or more of these seats were just booked by someone else' });
  }

  const booking = await Booking.create({
    user: req.user._id,
    show: show._id,
    seats: uniqueSeats,
    totalAmount: uniqueSeats.length * show.price,
  });

  // Clear holds for the newly booked seats
  await SeatHold.deleteMany({ show: showId, seat: { $in: uniqueSeats } });

  // Real-time: tell everyone on this show page + notify user/admins
  bookingEvents.emit('seatsChanged', { showId: show._id.toString(), bookedSeats: updated.bookedSeats });
  await emitHoldsForShow(show._id);
  bookingEvents.emit('bookingCreated', { userId: req.user._id.toString(), booking, showTitle: show.title });

  // Email (fire and forget)
  sendEmail({
    to: req.user.email,
    subject: `Booking confirmed: ${show.title} (${booking.bookingRef})`,
    html: ticketEmail(req.user, show, booking),
  });

  res.status(201).json({ booking });
});

// GET /api/bookings/my
exports.getMyBookings = asyncHandler(async (req, res) => {
  const bookings = await Booking.find({ user: req.user._id })
    .populate('show', 'title venue city date posterUrl category averageRating')
    .sort({ createdAt: -1 });
  res.json({ bookings });
});

// PUT /api/bookings/:id/cancel   (owner or admin)
exports.cancelBooking = asyncHandler(async (req, res) => {
  const booking = await Booking.findById(req.params.id).populate('show');
  if (!booking) return res.status(404).json({ message: 'Booking not found' });

  const isOwner = booking.user.toString() === req.user._id.toString();
  if (!isOwner && req.user.role !== 'admin') {
    return res.status(403).json({ message: 'You can only cancel your own bookings' });
  }
  if (booking.status === 'cancelled') {
    return res.status(400).json({ message: 'Booking is already cancelled' });
  }

  booking.status = 'cancelled';
  booking.cancelledAt = new Date();
  await booking.save();

  // Release the seats if the show still exists
  if (booking.show) {
    const updated = await Show.findByIdAndUpdate(
      booking.show._id,
      { $pull: { bookedSeats: { $in: booking.seats } } },
      { new: true }
    );

    if (updated) {
      bookingEvents.emit('seatsChanged', { showId: booking.show._id.toString(), bookedSeats: updated.bookedSeats });
    }
    bookingEvents.emit('bookingCancelled', {
      userId: booking.user.toString(),
      booking,
      showTitle: booking.show.title,
    });
  }

  res.json({ booking });
});

// GET /api/bookings   (admin) all bookings
exports.getAllBookings = asyncHandler(async (req, res) => {
  const bookings = await Booking.find()
    .populate('user', 'name email')
    .populate('show', 'title date category')
    .sort({ createdAt: -1 });
  res.json({ bookings });
});

// GET /api/bookings/stats   (admin) dashboard numbers & analytics
exports.getStats = asyncHandler(async (req, res) => {
  const sevenDaysAgo = new Date();
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);
  sevenDaysAgo.setHours(0, 0, 0, 0);

  const [
    users,
    showsCount,
    bookings,
    cancelledBookings,
    activeHolds,
    revenueAgg,
    categoryAgg,
    dailyAgg,
    allShows,
  ] = await Promise.all([
    User.countDocuments(),
    Show.countDocuments(),
    Booking.countDocuments({ status: 'confirmed' }),
    Booking.countDocuments({ status: 'cancelled' }),
    SeatHold.countDocuments({ expiresAt: { $gt: new Date() } }),
    Booking.aggregate([
      { $match: { status: 'confirmed' } },
      { $group: { _id: null, total: { $sum: '$totalAmount' }, tickets: { $sum: { $size: '$seats' } } } },
    ]),
    Booking.aggregate([
      { $match: { status: 'confirmed' } },
      { $lookup: { from: 'shows', localField: 'show', foreignField: '_id', as: 'showDoc' } },
      { $unwind: '$showDoc' },
      {
        $group: {
          _id: '$showDoc.category',
          revenue: { $sum: '$totalAmount' },
          bookings: { $sum: 1 },
          tickets: { $sum: { $size: '$seats' } },
        },
      },
      { $sort: { revenue: -1 } },
    ]),
    Booking.aggregate([
      { $match: { status: 'confirmed', createdAt: { $gte: sevenDaysAgo } } },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
          bookings: { $sum: 1 },
          revenue: { $sum: '$totalAmount' },
        },
      },
      { $sort: { _id: 1 } },
    ]),
    Show.find().select('title category city price rows seatsPerRow bookedSeats averageRating reviewCount').lean(),
  ]);

  let totalCapacity = 0;
  let totalSeatsBooked = 0;
  const topShows = allShows
    .map((s) => {
      const capacity = (s.rows || 0) * (s.seatsPerRow || 0);
      const bookedCount = (s.bookedSeats || []).length;
      totalCapacity += capacity;
      totalSeatsBooked += bookedCount;
      return {
        _id: s._id,
        title: s.title,
        category: s.category,
        city: s.city,
        bookedCount,
        capacity,
        occupancy: capacity > 0 ? Math.round((bookedCount / capacity) * 100) : 0,
        revenue: bookedCount * (s.price || 0),
        averageRating: s.averageRating || 0,
        reviewCount: s.reviewCount || 0,
      };
    })
    .sort((a, b) => b.revenue - a.revenue || b.bookedCount - a.bookedCount)
    .slice(0, 5);

  const occupancyRate = totalCapacity > 0 ? Math.round((totalSeatsBooked / totalCapacity) * 100) : 0;

  res.json({
    users,
    shows: showsCount,
    bookings,
    cancelledBookings,
    activeHolds,
    revenue: revenueAgg[0] ? revenueAgg[0].total : 0,
    totalTickets: revenueAgg[0] ? revenueAgg[0].tickets : 0,
    totalCapacity,
    totalSeatsBooked,
    occupancyRate,
    revenueByCategory: categoryAgg.map((c) => ({
      category: c._id,
      revenue: c.revenue,
      bookings: c.bookings,
      tickets: c.tickets,
    })),
    recentRevenue7d: dailyAgg.map((d) => ({
      date: d._id,
      bookings: d.bookings,
      revenue: d.revenue,
    })),
    topShows,
  });
});

// Helper export for any consumer needing active holds
exports.getActiveHoldsForShow = getActiveHoldsForShow;
