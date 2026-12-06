import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { errMsg } from '../api';
import { useToast } from '../context/ToastContext';

export default function MyBookings() {
  const toast = useToast();
  const [bookings, setBookings] = useState([]);
  const [filter, setFilter] = useState('all');
  const [loading, setLoading] = useState(true);

  const load = async () => {
    try {
      const { data } = await api.get('/bookings/my');
      setBookings(data.bookings);
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    load();
  }, []);

  const cancel = async (id) => {
    if (!window.confirm('Cancel this booking? Your seats will be released.')) return;
    try {
      await api.put(`/bookings/${id}/cancel`);
      toast('Booking cancelled and seats released', 'success');
      load();
    } catch (e) {
      toast(errMsg(e), 'error');
    }
  };

  const visibleBookings = useMemo(() => {
    if (filter === 'all') return bookings;
    return bookings.filter((b) => b.status === filter);
  }, [bookings, filter]);

  if (loading) return <p className="muted">Loading your bookings…</p>;

  return (
    <>
      <div className="section-bar">
        <div>
          <h1>My bookings</h1>
          <p className="muted">Manage your e-tickets, seat passes, and cancellations.</p>
        </div>
        <div className="chips" style={{ marginTop: 0 }}>
          {['all', 'confirmed', 'cancelled'].map((f) => (
            <button
              key={f}
              className={`chip ${filter === f ? 'on' : ''}`}
              onClick={() => setFilter(f)}
            >
              {f.charAt(0).toUpperCase() + f.slice(1)}
            </button>
          ))}
        </div>
      </div>

      {visibleBookings.length === 0 ? (
        <div className="panel center">
          <p className="muted">
            {bookings.length === 0
              ? 'You haven’t booked anything yet. Browse shows and pick your seats.'
              : `No ${filter} bookings found.`}
          </p>
          <Link to="/" className="btn" style={{ marginTop: '0.8rem' }}>Browse shows</Link>
        </div>
      ) : (
        <div className="list">
          {visibleBookings.map((b) => (
            <div className={`ticket ${b.status}`} key={b._id}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.35rem' }}>
                  <span className={`status ${b.status}`}>{b.status}</span>
                  {b.show?.category && <span className="tag">{b.show.category}</span>}
                </div>
                <h3>{b.show?.title || 'Show removed'}</h3>
                {b.show && (
                  <p className="muted">
                    {b.show.venue}, {b.show.city} ·{' '}
                    {new Date(b.show.date).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
                  </p>
                )}
                <div className="seat-pills">
                  {b.seats.map((seat) => (
                    <span key={seat} className="seat-pill">{seat}</span>
                  ))}
                </div>
                <p className="price">Total paid: ₹{b.totalAmount}</p>
              </div>
              <div className="ticket-side">
                <code>{b.bookingRef}</code>
                <div className="actions">
                  {b.show && (
                    <Link to={`/shows/${b.show._id}#reviews`} className="btn ghost small">
                      Review show
                    </Link>
                  )}
                  {b.status === 'confirmed' && (
                    <button className="btn ghost small danger" onClick={() => cancel(b._id)}>
                      Cancel
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
