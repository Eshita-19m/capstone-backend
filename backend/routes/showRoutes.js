const express = require('express');
const { body } = require('express-validator');
const validate = require('../middleware/validate');
const { protect, authorize } = require('../middleware/auth');
const { validateObjectId } = require('../middleware/security');
const { getShows, getShow, createShow, updateShow, deleteShow } = require('../controllers/showController');
const reviewRoutes = require('./reviewRoutes');

const router = express.Router();

const showRules = [
  body('title').trim().notEmpty().withMessage('Title is required').isLength({ max: 120 }),
  body('category').isIn(['Movie', 'Concert', 'Comedy', 'Theatre', 'Sports']).withMessage('Invalid category'),
  body('city').trim().notEmpty().withMessage('City is required'),
  body('venue').trim().notEmpty().withMessage('Venue is required'),
  body('date').isISO8601().withMessage('A valid date is required'),
  body('price').isFloat({ min: 0 }).withMessage('Price must be 0 or more'),
  body('rows').optional().isInt({ min: 1, max: 20 }).withMessage('Rows must be between 1 and 20'),
  body('seatsPerRow').optional().isInt({ min: 1, max: 30 }).withMessage('Seats per row must be between 1 and 30'),
  body('posterUrl').optional({ values: 'falsy' }).isURL({ protocols: ['http', 'https'], require_protocol: true }).withMessage('Poster URL must be a valid http(s) URL'),
];

router.use('/:showId/reviews', reviewRoutes);

router.get('/', getShows);
router.get('/:id', validateObjectId('id'), getShow);
router.post('/', protect, authorize('admin'), showRules, validate, createShow);
router.put('/:id', protect, authorize('admin'), validateObjectId('id'), showRules, validate, updateShow);
router.delete('/:id', protect, authorize('admin'), validateObjectId('id'), deleteShow);

module.exports = router;
