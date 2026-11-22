import { Link } from 'react-router-dom';

export default function NotFound() {
  return (
    <div className="page">
      <div className="empty">
        <h1>This page doesn't exist</h1>
        <p>The link may be old, or the show may have ended.</p>
        <Link className="btn btn-primary" to="/">See what's showing</Link>
      </div>
    </div>
  );
}
