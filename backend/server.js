require('dotenv').config();
const express = require('express');
const http = require('http');
const cors = require('cors');
const morgan = require('morgan');
const passport = require('./config/passport');
const connectDB = require('./config/db');
const { initSocket } = require('./socket');
const { notFound, errorHandler } = require('./middleware/error');
const { securityHeaders, apiLimiter, sanitizeInputs } = require('./middleware/security');
const { sweepExpiredHolds } = require('./utils/holds');

if (!process.env.JWT_SECRET) {
  console.warn('Warning: JWT_SECRET is not set in environment variables');
}

const app = express();
const server = http.createServer(app);
const CLIENT_URL = process.env.CLIENT_URL || 'http://localhost:5173';
const allowedOrigins = CLIENT_URL.split(',').map((o) => o.trim()).filter(Boolean);

app.set('trust proxy', 1);
app.use(securityHeaders);
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
      return callback(new Error('Not allowed by CORS'));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  })
);
app.use(express.json({ limit: '100kb' }));
app.use(express.urlencoded({ extended: false, limit: '100kb' }));
app.use(sanitizeInputs);
app.use(morgan('dev'));
app.use(passport.initialize());

app.get('/', (req, res) => res.json({ app: 'Showtime API', status: 'running' }));
app.use('/api', apiLimiter);
app.use('/api/auth', require('./routes/authRoutes'));
app.use('/api/shows', require('./routes/showRoutes'));
app.use('/api/bookings', require('./routes/bookingRoutes'));
app.use('/api/wishlist', require('./routes/wishlistRoutes'));

app.use(notFound);
app.use(errorHandler);

initSocket(server, allowedOrigins.length === 1 ? allowedOrigins[0] : allowedOrigins);

const PORT = process.env.PORT || 5000;
connectDB().then(() => {
  server.listen(PORT, () => console.log(`Server running on port ${PORT}`));
  // Periodically clear expired seat holds and broadcast updates to open show rooms
  const timer = setInterval(() => {
    sweepExpiredHolds().catch((err) => console.error('Hold sweep error:', err.message));
  }, 20 * 1000);
  timer.unref();
});
