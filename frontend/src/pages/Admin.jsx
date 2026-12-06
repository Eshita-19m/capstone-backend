import { useEffect, useMemo, useState } from 'react';
import api, { createSocket, errMsg } from '../api';
import { useToast } from '../context/ToastContext';

const EMPTY = {
  title: '',
  description: '',
  category: 'Movie',
  city: '',
  venue: '',
  date: '',
  price: '',
  posterUrl: '',
  rows: 6,
  seatsPerRow: 10,
};

export default function Admin() {
  const toast = useToast();
  const [stats, setStats] = useState(null);
  const [shows, setShows] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [bookingFilter, setBookingFilter] = useState('all');
  const [form, setForm] = useState(EMPTY);
  const [editingId, setEditingId] = useState(null);

  const loadAll = async () => {
    try {
      const [s, sh, b] = await Promise.all([
        api.get('/bookings/stats'),
        api.get('/shows'),
        api.get('/bookings'),
      ]);
      setStats(s.data);
      setShows(sh.data.shows);
      setBookings(b.data.bookings);
    } catch (e) {
      toast(errMsg(e), 'error');
    }
  };

  useEffect(() => {
    loadAll();
    // Real-time: admins get a live alert for every booking
    const socket = createSocket();
    socket.on('newBooking', (b) => {
      toast(`New booking ${b.bookingRef}: ${b.showTitle}, ${b.seats.join(', ')} (₹${b.totalAmount})`, 'success');
      loadAll();
    });
    socket.on('bookingCancelledAdmin', (b) => {
      toast(`Booking ${b.bookingRef} was cancelled`, 'info');
      loadAll();
    });
    return () => socket.disconnect();
  }, []);

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    if (!form.title.trim() || !form.city.trim() || !form.venue.trim()) {
      return toast('Title, city and venue are required', 'error');
    }
    if (!form.date) return toast('Pick a date and time', 'error');
    if (form.price === '' || Number(form.price) < 0) return toast('Enter a valid price', 'error');
    const payload = {
      ...form,
      price: Number(form.price),
      rows: Number(form.rows),
      seatsPerRow: Number(form.seatsPerRow),
      date: new Date(form.date).toISOString(),
    };
    try {
      if (editingId) await api.put(`/shows/${editingId}`, payload);
      else await api.post('/shows', payload);
      toast(editingId ? 'Show updated' : 'Show created', 'success');
      setForm(EMPTY);
      setEditingId(null);
      loadAll();
    } catch (err) {
      toast(errMsg(err), 'error');
    }
  };

  const edit = (s) => {
    setEditingId(s._id);
    setForm({
      title: s.title,
      description: s.description || '',
      category: s.category,
      city: s.city,
      venue: s.venue,
      date: new Date(new Date(s.date).getTime() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16),
      price: s.price,
      posterUrl: s.posterUrl || '',
      rows: s.rows,
      seatsPerRow: s.seatsPerRow,
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const remove = async (id) => {
    if (!window.confirm('Delete this show?')) return;
    try {
      await api.delete(`/shows/${id}`);
      toast('Show deleted', 'success');
      loadAll();
    } catch (err) {
      toast(errMsg(err), 'error');
    }
  };

  const maxCategoryRevenue = useMemo(() => {
    if (!stats?.revenueByCategory?.length) return 1;
    return Math.max(...stats.revenueByCategory.map((c) => c.revenue), 1);
  }, [stats]);

  const filteredBookings = useMemo(() => {
    if (bookingFilter === 'all') return bookings;
    return bookings.filter((b) => b.status === bookingFilter);
  }, [bookings, bookingFilter]);

  return (
    <>
      <h1>Admin dashboard</h1>
      {stats && (
        <>
          <div className="stats">
            <div className="stat-card"><b>{stats.shows}</b><span>Active shows</span></div>
            <div className="stat-card"><b>{stats.bookings}</b><span>Confirmed bookings</span></div>
            <div className="stat-card"><b>₹{stats.revenue.toLocaleString('en-IN')}</b><span>Total revenue</span></div>
            <div className="stat-card"><b>{stats.occupancyRate ?? 0}%</b><span>Seat occupancy</span></div>
            <div className="stat-card"><b>{stats.activeHolds ?? 0}</b><span>Live seat holds</span></div>
            <div className="stat-card"><b>{stats.users}</b><span>Registered users</span></div>
          </div>

          <div className="analytics-grid">
            <div className="panel">
              <h3>Revenue by category</h3>
              {!stats.revenueByCategory?.length ? (
                <p className="muted small-text">No confirmed booking revenue yet.</p>
              ) : (
                stats.revenueByCategory.map((c) => (
                  <div className="bar-row" key={c.category}>
                    <div className="bar-meta">
                      <span>{c.category} ({c.tickets} tickets)</span>
                      <span>₹{c.revenue.toLocaleString('en-IN')}</span>
                    </div>
                    <div className="bar-track">
                      <div
                        className="bar-fill"
                        style={{ width: `${Math.round((c.revenue / maxCategoryRevenue) * 100)}%` }}
                      />
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="panel">
              <h3>Top performing shows</h3>
              {!stats.topShows?.length ? (
                <p className="muted small-text">No shows available yet.</p>
              ) : (
                stats.topShows.map((s) => (
                  <div className="bar-row" key={s._id}>
                    <div className="bar-meta">
                      <span>{s.title} ({s.bookedCount}/{s.capacity})</span>
                      <span>{s.occupancy}% · ₹{s.revenue.toLocaleString('en-IN')}</span>
                    </div>
                    <div className="bar-track">
                      <div className="bar-fill" style={{ width: `${s.occupancy}%` }} />
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </>
      )}

      <form className="panel admin-form" onSubmit={submit}>
        <h3>{editingId ? 'Edit show' : 'Add a new show'}</h3>
        <div className="form-grid">
          <label>Title<input value={form.title} onChange={set('title')} /></label>
          <label>Category
            <select value={form.category} onChange={set('category')}>
              {['Movie', 'Concert', 'Comedy', 'Theatre', 'Sports'].map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
          <label>City<input value={form.city} onChange={set('city')} /></label>
          <label>Venue<input value={form.venue} onChange={set('venue')} /></label>
          <label>Date and time<input type="datetime-local" value={form.date} onChange={set('date')} /></label>
          <label>Price (₹)<input type="number" min="0" value={form.price} onChange={set('price')} /></label>
          <label>Rows<input type="number" min="1" max="20" value={form.rows} onChange={set('rows')} /></label>
          <label>Seats per row<input type="number" min="1" max="30" value={form.seatsPerRow} onChange={set('seatsPerRow')} /></label>
          <label className="span2">Poster image URL<input value={form.posterUrl} onChange={set('posterUrl')} placeholder="https://..." /></label>
          <label className="span2">Description<textarea rows="3" value={form.description} onChange={set('description')} /></label>
        </div>
        <div className="row">
          <button className="btn">{editingId ? 'Save changes' : 'Create show'}</button>
          {editingId && (
            <button
              type="button"
              className="btn ghost"
              onClick={() => {
                setEditingId(null);
                setForm(EMPTY);
              }}
            >
              Cancel edit
            </button>
          )}
        </div>
      </form>

      <h2>Shows</h2>
      <div className="table-wrap">
        <table>
          <thead>
            <tr><th>Title</th><th>Category</th><th>When</th><th>Rating</th><th>Booked</th><th /></tr>
          </thead>
          <tbody>
            {shows.map((s) => (
              <tr key={s._id}>
                <td>{s.title}</td>
                <td><span className="tag">{s.category}</span></td>
                <td>{new Date(s.date).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</td>
                <td>{s.reviewCount > 0 ? `★ ${s.averageRating} (${s.reviewCount})` : '—'}</td>
                <td>{s.bookedSeats.length}/{s.rows * s.seatsPerRow}</td>
                <td className="actions">
                  <button className="btn ghost small" onClick={() => edit(s)}>Edit</button>
                  <button className="btn ghost small danger" onClick={() => remove(s._id)}>Delete</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="section-bar" style={{ marginTop: '2rem' }}>
        <h2 style={{ margin: 0 }}>All bookings</h2>
        <div className="chips" style={{ margin: 0 }}>
          {['all', 'confirmed', 'cancelled'].map((f) => (
            <button
              key={f}
              className={`chip ${bookingFilter === f ? 'on' : ''}`}
              onClick={() => setBookingFilter(f)}
            >
              {f.charAt(0).toUpperCase() + f.slice(1)}
            </button>
          ))}
        </div>
      </div>
      <div className="table-wrap">
        <table>
          <thead><tr><th>Ref</th><th>User</th><th>Show</th><th>Seats</th><th>Total</th><th>Status</th></tr></thead>
          <tbody>
            {filteredBookings.map((b) => (
              <tr key={b._id}>
                <td><code>{b.bookingRef}</code></td>
                <td>{b.user?.name} <span className="muted">({b.user?.email})</span></td>
                <td>{b.show?.title || 'Removed'}</td>
                <td>{b.seats.join(', ')}</td>
                <td>₹{b.totalAmount}</td>
                <td><span className={`status ${b.status}`}>{b.status}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
