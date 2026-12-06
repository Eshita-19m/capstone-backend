import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import api, { createSocket, errMsg } from '../api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

const MAX_SEATS = 8;

function formatCountdown(ms) {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const mins = String(Math.floor(totalSec / 60)).padStart(2, '0');
  const secs = String(totalSec % 60).padStart(2, '0');
  return `${mins}:${secs}`;
}

export default function ShowDetails() {
  const { id } = useParams();
  const { user, toggleWishlist, isWishlisted } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [show, setShow] = useState(null);
  const [holds, setHolds] = useState([]);
  const [selected, setSelected] = useState([]);
  const [holdExpiresAt, setHoldExpiresAt] = useState(null);
  const [remainingMs, setRemainingMs] = useState(0);
  const [holdBusy, setHoldBusy] = useState(false);
  const [booking, setBooking] = useState(false);

  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const socketRef = useRef(null);

  // Reviews state
  const [reviews, setReviews] = useState([]);
  const [rating, setRating] = useState(5);
  const [reviewTitle, setReviewTitle] = useState('');
  const [comment, setComment] = useState('');
  const [editingReviewId, setEditingReviewId] = useState(null);
  const [reviewBusy, setReviewBusy] = useState(false);

  const fetchShowAndReviews = async () => {
    try {
      const [showRes, revRes] = await Promise.all([
        api.get(`/shows/${id}`),
        api.get(`/shows/${id}/reviews`),
      ]);
      const fetchedShow = showRes.data.show;
      const fetchedHolds = showRes.data.holds || [];
      setShow(fetchedShow);
      setHolds(fetchedHolds);
      setReviews(revRes.data.reviews || []);

      if (user) {
        const myHolds = fetchedHolds.filter((h) => h.userId === user.id);
        if (myHolds.length > 0) {
          setSelected(myHolds.map((h) => h.seat));
          setHoldExpiresAt(myHolds[0].expiresAt);
        }
      }
    } catch (e) {
      toast(errMsg(e), 'error');
    }
  };

  useEffect(() => {
    fetchShowAndReviews();
  }, [id, user?.id]);

  // Real-time: join this show's room, receive live seat updates, seat holds, and chat
  useEffect(() => {
    const socket = createSocket();
    socketRef.current = socket;
    socket.emit('joinShow', id);

    socket.on('seatsUpdated', ({ showId, bookedSeats }) => {
      if (showId !== id) return;
      setShow((s) => (s ? { ...s, bookedSeats } : s));
      setSelected((sel) => {
        const kept = sel.filter((x) => !bookedSeats.includes(x));
        if (kept.length !== sel.length) {
          toast('A seat you picked was just booked by someone else', 'error');
        }
        return kept;
      });
    });

    socket.on('holdsUpdated', ({ showId, holds: updatedHolds }) => {
      if (showId !== id) return;
      setHolds(updatedHolds || []);
      if (user) {
        const mine = (updatedHolds || []).filter((h) => String(h.userId) === String(user.id));
        setSelected(mine.map((h) => h.seat));
        setHoldExpiresAt(mine.length > 0 ? mine[0].expiresAt : null);
      }
    });

    socket.on('chatMessage', (m) => {
      if (m.showId === id) setMessages((prev) => [...prev, m]);
    });

    return () => {
      socket.emit('leaveShow', id);
      socket.disconnect();
    };
  }, [id, user?.id]);

  // Live countdown ticker for active hold
  useEffect(() => {
    if (!holdExpiresAt || selected.length === 0) {
      setRemainingMs(0);
      return;
    }
    const tick = () => {
      const diff = new Date(holdExpiresAt).getTime() - Date.now();
      if (diff <= 0) {
        setRemainingMs(0);
        setHoldExpiresAt(null);
        setSelected([]);
        toast('Your 5-minute seat hold expired', 'info');
      } else {
        setRemainingMs(diff);
      }
    };
    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [holdExpiresAt, selected.length]);

  const heldByOthersSet = useMemo(() => {
    const now = Date.now();
    return new Set(
      holds
        .filter((h) => new Date(h.expiresAt).getTime() > now && (!user || h.userId !== user.id))
        .map((h) => h.seat)
    );
  }, [holds, user?.id]);

  const myReview = useMemo(
    () => (user ? reviews.find((r) => String(r.user?._id) === String(user.id)) : null),
    [reviews, user?.id]
  );

  if (!show) return <p className="muted">Loading show…</p>;

  const rowLetters = Array.from({ length: show.rows }, (_, i) => String.fromCharCode(65 + i));
  const seatNumbers = Array.from({ length: show.seatsPerRow }, (_, i) => i + 1);
  const total = selected.length * show.price;
  const remaining = show.rows * show.seatsPerRow - show.bookedSeats.length;
  const wishlisted = isWishlisted(show._id);

  const syncHoldWithServer = async (nextSeats) => {
    if (!user) {
      setSelected(nextSeats);
      return;
    }
    setHoldBusy(true);
    try {
      const { data } = await api.post('/bookings/hold', { showId: id, seats: nextSeats });
      setSelected(data.myHeldSeats || []);
      setHolds(data.holds || []);
      setHoldExpiresAt(data.expiresAt || null);
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setHoldBusy(false);
    }
  };

  const toggleSeat = (seat) => {
    if (show.bookedSeats.includes(seat) || heldByOthersSet.has(seat) || holdBusy) return;
    const isRemoving = selected.includes(seat);
    if (!isRemoving && selected.length >= MAX_SEATS) {
      toast(`You can select up to ${MAX_SEATS} seats`, 'error');
      return;
    }
    const nextSeats = isRemoving ? selected.filter((s) => s !== seat) : [...selected, seat];
    syncHoldWithServer(nextSeats);
  };

  const clearSelection = async () => {
    if (selected.length === 0) return;
    if (!user) {
      setSelected([]);
      return;
    }
    setHoldBusy(true);
    try {
      const { data } = await api.delete(`/bookings/hold/${id}`);
      setSelected([]);
      setHolds(data.holds || []);
      setHoldExpiresAt(null);
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setHoldBusy(false);
    }
  };

  const handleBook = async () => {
    if (!user) return navigate('/login', { state: { from: `/shows/${id}` } });
    setBooking(true);
    try {
      const { data } = await api.post('/bookings', { showId: id, seats: selected });
      toast(`Booked! Reference ${data.booking.bookingRef}. A confirmation email is on its way.`, 'success');
      setSelected([]);
      setHoldExpiresAt(null);
      navigate('/my-bookings');
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setBooking(false);
    }
  };

  const handleWishlist = async () => {
    if (!user) {
      toast('Log in to save shows to your wishlist', 'info');
      return navigate('/login', { state: { from: `/shows/${id}` } });
    }
    try {
      const added = await toggleWishlist(show._id);
      toast(added ? 'Added to wishlist' : 'Removed from wishlist', 'success');
    } catch (e) {
      toast(errMsg(e), 'error');
    }
  };

  const sendChat = (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    socketRef.current.emit('chatMessage', { showId: id, text });
    setText('');
  };

  const submitReview = async (e) => {
    e.preventDefault();
    if (comment.trim().length < 3) return toast('Please enter at least 3 characters for your review', 'error');
    setReviewBusy(true);
    try {
      if (editingReviewId) {
        await api.put(`/shows/${id}/reviews/${editingReviewId}`, {
          rating,
          title: reviewTitle,
          comment,
        });
        toast('Review updated', 'success');
      } else {
        await api.post(`/shows/${id}/reviews`, {
          rating,
          title: reviewTitle,
          comment,
        });
        toast('Thanks for your review!', 'success');
      }
      setEditingReviewId(null);
      setReviewTitle('');
      setComment('');
      setRating(5);
      await fetchShowAndReviews();
    } catch (err) {
      toast(errMsg(err), 'error');
    } finally {
      setReviewBusy(false);
    }
  };

  const startEditReview = (r) => {
    setEditingReviewId(r._id);
    setRating(r.rating);
    setReviewTitle(r.title || '');
    setComment(r.comment);
  };

  const deleteReview = async (reviewId) => {
    if (!window.confirm('Delete this review?')) return;
    try {
      await api.delete(`/shows/${id}/reviews/${reviewId}`);
      toast('Review deleted', 'info');
      await fetchShowAndReviews();
    } catch (err) {
      toast(errMsg(err), 'error');
    }
  };

  return (
    <div className="detail">
      <div className="detail-main">
        <section className="detail-banner">
          <div className="detail-head">
            <img src={show.posterUrl || 'https://picsum.photos/seed/placeholder/400/560'} alt={show.title} />
            <div>
              <div className="detail-badges">
                <span className="tag">{show.category}</span>
                {show.reviewCount > 0 && (
                  <span className="rating-pill">
                    <span className="star-icon">★</span> {show.averageRating} · {show.reviewCount}{' '}
                    {show.reviewCount === 1 ? 'review' : 'reviews'}
                  </span>
                )}
              </div>
              <h1>{show.title}</h1>
              <p className="muted">{show.venue}, {show.city}</p>
              <p>{new Date(show.date).toLocaleString('en-IN', { dateStyle: 'full', timeStyle: 'short' })}</p>
              {show.description && <p className="muted" style={{ marginTop: '0.5rem' }}>{show.description}</p>}
              <div className="detail-actions-row">
                <span className="tag">₹{show.price} per seat · {remaining} seats left</span>
                <button
                  type="button"
                  className={`btn small wish-inline ${wishlisted ? 'on' : ''}`}
                  onClick={handleWishlist}
                >
                  {wishlisted ? '♥ Saved in wishlist' : '♡ Save to wishlist'}
                </button>
              </div>
            </div>
          </div>
        </section>

        <div className="seat-stage-card">
          <div className="screen" aria-hidden="true">Stage / Screen This Way</div>
          <div className="seat-map" role="group" aria-label="Seat map">
            {rowLetters.map((r) => (
              <div className="seat-row" key={r}>
                <span className="row-label">{r}</span>
                {seatNumbers.map((n) => {
                  const seat = `${r}${n}`;
                  const taken = show.bookedSeats.includes(seat);
                  const heldByOther = !taken && heldByOthersSet.has(seat);
                  const on = selected.includes(seat);
                  return (
                    <button
                      key={seat}
                      className={`seat ${taken ? 'taken' : heldByOther ? 'held' : on ? 'picked' : ''}`}
                      disabled={taken || heldByOther}
                      onClick={() => toggleSeat(seat)}
                      aria-label={`Seat ${seat} ${
                        taken ? 'booked' : heldByOther ? 'held by another user' : on ? 'selected' : 'available'
                      }`}
                      aria-pressed={on}
                      title={heldByOther ? `${seat} — temporarily held` : seat}
                    >
                      {n}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
          <div className="legend">
            <span><i className="seat" /> Available</span>
            <span><i className="seat picked" /> Selected</span>
            <span><i className="seat held" /> Held</span>
            <span><i className="seat taken" /> Booked</span>
          </div>
        </div>

        <section className="reviews-section" id="reviews">
          <div className="reviews-header">
            <div>
              <h2>Audience reviews</h2>
              <p className="muted small-text">
                {show.reviewCount > 0
                  ? `Rated ${show.averageRating} out of 5 based on ${show.reviewCount} ${show.reviewCount === 1 ? 'review' : 'reviews'}`
                  : 'No reviews yet — be the first to share your thoughts!'}
              </p>
            </div>
          </div>

          {user && (!myReview || editingReviewId) && (
            <form className="review-form" onSubmit={submitReview}>
              <b>{editingReviewId ? 'Edit your review' : 'Write a review'}</b>
              <div className="star-picker" role="group" aria-label="Rating">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    className={`star-btn ${star <= rating ? 'on' : ''}`}
                    onClick={() => setRating(star)}
                    aria-label={`${star} star${star > 1 ? 's' : ''}`}
                  >
                    ★
                  </button>
                ))}
              </div>
              <input
                placeholder="Headline (optional)"
                maxLength={100}
                value={reviewTitle}
                onChange={(e) => setReviewTitle(e.target.value)}
              />
              <textarea
                rows="3"
                placeholder="How was the venue, atmosphere, and show?"
                maxLength={1000}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
              />
              <div className="row" style={{ marginTop: 0 }}>
                <button className="btn small" disabled={reviewBusy}>
                  {reviewBusy ? 'Saving…' : editingReviewId ? 'Update review' : 'Post review'}
                </button>
                {editingReviewId && (
                  <button
                    type="button"
                    className="btn ghost small"
                    onClick={() => {
                      setEditingReviewId(null);
                      setReviewTitle('');
                      setComment('');
                      setRating(5);
                    }}
                  >
                    Cancel
                  </button>
                )}
              </div>
            </form>
          )}

          {!user && (
            <p className="muted small-text" style={{ marginBottom: '1rem' }}>
              Log in to leave a rating and review.
            </p>
          )}

          <div className="review-list">
            {reviews.map((r) => {
              const isMine = user && String(r.user?._id) === String(user.id);
              const canDelete = isMine || user?.role === 'admin';
              return (
                <article key={r._id} className="review-card">
                  <div className="review-top">
                    <div>
                      <b>{r.user?.name || 'Audience member'}</b>
                      {r.verifiedBooking && <span className="verified-badge">✓ Verified ticket</span>}
                      <div className="small-text muted">
                        {'★'.repeat(r.rating)}{'☆'.repeat(5 - r.rating)} ·{' '}
                        {new Date(r.createdAt).toLocaleDateString('en-IN', { dateStyle: 'medium' })}
                      </div>
                    </div>
                    {(isMine || canDelete) && (
                      <div className="actions">
                        {isMine && !editingReviewId && (
                          <button type="button" className="btn ghost small" onClick={() => startEditReview(r)}>
                            Edit
                          </button>
                        )}
                        {canDelete && (
                          <button type="button" className="btn ghost small danger" onClick={() => deleteReview(r._id)}>
                            Delete
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                  {r.title && <p style={{ fontWeight: 700, marginTop: '0.45rem' }}>{r.title}</p>}
                  <p style={{ marginTop: '0.25rem' }}>{r.comment}</p>
                </article>
              );
            })}
          </div>
        </section>
      </div>

      <aside className="side">
        <div className="panel">
          <h3>Your selection</h3>
          {selected.length === 0 ? (
            <p className="muted">Tap available seats on the map to reserve them for 5 minutes.</p>
          ) : (
            <>
              <div className="seat-pills">
                {selected.map((s) => (
                  <span key={s} className="seat-pill">{s}</span>
                ))}
              </div>
              {user && remainingMs > 0 && (
                <div className="hold-banner">
                  <span>Seats held for you</span>
                  <span>{formatCountdown(remainingMs)}</span>
                </div>
              )}
              <p className="price" style={{ marginTop: '0.6rem' }}>Total ₹{total}</p>
            </>
          )}
          <button
            className="btn full"
            disabled={selected.length === 0 || booking || holdBusy}
            onClick={handleBook}
          >
            {booking ? 'Booking…' : user ? 'Confirm & book tickets' : 'Log in to book'}
          </button>
          {selected.length > 0 && (
            <button
              type="button"
              className="btn ghost full small"
              disabled={holdBusy || booking}
              onClick={clearSelection}
            >
              Release selection
            </button>
          )}
        </div>

        <div className="panel">
          <h3>Live room chat</h3>
          <div className="chat-log">
            {messages.length === 0 && <p className="muted">Nobody has said anything yet.</p>}
            {messages.map((m, i) => (
              <p key={i}><b>{m.user}:</b> {m.text}</p>
            ))}
          </div>
          {user ? (
            <form className="chat-form" onSubmit={sendChat}>
              <input
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Message other viewers"
                maxLength={300}
              />
              <button className="btn small">Send</button>
            </form>
          ) : (
            <p className="muted small-text">Log in to join the live show chat.</p>
          )}
        </div>
      </aside>
    </div>
  );
}
