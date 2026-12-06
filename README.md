# Showtime - Full Stack Ticket Booking (BookMyShow-style)

A MERN application where users browse movies, concerts, comedy, theatre and sports shows, pick seats on a live seat map, and book tickets. Admins manage shows and watch bookings arrive in real time.

- **Live app:** <paste Vercel URL>
- **API:** <paste Render URL>
- **Demo logins:** admin `admin@showtime.com / admin123` | user `user@showtime.com / user123`

## Tech stack
React 18 + Vite, React Router, Axios, Socket.IO client | Node.js, Express.js | MongoDB Atlas + Mongoose | JWT, bcrypt (bcryptjs), Passport GitHub OAuth | Socket.IO + EventEmitter | Nodemailer / SendGrid

## Features
- Signup, login, logout (JWT + bcrypt), **GitHub OAuth**
- **Role-based access control** (user / admin) on API and React routes
- Full **CRUD** for shows (admin) and bookings (create, read, cancel)
- **Atomic seat booking**: no double-booking even with simultaneous requests
- **Email confirmation** on every booking
- **Real-time**: live seat map, live chat per show, live admin alerts (Socket.IO + EventEmitter)
- Beyond the basics: interactive seat selection, cancel and release seats, search/filter by category and city, admin dashboard with revenue stats
- Validation on both frontend and backend (express-validator + Mongoose)

## Folder structure
```
backend/   config/ models/ controllers/ routes/ middleware/ utils/ socket.js server.js seed.js
frontend/  src/ pages/ components/ context/ api.js App.jsx
```

## Run locally
```bash
# 1. Backend
cd backend
cp .env.example .env        # fill MONGO_URI, JWT_SECRET (GitHub + email are optional)
npm install
npm run seed                # creates admin, demo user, sample shows
npm run dev                 # http://localhost:5000

# 2. Frontend (new terminal)
cd frontend
cp .env.example .env
npm install
npm run dev                 # http://localhost:5173
```

## GitHub OAuth setup
GitHub > Settings > Developer settings > OAuth Apps > New OAuth App
- Homepage URL: `http://localhost:5173`
- Callback URL: `http://localhost:5000/api/auth/github/callback`

Put the Client ID and Secret in `backend/.env`. For production, create a second OAuth app (or edit this one) with your deployed URLs.

## Email setup
- **Gmail:** enable 2-step verification, create an App Password, set `EMAIL_USER` and `EMAIL_PASS`.
- **SendGrid:** set `SENDGRID_API_KEY` and `EMAIL_FROM` (verified sender). Use this on Render's free tier, which blocks SMTP.

If neither is set, emails are printed to the server console.

## API documentation
Base URL: `/api`. Protected routes need `Authorization: Bearer <token>`.

### Auth
| Method | Endpoint | Access | Body / notes |
|---|---|---|---|
| POST | /auth/register | Public | `{name, email, password}` returns `{token, user}` |
| POST | /auth/login | Public | `{email, password}` returns `{token, user}` |
| GET | /auth/me | User | Current user |
| POST | /auth/logout | User | Client discards token |
| GET | /auth/github | Public | Starts GitHub OAuth |
| GET | /auth/github/callback | Public | Redirects to `CLIENT_URL/oauth-success?token=...` |

### Shows
| Method | Endpoint | Access | Notes |
|---|---|---|---|
| GET | /shows | Public | Query: `search`, `category`, `city` |
| GET | /shows/:id | Public | Includes `bookedSeats` |
| POST | /shows | Admin | `{title, category, city, venue, date, price, posterUrl, rows, seatsPerRow, description}` |
| PUT | /shows/:id | Admin | Same fields |
| DELETE | /shows/:id | Admin | |

### Bookings
| Method | Endpoint | Access | Notes |
|---|---|---|---|
| POST | /bookings | User | `{showId, seats:["A1","A2"]}` max 8 seats, 409 if a seat is taken |
| GET | /bookings/my | User | Own bookings |
| PUT | /bookings/:id/cancel | Owner/Admin | Releases seats |
| GET | /bookings | Admin | All bookings |
| GET | /bookings/stats | Admin | `{users, shows, bookings, revenue}` |

### Socket.IO events
| Direction | Event | Payload |
|---|---|---|
| client to server | `joinShow` / `leaveShow` | showId |
| client to server | `chatMessage` | `{showId, text}` (login required) |
| server to room | `seatsUpdated` | `{showId, bookedSeats}` |
| server to room | `chatMessage` | `{showId, user, text, at}` |
| server to user | `bookingConfirmed` / `bookingCancelled` | `{bookingRef, showTitle}` |
| server to admins | `newBooking` / `bookingCancelledAdmin` | booking summary |

## Deployment
1. **Database:** MongoDB Atlas, Network Access allow `0.0.0.0/0`, copy the connection string.
2. **Backend on Render:** New Web Service from your GitHub repo, Root Directory `backend`, Build `npm install`, Start `npm start`. Add all env vars from `.env.example`, with `CLIENT_URL` = your Vercel URL and `GITHUB_CALLBACK_URL` = `https://<render-url>/api/auth/github/callback`.
3. **Frontend on Vercel:** Import the repo, Root Directory `frontend`, Framework Vite, env var `VITE_API_URL` = your Render URL.
4. Update the GitHub OAuth app's callback URL to the Render URL. Run `npm run seed` once against Atlas (locally, with the Atlas URI in `.env`).
