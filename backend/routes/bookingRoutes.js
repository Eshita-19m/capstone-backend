const express = require('express');
const { body } = require('express-validator');
const validate = require('../middleware/validate');
const { protect, authorize } = require('../middleware/auth');
const { holdLimiter, validateObjectId } = require('../middleware/security');
const {
  holdSeats,
  releaseHold,
  createBooking,
  getMyBookings,
  cancelBooking,
  getAllBookings,
  getStats,
} = require('../controllers/bookingController');

const router = express.Router();

router.use(protect); // every booking route needs a logged-in user

const seatPayloadRules = [
  body('showId').isMongoId().withMessage('Valid showId is required'),
  body('seats').isArray().withMessage('Seats must be an array'),
];

router.post('/hold', holdLimiter, seatPayloadRules, validate, holdSeats);
router.delete('/hold/:showId', validateObjectId('showId'), releaseHold);

router.post(
  '/',
  [
    body('showId').isMongoId().withMessage('Valid showId is required'),
    body('seats').isArray({ min: 1 }).withMessage('Select at least one seat'),
  ],
  validate,
  createBooking
);
router.get('/my', getMyBookings);
router.get('/stats', authorize('admin'), getStats); // keep before '/:id' routes
router.get('/', authorize('admin'), getAllBookings);
router.put('/:id/cancel', validateObjectId('id'), cancelBooking);

module.exports = router;
