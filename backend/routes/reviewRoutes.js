const express = require('express');
const { body } = require('express-validator');
const validate = require('../middleware/validate');
const { protect } = require('../middleware/auth');
const { validateObjectId } = require('../middleware/security');
const {
  getShowReviews,
  createReview,
  updateReview,
  deleteReview,
} = require('../controllers/reviewController');

const router = express.Router({ mergeParams: true });

const reviewRules = [
  body('rating').isInt({ min: 1, max: 5 }).withMessage('Rating must be between 1 and 5'),
  body('title').optional().trim().isLength({ max: 100 }).withMessage('Title cannot exceed 100 characters'),
  body('comment')
    .trim()
    .isLength({ min: 3, max: 1000 })
    .withMessage('Comment must be between 3 and 1000 characters'),
];

router.get('/', validateObjectId('showId'), getShowReviews);
router.post('/', protect, validateObjectId('showId'), reviewRules, validate, createReview);
router.put('/:reviewId', protect, validateObjectId('showId', 'reviewId'), reviewRules, validate, updateReview);
router.delete('/:reviewId', protect, validateObjectId('showId', 'reviewId'), deleteReview);

module.exports = router;
