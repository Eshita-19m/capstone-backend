const mongoose = require('mongoose');

const showSchema = new mongoose.Schema(
  {
    title: { type: String, required: [true, 'Title is required'], trim: true, maxlength: 120 },
    description: { type: String, default: '', maxlength: 1000 },
    category: {
      type: String,
      enum: ['Movie', 'Concert', 'Comedy', 'Theatre', 'Sports'],
      required: [true, 'Category is required'],
    },
    city: { type: String, required: [true, 'City is required'], trim: true },
    venue: { type: String, required: [true, 'Venue is required'], trim: true },
    date: { type: Date, required: [true, 'Show date is required'] },
    price: { type: Number, required: [true, 'Price is required'], min: [0, 'Price cannot be negative'] },
    posterUrl: { type: String, default: '' },
    // Seat map is generated from rows x seatsPerRow, e.g. A1..F10
    rows: { type: Number, default: 6, min: 1, max: 20 },
    seatsPerRow: { type: Number, default: 10, min: 1, max: 30 },
    bookedSeats: { type: [String], default: [] },
    averageRating: { type: Number, default: 0, min: 0, max: 5 },
    reviewCount: { type: Number, default: 0, min: 0 },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

showSchema.index({ title: 'text', venue: 'text' });
showSchema.index({ category: 1, city: 1, date: 1 });

module.exports = mongoose.model('Show', showSchema);
