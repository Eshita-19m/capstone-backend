const User = require('../models/User');
const Show = require('../models/Show');
const asyncHandler = require('../utils/asyncHandler');

// GET /api/wishlist
exports.getWishlist = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id).populate({
    path: 'wishlist',
    options: { sort: { date: 1 } },
  });

  const shows = (user?.wishlist || []).filter(Boolean);
  res.json({
    wishlist: shows,
    ids: shows.map((s) => s._id.toString()),
  });
});

// POST /api/wishlist/:showId  (toggles show in user's wishlist)
exports.toggleWishlist = asyncHandler(async (req, res) => {
  const { showId } = req.params;
  const show = await Show.findById(showId);
  if (!show) return res.status(404).json({ message: 'Show not found' });

  const exists = (req.user.wishlist || []).some((id) => id.toString() === showId);
  const update = exists
    ? { $pull: { wishlist: showId } }
    : { $addToSet: { wishlist: showId } };

  const updated = await User.findByIdAndUpdate(req.user._id, update, { new: true }).select('wishlist');
  const wishlistIds = (updated.wishlist || []).map((id) => id.toString());

  res.json({
    wishlisted: !exists,
    wishlist: wishlistIds,
  });
});

// DELETE /api/wishlist/:showId
exports.removeFromWishlist = asyncHandler(async (req, res) => {
  const { showId } = req.params;
  const updated = await User.findByIdAndUpdate(
    req.user._id,
    { $pull: { wishlist: showId } },
    { new: true }
  ).select('wishlist');

  const wishlistIds = (updated.wishlist || []).map((id) => id.toString());
  res.json({ wishlisted: false, wishlist: wishlistIds });
});
