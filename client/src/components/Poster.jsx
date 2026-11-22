import { posterColors } from '../lib/format.js';

/**
 * A typographic poster generated from the film's title. Real poster images are
 * used when a movie has a posterUrl.
 */
export default function Poster({ movie, size = 'md' }) {
  if (movie.posterUrl) {
    return <img className={`poster poster-${size}`} src={movie.posterUrl} alt={`${movie.title} poster`} />;
  }
  const [bg, ink] = posterColors(movie.title);
  return (
    <div className={`poster poster-${size}`} style={{ '--poster-bg': bg, '--poster-ink': ink }} role="img" aria-label={`${movie.title} poster`}>
      <span className="poster-cert">{movie.certificate || 'UA'}</span>
      <span className="poster-title">{movie.title}</span>
      <span className="poster-lang">{movie.language}</span>
    </div>
  );
}
