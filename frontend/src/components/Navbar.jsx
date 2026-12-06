import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  const wishCount = user?.wishlist?.length || 0;

  return (
    <header className="nav">
      <div className="nav-inner">
        <Link to="/" className="brand">
          <span className="brand-mark" aria-hidden="true">S</span>
          Showtime
        </Link>
        <nav>
          <NavLink to="/" end>Shows</NavLink>
          {user && (
            <NavLink to="/wishlist">
              Wishlist{wishCount > 0 && <span className="nav-pill-count">{wishCount}</span>}
            </NavLink>
          )}
          {user && <NavLink to="/my-bookings">My bookings</NavLink>}
          {user?.role === 'admin' && <NavLink to="/admin">Admin</NavLink>}
          {user ? (
            <>
              <span className="user-badge">
                {user.avatar ? (
                  <img className="user-avatar" src={user.avatar} alt="" />
                ) : (
                  <span className="user-avatar">{user.name?.[0]?.toUpperCase() || 'U'}</span>
                )}
                <span>{user.name}</span>
              </span>
              <button className="btn ghost small" onClick={handleLogout}>Log out</button>
            </>
          ) : (
            <>
              <NavLink to="/login">Log in</NavLink>
              <Link to="/register" className="btn small">Sign up</Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
