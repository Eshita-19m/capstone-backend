const express = require('express');
const { protect } = require('../middleware/auth');
const { validateObjectId } = require('../middleware/security');
const {
  getWishlist,
  toggleWishlist,
  removeFromWishlist,
} = require('../controllers/wishlistController');

const router = express.Router();

router.use(protect);
router.get('/', getWishlist);
router.post('/:showId', validateObjectId('showId'), toggleWishlist);
router.delete('/:showId', validateObjectId('showId'), removeFromWishlist);

module.exports = router;
