const { Server } = require('socket.io');
const EventEmitter = require('events');
const jwt = require('jsonwebtoken');

// Controllers emit events on this emitter; the socket layer listens and broadcasts them.
// This keeps HTTP controllers decoupled from Socket.IO.
const bookingEvents = new EventEmitter();

function initSocket(httpServer, clientUrl) {
  const io = new Server(httpServer, { cors: { origin: clientUrl } });

  // Optional auth: logged-in users get a user.* identity, guests can still watch seats
  io.use((socket, next) => {
    const token = socket.handshake.auth && socket.handshake.auth.token;
    if (token) {
      try {
        socket.user = jwt.verify(token, process.env.JWT_SECRET);
      } catch (e) {
        socket.user = null;
      }
    }
    next();
  });

  io.on('connection', (socket) => {
    if (socket.user) {
      socket.join(`user:${socket.user.id}`);
      if (socket.user.role === 'admin') socket.join('admins');
    }

    // Each show page joins its own room
    socket.on('joinShow', (showId) => socket.join(`show:${showId}`));
    socket.on('leaveShow', (showId) => socket.leave(`show:${showId}`));

    // Live chat inside a show room (login required)
    socket.on('chatMessage', ({ showId, text }) => {
      if (!socket.user || !text || !text.trim()) return;
      io.to(`show:${showId}`).emit('chatMessage', {
        showId,
        user: socket.user.name,
        text: text.trim().slice(0, 300),
        at: new Date().toISOString(),
      });
    });
  });

  // EventEmitter -> Socket.IO bridge
  bookingEvents.on('seatsChanged', ({ showId, bookedSeats }) => {
    io.to(`show:${showId}`).emit('seatsUpdated', { showId, bookedSeats });
  });

  bookingEvents.on('holdsChanged', ({ showId, holds }) => {
    io.to(`show:${showId}`).emit('holdsUpdated', { showId, holds });
  });

  bookingEvents.on('bookingCreated', ({ userId, booking, showTitle }) => {
    io.to(`user:${userId}`).emit('bookingConfirmed', { bookingRef: booking.bookingRef, showTitle });
    io.to('admins').emit('newBooking', {
      bookingRef: booking.bookingRef,
      showTitle,
      seats: booking.seats,
      totalAmount: booking.totalAmount,
    });
  });

  bookingEvents.on('bookingCancelled', ({ userId, booking, showTitle }) => {
    io.to(`user:${userId}`).emit('bookingCancelled', { bookingRef: booking.bookingRef, showTitle });
    io.to('admins').emit('bookingCancelledAdmin', { bookingRef: booking.bookingRef, showTitle });
  });

  return io;
}

module.exports = { initSocket, bookingEvents };
