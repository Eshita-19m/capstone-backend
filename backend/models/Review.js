const mongoose = require('mongoose');
const Show = require('./Show');

const reviewSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    show: { type: mongoose.Schema.Types.ObjectId, ref: 'Show', required: true },
    rating: { type: Number, required: [true, 'Rating is required'], min: 1, max: 5 },
    title: { type: String, trim: true, maxlength: 100, default: '' },
    comment: {
      type: String,
      required: [true, 'Review comment is required'],
      trim: true,
      minlength: [3, 'Comment must be at least 3 characters'],
      maxlength: [1000, 'Comment cannot exceed 1000 characters'],
    },
    verifiedBooking: { type: Boolean, default: false },
  },
  { timestamps: true }
);

// One review per user per show
reviewSchema.index({ show: 1, user: 1 }, { unique: true });
reviewSchema.index({ show: 1, createdAt: -1 });

reviewSchema.statics.calcAverageRating = async function (showId) {
  const stats = await this.aggregate([
    { $match: { show: new mongoose.Types.ObjectId(showId) } },
    {
      $group: {
        _id: '$show',
        reviewCount: { $sum: 1 },
        averageRating: { $avg: '$rating' },
      },
    },
  ]);

  if (stats.length > 0) {
    await Show.findByIdAndUpdate(showId, {
      reviewCount: stats[0].reviewCount,
      averageRating: Math.round(stats[0].averageRating * 10) / 10,
    });
  } else {
    await Show.findByIdAndUpdate(showId, {
      reviewCount: 0,
      averageRating: 0,
    });
  }
};

reviewSchema.post('save', function () {
  this.constructor.calcAverageRating(this.show);
});

reviewSchema.post('findOneAndDelete', function (doc) {
  if (doc) doc.constructor.calcAverageRating(doc.show);
});

module.exports = mongoose.model('Review', reviewSchema);
