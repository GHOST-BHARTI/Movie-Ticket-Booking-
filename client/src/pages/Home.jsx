import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import Poster from '../components/Poster.jsx';
import { dayLabel, time, runtime, rupees } from '../lib/format.js';

export default function Home() {
  const [movies, setMovies] = useState(null);
  const [shows, setShows] = useState(null); // null until every film's showtimes have loaded
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');
  const [slow, setSlow] = useState(false);

  // Free hosting puts the API to sleep when idle; the first request can take up to a minute.
  useEffect(() => {
    if (movies) return undefined;
    const t = setTimeout(() => setSlow(true), 4000);
    return () => clearTimeout(t);
  }, [movies]);

  useEffect(() => {
    const ctrl = new AbortController();
    (async () => {
      try {
        const { items } = await api('/movies?limit=50', { signal: ctrl.signal });
        setMovies(items);
        const details = await Promise.all(items.map((m) => api(`/movies/${m._id}`, { signal: ctrl.signal })));
        setShows(Object.fromEntries(details.map((d) => [d.movie._id, d.shows])));
      } catch (err) {
        if (err.name !== 'AbortError') setError(err.message);
      }
    })();
    return () => ctrl.abort();
  }, []);

  // The next few screenings across every film, soonest first: the board at the door.
  const board = useMemo(() => {
    if (!movies || !shows) return [];
    const byId = Object.fromEntries(movies.map((m) => [m._id, m]));
    return Object.values(shows)
      .flat()
      .map((s) => ({ ...s, film: byId[s.movie] }))
      .filter((s) => s.film)
      .sort((a, b) => new Date(a.startsAt) - new Date(b.startsAt))
      .slice(0, 5);
  }, [movies, shows]);

  const filtered = useMemo(() => {
    if (!movies) return [];
    const q = query.trim().toLowerCase();
    if (!q) return movies;
    return movies.filter(
      (m) =>
        m.title.toLowerCase().includes(q) ||
        m.language?.toLowerCase().includes(q) ||
        m.genres?.some((g) => g.toLowerCase().includes(q))
    );
  }, [movies, query]);

  if (error) {
    return (
      <div className="page">
        <div className="empty">
          <h1>Movies didn't load</h1>
          <p>{error}</p>
          <button className="btn" onClick={() => window.location.reload()}>Try again</button>
        </div>
      </div>
    );
  }

  return (
    <div className="page">
      <section className="board" aria-labelledby="board-title">
        <div className="board-intro">
          <h1 id="board-title">Starting soon</h1>
          <p>Pick a show and choose your seats. Seats update live as other people book.</p>
          {!movies && slow && (
            <p className="waking" role="status">Waking the server up. On free hosting this can take up to a minute.</p>
          )}
        </div>
        <ol className="board-list">
          {(!movies || !shows) &&
            Array.from({ length: 4 }, (_, i) => (
              <li key={i} className="board-row skeleton-row" aria-hidden="true" />
            ))}
          {movies && shows && board.length === 0 && (
            <li className="board-empty">No shows scheduled right now. Check back soon.</li>
          )}
          {board.map((s) => (
            <li key={s._id}>
              <Link to={`/shows/${s._id}`} className="board-row">
                <span className="board-time">
                  <strong>{time(s.startsAt)}</strong>
                  <small>{dayLabel(s.startsAt)}</small>
                </span>
                <span className="board-film">
                  <strong>{s.film.title}</strong>
                  <small>
                    {s.film.language}, {s.screen}
                  </small>
                </span>
                <span className="board-price">{rupees(s.pricePerSeat)}</span>
              </Link>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="films-title">
        <div className="section-head">
          <h2 id="films-title">Now showing</h2>
          <label className="search">
            <span className="sr-only">Search films</span>
            <input
              type="search"
              placeholder="Search by title, language or genre"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
        </div>

        <div className="film-grid">
          {!movies &&
            Array.from({ length: 6 }, (_, i) => (
              <div key={i} className="film-card" aria-hidden="true">
                <div className="poster poster-md skeleton" />
                <div className="skeleton skeleton-line" />
                <div className="skeleton skeleton-line short" />
              </div>
            ))}
          {filtered.map((m) => {
            const count = shows?.[m._id]?.length;
            return (
              <Link key={m._id} to={`/movies/${m._id}`} className="film-card">
                <Poster movie={m} />
                <h3>{m.title}</h3>
                <p className="film-meta">
                  {m.genres?.join(', ')}, {runtime(m.durationMinutes)}
                </p>
                {count !== undefined && (
                  <p className="film-shows">{count === 0 ? 'No shows scheduled' : `${count} ${count === 1 ? 'show' : 'shows'} this week`}</p>
                )}
              </Link>
            );
          })}
        </div>
        {movies && filtered.length === 0 && (
          <p className="muted">Nothing matches “{query}”. Try a language like Hindi or a genre like comedy.</p>
        )}
      </section>
    </div>
  );
}
