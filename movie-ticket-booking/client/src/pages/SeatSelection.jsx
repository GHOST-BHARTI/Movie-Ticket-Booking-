import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { getSocket } from '../lib/socket.js';
import { useToast } from '../context/ToastContext.jsx';
import SeatMap from '../components/SeatMap.jsx';
import { seatOrder } from '../components/TicketStub.jsx';
import { dayLabel, time, rupees } from '../lib/format.js';

const MAX_SEATS = 10;

export default function SeatSelection() {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const [show, setShow] = useState(null);
  const [map, setMap] = useState(null);
  const [selected, setSelected] = useState([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [live, setLive] = useState(false);
  const selectedRef = useRef(selected);
  selectedRef.current = selected;
  // While our own hold request is in flight, the server announces our seats as
  // "held". Without this flag we'd mistake our own hold for someone else's.
  const holdingRef = useRef(false);

  const loadSeats = useCallback(async () => {
    const data = await api(`/shows/${id}/seats`);
    setMap(data);
    if (holdingRef.current) return;
    // If someone else just took a seat you had picked, drop it and say so.
    const free = new Set(data.seats.filter((s) => s.status === 'available').map((s) => s.id));
    const lost = selectedRef.current.filter((s) => !free.has(s));
    if (lost.length) {
      setSelected((sel) => sel.filter((s) => free.has(s)));
      toast.show(`${lost.join(', ')} ${lost.length === 1 ? 'was' : 'were'} just taken by someone else.`, 'error');
    }
  }, [id, toast]);

  useEffect(() => {
    api(`/shows/${id}`)
      .then((d) => setShow(d.show))
      .catch((err) => setError(err.message));
    loadSeats().catch((err) => setError(err.message));
  }, [id, loadSeats]);

  // Live updates: join this show's room and refetch whenever its seats change.
  useEffect(() => {
    const socket = getSocket();
    const join = () => {
      socket.emit('show:join', id);
      setLive(true);
      loadSeats().catch(() => {}); // catch up on anything missed while disconnected
    };
    const onChange = (msg) => {
      if (msg.showId === id) loadSeats().catch(() => {});
    };
    const onDisconnect = () => setLive(false);

    if (socket.connected) join();
    socket.on('connect', join);
    socket.on('disconnect', onDisconnect);
    socket.on('seats:changed', onChange);

    // Fallback if the socket is down: refresh when the tab regains focus.
    const onFocus = () => loadSeats().catch(() => {});
    window.addEventListener('focus', onFocus);

    return () => {
      socket.emit('show:leave', id);
      socket.off('connect', join);
      socket.off('disconnect', onDisconnect);
      socket.off('seats:changed', onChange);
      window.removeEventListener('focus', onFocus);
    };
  }, [id, loadSeats]);

  const toggle = (seat) => {
    setSelected((sel) => {
      if (sel.includes(seat.id)) return sel.filter((s) => s !== seat.id);
      if (seat.status !== 'available') return sel;
      if (sel.length >= MAX_SEATS) {
        toast.show(`You can book up to ${MAX_SEATS} seats at a time.`, 'error');
        return sel;
      }
      return [...sel, seat.id];
    });
  };

  const hold = async () => {
    setBusy(true);
    holdingRef.current = true;
    try {
      const { booking } = await api('/bookings/hold', { method: 'POST', body: { showId: id, seats: selected } });
      navigate(`/checkout/${booking._id}`);
    } catch (err) {
      const seats = err.details?.seats?.length ? ` (${err.details.seats.join(', ')})` : '';
      toast.show(`${err.message}${seats}`, 'error');
      holdingRef.current = false;
      await loadSeats().catch(() => {});
      setBusy(false);
    }
  };

  if (error) {
    return (
      <div className="page">
        <div className="empty">
          <h1>This show isn't available</h1>
          <p>{error}</p>
          <Link className="btn" to="/">Back to films</Link>
        </div>
      </div>
    );
  }

  const total = map ? selected.length * map.pricePerSeat : 0;
  const sorted = [...selected].sort(seatOrder);

  return (
    <div className="page page-seats">
      {show && (
        <Link to={`/movies/${show.movie._id}`} className="back">
          {show.movie.title}
        </Link>
      )}
      <header className="seats-head">
        <div>
          <h1>{show ? show.movie.title : 'Loading…'}</h1>
          {show && (
            <p className="muted">
              {dayLabel(show.startsAt)} at {time(show.startsAt)}, {show.screen}
            </p>
          )}
        </div>
        <span className={`live ${live ? 'on' : ''}`}>
          <span className="live-dot" aria-hidden="true" />
          {live ? 'Live seat status' : 'Reconnecting…'}
        </span>
      </header>

      {map ? (
        <SeatMap rows={map.rows} seatsPerRow={map.seatsPerRow} seats={map.seats} selected={selected} onToggle={toggle} />
      ) : (
        <div className="hall skeleton hall-skeleton" aria-hidden="true" />
      )}

      <div className={`buy-bar${selected.length ? ' active' : ''}`}>
        <div className="buy-bar-inner">
          <div className="buy-summary">
            {selected.length ? (
              <>
                <strong>{sorted.join(', ')}</strong>
                <span>
                  {selected.length} {selected.length === 1 ? 'seat' : 'seats'} at {map && rupees(map.pricePerSeat)}
                </span>
              </>
            ) : (
              <span>Tap seats to pick them. Up to {MAX_SEATS}.</span>
            )}
          </div>
          <button className="btn btn-primary" disabled={!selected.length || busy} onClick={hold}>
            {busy ? 'Holding seats…' : selected.length ? `Pay ${rupees(total)}` : 'Pick seats'}
          </button>
        </div>
      </div>
    </div>
  );
}
