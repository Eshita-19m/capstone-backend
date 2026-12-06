import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api, { errMsg } from '../api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

const CATEGORIES = ['All', 'Movie', 'Concert', 'Comedy', 'Theatre', 'Sports'];

export default function Home() {
  const { user, toggleWishlist, isWishlisted } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [shows, setShows] = useState([]);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [city, setCity] = useState('');
  const [sort, setSort] = useState('date');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Re-fetch (debounced) whenever a filter or sort changes
  useEffect(() => {
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        const { data } = await api.get('/shows', { params: { search, category, city, sort } });
        setShows(data.shows);
        setError('');
      } catch (e) {
        setError(errMsg(e));
      } finally {
        setLoading(false);
      }
    }, 250);
    return () => clearTimeout(t);
  }, [search, category, city, sort]);

  const handleWishlist = async (e, showId) => {
    e.preventDefault();
    e.stopPropagation();
    if (!user) {
      toast('Log in to save shows to your wishlist', 'info');
      return navigate('/login');
    }
    try {
      const added = await toggleWishlist(showId);
      toast(added ? 'Added to wishlist' : 'Removed from wishlist', 'success');
    } catch (err) {
      toast(errMsg(err), 'error');
    }
  };

  return (
    <>
      <section className="hero">
        <span className="hero-eyebrow">Live Box Office</span>
        <h1>Pick a seat. We’ll hold it for you.</h1>
        <p>Movies, concerts, comedy, theatre, and sports with live seat locking, instant e-tickets, and verified audience reviews.</p>
        <div className="hero-pills">
          <span>5-min real-time seat holds</span>
          <span>Zero double-booking</span>
          <span>Verified attendee reviews</span>
        </div>
      </section>

      <div className="filter-dock">
        <div className="filters">
          <input
            placeholder="Search by title or venue…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search shows"
          />
          <input
            placeholder="Filter by city…"
            value={city}
            onChange={(e) => setCity(e.target.value)}
            aria-label="Filter by city"
          />
          <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort shows">
            <option value="date">Soonest first</option>
            <option value="rating">Highest rated</option>
            <option value="price_asc">Price: Low to high</option>
            <option value="price_desc">Price: High to low</option>
          </select>
        </div>
        <div className="chips">
          {CATEGORIES.map((c) => (
            <button key={c} className={`chip ${category === c ? 'on' : ''}`} onClick={() => setCategory(c)}>
              {c}
            </button>
          ))}
        </div>
      </div>

      {error && <p className="error">{error}</p>}
      {loading ? (
        <p className="muted">Loading shows…</p>
      ) : shows.length === 0 ? (
        <div className="panel center">
          <p className="muted">No shows match these filters. Try clearing the search or city.</p>
        </div>
      ) : (
        <>
          <div className="section-bar">
            <span className="muted small-text">Showing {shows.length} {shows.length === 1 ? 'event' : 'events'}</span>
          </div>
          <div className="grid">
            {shows.map((s) => {
              const saved = isWishlisted(s._id);
              const seatsLeft = Math.max(0, s.rows * s.seatsPerRow - (s.bookedSeats?.length || 0));
              return (
                <article key={s._id} className="card">
                  <button
                    type="button"
                    className={`wish-btn ${saved ? 'on' : ''}`}
                    onClick={(e) => handleWishlist(e, s._id)}
                    aria-label={saved ? `Remove ${s.title} from wishlist` : `Save ${s.title} to wishlist`}
                    title={saved ? 'Saved in wishlist' : 'Save to wishlist'}
                  >
                    {saved ? '♥' : '♡'}
                  </button>

                  <Link to={`/shows/${s._id}`} className="card-link">
                    <div className="card-media">
                      <img
                        src={s.posterUrl || 'https://picsum.photos/seed/placeholder/400/560'}
                        alt={s.title}
                        loading="lazy"
                      />
                      <span className="tag card-badge-top">{s.category}</span>
                      {s.reviewCount > 0 && (
                        <span className="card-rating-overlay">
                          <span className="star-icon">★</span> {s.averageRating} ({s.reviewCount})
                        </span>
                      )}
                    </div>
                    <div className="card-body">
                      <h3>{s.title}</h3>
                      <p className="card-meta">{s.venue}, {s.city}</p>
                      <p className="card-meta">
                        {new Date(s.date).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
                      </p>
                      <div className="card-foot">
                        <span className="price">From ₹{s.price}</span>
                        <span className="muted small-text">{seatsLeft} seats left</span>
                      </div>
                    </div>
                  </Link>
                </article>
              );
            })}
          </div>
        </>
      )}
    </>
  );
}
