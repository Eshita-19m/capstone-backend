// Run with: npm run seed   -> creates an admin, a demo user, sample shows, and reviews
require('dotenv').config();
const mongoose = require('mongoose');
const User = require('./models/User');
const Show = require('./models/Show');
const Booking = require('./models/Booking');
const Review = require('./models/Review');
const SeatHold = require('./models/SeatHold');

const inDays = (d, h = 19) => {
  const t = new Date();
  t.setDate(t.getDate() + d);
  t.setHours(h, 0, 0, 0);
  return t;
};
const poster = (seed) => `https://picsum.photos/seed/${seed}/400/560`;

const shows = [
  { title: 'Neon Skyline', category: 'Movie', city: 'Gurugram', venue: 'PVR Ambience Mall', date: inDays(2), price: 280, posterUrl: poster('neon'), description: 'A sci-fi thriller set in a rain-soaked future Delhi.' },
  { title: 'The Last Monsoon', category: 'Movie', city: 'Delhi', venue: 'PVR Select Citywalk', date: inDays(3, 21), price: 350, posterUrl: poster('monsoon'), description: 'A quiet family drama about one final summer at home.' },
  { title: 'Arijit Singh Live', category: 'Concert', city: 'Delhi', venue: 'Jawaharlal Nehru Stadium', date: inDays(14, 18), price: 1500, posterUrl: poster('arijit'), rows: 8, seatsPerRow: 14, description: 'An evening of unplugged and chart-topping hits.' },
  { title: 'Stand-up Saturday', category: 'Comedy', city: 'Gurugram', venue: 'Epicentre', date: inDays(6, 20), price: 600, posterUrl: poster('standup'), description: 'Five comics, one stage, zero filters.' },
  { title: 'Hamlet: Reimagined', category: 'Theatre', city: 'Delhi', venue: 'Kamani Auditorium', date: inDays(9, 18), price: 450, posterUrl: poster('hamlet'), description: 'Shakespeare’s tragedy with a modern, minimalist staging.' },
  { title: 'Delhi Derby: FC vs United', category: 'Sports', city: 'Delhi', venue: 'Ambedkar Stadium', date: inDays(12, 17), price: 400, posterUrl: poster('derby'), rows: 8, seatsPerRow: 12, description: 'The biggest local football fixture of the season.' },
];

(async () => {
  await mongoose.connect(process.env.MONGO_URI);
  await Promise.all([
    User.deleteMany({}),
    Show.deleteMany({}),
    Booking.deleteMany({}),
    Review.deleteMany({}),
    SeatHold.deleteMany({}),
  ]);

  const admin = await User.create({ name: 'Admin', email: 'admin@showtime.com', password: 'admin123', role: 'admin' });
  const demoUser = await User.create({ name: 'Demo User', email: 'user@showtime.com', password: 'user123' });
  const createdShows = await Show.insertMany(shows.map((s) => ({ ...s, createdBy: admin._id })));

  // Seed a sample wishlist and review for immediate preview
  demoUser.wishlist = [createdShows[0]._id, createdShows[2]._id];
  await demoUser.save();

  await Review.create({
    user: demoUser._id,
    show: createdShows[0]._id,
    rating: 5,
    title: 'Atmospheric and gripping',
    comment: 'Incredible cinematography and sound design in IMAX. Worth every rupee!',
    verifiedBooking: false,
  });

  console.log('Seeded.\n  Admin: admin@showtime.com / admin123\n  User:  user@showtime.com / user123');
  await mongoose.disconnect();
})();
