const Review = require('../models/Review');
const Show = require('../models/Show');
const Booking = require('../models/Booking');
const asyncHandler = require('../utils/asyncHandler');

// GET /api/shows/:showId/reviews
exports.getShowReviews = asyncHandler(async (req, res) => {
  const { showId } = req.params;
  const show = await Show.findById(showId).select('averageRating reviewCount');
  if (!show) return res.status(404).json({ message: 'Show not found' });

  const reviews = await Review.find({ show: showId })
    .populate('user', 'name avatar')
    .sort({ createdAt: -1 });

  res.json({
    reviews,
    averageRating: show.averageRating || 0,
    reviewCount: show.reviewCount || 0,
  });
});

// POST /api/shows/:showId/reviews
exports.createReview = asyncHandler(async (req, res) => {
  const { showId } = req.params;
  const { rating, title = '', comment } = req.body;

  const show = await Show.findById(showId);
  if (!show) return res.status(404).json({ message: 'Show not found' });

  const existing = await Review.findOne({ show: showId, user: req.user._id });
  if (existing) {
    return res.status(409).json({ message: 'You have already reviewed this show. You can edit your review instead.' });
  }

  const hasBooking = await Booking.exists({
    user: req.user._id,
    show: showId,
    status: 'confirmed',
  });

  const review = await Review.create({
    user: req.user._id,
    show: showId,
    rating: Number(rating),
    title,
    comment,
    verifiedBooking: Boolean(hasBooking),
  });

  await review.populate('user', 'name avatar');
  res.status(201).json({ review });
});

// PUT /api/shows/:showId/reviews/:reviewId
exports.updateReview = asyncHandler(async (req, res) => {
  const { showId, reviewId } = req.params;
  const { rating, title, comment } = req.body;

  const review = await Review.findOne({ _id: reviewId, show: showId });
  if (!review) return res.status(404).json({ message: 'Review not found' });

  if (review.user.toString() !== req.user._id.toString()) {
    return res.status(403).json({ message: 'You can only edit your own review' });
  }

  if (rating !== undefined) review.rating = Number(rating);
  if (title !== undefined) review.title = title;
  if (comment !== undefined) review.comment = comment;

  await review.save();
  await review.populate('user', 'name avatar');
  res.json({ review });
});

// DELETE /api/shows/:showId/reviews/:reviewId
exports.deleteReview = asyncHandler(async (req, res) => {
  const { showId, reviewId } = req.params;

  const review = await Review.findOne({ _id: reviewId, show: showId });
  if (!review) return res.status(404).json({ message: 'Review not found' });

  const isOwner = review.user.toString() === req.user._id.toString();
  if (!isOwner && req.user.role !== 'admin') {
    return res.status(403).json({ message: 'You can only delete your own review' });
  }

  await Review.findOneAndDelete({ _id: reviewId, show: showId });
  res.json({ message: 'Review deleted' });
});
