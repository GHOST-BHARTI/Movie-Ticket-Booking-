import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

export default function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  return (
    <header className="nav">
      <div className="nav-inner">
        <Link to="/" className="brand" aria-label="Talkies home">
          <svg width="26" height="26" viewBox="0 0 32 32" aria-hidden="true">
            <rect width="32" height="32" rx="7" fill="var(--marigold)" />
            <path d="M9 11h14v3a2 2 0 0 0 0 4v3H9v-3a2 2 0 0 0 0-4z" fill="var(--plum)" />
          </svg>
          <span>Talkies</span>
        </Link>
        <nav className="nav-links">
          <NavLink to="/" end>
            Movies
          </NavLink>
          {user && <NavLink to="/bookings">My tickets</NavLink>}
          {user ? (
            <button
              className="nav-user"
              onClick={() => {
                logout();
                navigate('/');
              }}
              title="Log out"
            >
              <span className="avatar" aria-hidden="true">
                {user.name?.[0]?.toUpperCase() || '?'}
              </span>
              <span className="nav-user-text">Log out</span>
            </button>
          ) : (
            <NavLink to="/login" className="btn btn-small">
              Log in
            </NavLink>
          )}
        </nav>
      </div>
    </header>
  );
}
