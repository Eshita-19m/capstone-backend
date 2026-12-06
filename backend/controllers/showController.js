const Show = require('../models/Show');
const Review = require('../models/Review');
const SeatHold = require('../models/SeatHold');
const asyncHandler = require('../utils/asyncHandler');
const { getActiveHoldsForShow } = require('../utils/holds');

const SORT_MAP = {
  date: { date: 1 },
  price_asc: { price: 1, date: 1 },
  price_desc: { price: -1, date: 1 },
  rating: { averageRating: -1, reviewCount: -1, date: 1 },
};

// GET /api/shows?search=&category=&city=&sort=&upcoming=true
exports.getShows = asyncHandler(async (req, res) => {
  const { search, category, city, sort = 'date', upcoming } = req.query;
  const filter = {};
  if (category && category !== 'All') filter.category = category;
  if (city) filter.city = new RegExp(`^${String(city).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');
  if (upcoming === 'true') filter.date = { $gte: new Date() };
  if (search) {
    const safe = String(search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    filter.$or = [{ title: new RegExp(safe, 'i') }, { venue: new RegExp(safe, 'i') }];
  }

  const sortOrder = SORT_MAP[sort] || SORT_MAP.date;
  const shows = await Show.find(filter).sort(sortOrder);
  res.json({ count: shows.length, shows });
});

// GET /api/shows/:id
exports.getShow = asyncHandler(async (req, res) => {
  const show = await Show.findById(req.params.id);
  if (!show) return res.status(404).json({ message: 'Show not found' });
  const holds = await getActiveHoldsForShow(show._id);
  res.json({ show, holds });
});

// POST /api/shows   (admin)
exports.createShow = asyncHandler(async (req, res) => {
  const { bookedSeats, createdBy, averageRating, reviewCount, ...data } = req.body;
  const show = await Show.create({ ...data, createdBy: req.user._id });
  res.status(201).json({ show });
});

// PUT /api/shows/:id   (admin)
exports.updateShow = asyncHandler(async (req, res) => {
  const { bookedSeats, createdBy, averageRating, reviewCount, ...data } = req.body;
  const show = await Show.findByIdAndUpdate(req.params.id, data, { new: true, runValidators: true });
  if (!show) return res.status(404).json({ message: 'Show not found' });
  res.json({ show });
});

// DELETE /api/shows/:id   (admin)
exports.deleteShow = asyncHandler(async (req, res) => {
  const show = await Show.findByIdAndDelete(req.params.id);
  if (!show) return res.status(404).json({ message: 'Show not found' });
  await Promise.all([
    SeatHold.deleteMany({ show: show._id }),
    Review.deleteMany({ show: show._id }),
  ]);
  res.json({ message: 'Show deleted' });
});
