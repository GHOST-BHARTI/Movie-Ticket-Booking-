import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api.js';
import Poster from '../components/Poster.jsx';
import { dayKey, dayLabel, time, runtime, rupees } from '../lib/format.js';

const CERT_TEXT = { U: 'Suitable for all ages', UA: 'Parental guidance under 12', A: 'Adults only' };

export default function MovieDetails() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [day, setDay] = useState(null);

  useEffect(() => {
    const ctrl = new AbortController();
    setData(null);
    api(`/movies/${id}`, { signal: ctrl.signal })
      .then(setData)
      .catch((err) => err.name !== 'AbortError' && setError(err.message));
    return () => ctrl.abort();
  }, [id]);

  const days = useMemo(() => {
    if (!data) return [];
    const groups = new Map();
    for (const s of data.shows) {
      const k = dayKey(s.startsAt);
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(s);
    }
    return [...groups.entries()].map(([key, list]) => ({ key, label: dayLabel(list[0].startsAt), shows: list }));
  }, [data]);

  const activeDay = days.find((d) => d.key === day) || days[0];

  if (error) {
    return (
      <div className="page">
        <div className="empty">
          <h1>That film isn't here</h1>
          <p>{error}</p>
          <Link className="btn" to="/">See all films</Link>
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="page">
        <div className="film-hero" aria-hidden="true">
          <div className="poster poster-lg skeleton" />
          <div className="film-hero-body">
            <div className="skeleton skeleton-title" />
            <div className="skeleton skeleton-line" />
            <div className="skeleton skeleton-line short" />
          </div>
        </div>
      </div>
    );
  }

  const { movie } = data;
  return (
    <div className="page">
      <Link to="/" className="back">All films</Link>
      <section className="film-hero">
        <Poster movie={movie} size="lg" />
        <div className="film-hero-body">
          <h1>{movie.title}</h1>
          <p className="film-facts">
            <span className="cert" title={CERT_TEXT[movie.certificate]}>{movie.certificate}</span>
            <span>{movie.language}</span>
            <span>{runtime(movie.durationMinutes)}</span>
            {movie.genres?.length > 0 && <span>{movie.genres.join(', ')}</span>}
          </p>
          {movie.description && <p className="film-desc">{movie.description}</p>}

          <h2 className="showtimes-title">Showtimes</h2>
          {days.length === 0 ? (
            <p className="muted">No shows scheduled for this film yet.</p>
          ) : (
            <>
              <div className="day-tabs" role="tablist" aria-label="Choose a day">
                {days.map((d) => (
                  <button
                    key={d.key}
                    role="tab"
                    aria-selected={d.key === activeDay.key}
                    className={`day-tab${d.key === activeDay.key ? ' active' : ''}`}
                    onClick={() => setDay(d.key)}
                  >
                    {d.label}
                  </button>
                ))}
              </div>
              <ul className="times" role="tabpanel">
                {activeDay.shows.map((s) => (
                  <li key={s._id}>
                    <Link to={`/shows/${s._id}`} className="time-slot">
                      <strong>{time(s.startsAt)}</strong>
                      <span>
                        {s.screen}, {rupees(s.pricePerSeat)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </section>
    </div>
  );
}
