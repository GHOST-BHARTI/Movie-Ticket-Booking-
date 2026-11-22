import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import TicketStub from '../components/TicketStub.jsx';

const isPast = (b) => b.show && new Date(b.show.startsAt) < new Date();

export default function MyBookings() {
  const [bookings, setBookings] = useState(null);
  const [qr, setQr] = useState({});
  const [error, setError] = useState('');
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    api('/bookings/my')
      .then(async (d) => {
        setBookings(d.bookings);
        const confirmed = d.bookings.filter((b) => b.status === 'CONFIRMED' && !isPast(b)).slice(0, 10);
        const tickets = await Promise.all(
          confirmed.map((b) => api(`/bookings/${b._id}/ticket`).then((t) => [b._id, t.qr]).catch(() => null))
        );
        setQr(Object.fromEntries(tickets.filter(Boolean)));
      })
      .catch((err) => setError(err.message));
  }, []);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);

  if (error) {
    return (
      <div className="page page-narrow">
        <div className="empty">
          <h1>Tickets didn't load</h1>
          <p>{error}</p>
        </div>
      </div>
    );
  }

  if (!bookings) {
    return (
      <div className="page page-narrow">
        <h1>My tickets</h1>
        <div className="ticket skeleton ticket-skeleton" aria-hidden="true" />
        <div className="ticket skeleton ticket-skeleton" aria-hidden="true" />
      </div>
    );
  }

  const awaiting = bookings.filter((b) => b.status === 'PENDING' && new Date(b.expiresAt) > now);
  const upcoming = bookings.filter((b) => b.status === 'CONFIRMED' && !isPast(b));
  const history = bookings.filter((b) => !awaiting.includes(b) && !upcoming.includes(b));

  const stub = (b, aside) => (
    <TicketStub
      key={b._id}
      title={b.show?.movie?.title || 'Movie'}
      startsAt={b.show?.startsAt}
      screen={b.show?.screen}
      seats={b.seats}
      amount={b.amount}
      status={b.status === 'PENDING' ? 'EXPIRED' : b.status}
      code={b.ticketCode}
      aside={aside}
    />
  );

  return (
    <div className="page page-narrow">
      <h1>My tickets</h1>

      {bookings.length === 0 && (
        <div className="empty">
          <p>You haven't booked anything yet.</p>
          <Link className="btn btn-primary" to="/">Find a show</Link>
        </div>
      )}

      {awaiting.length > 0 && (
        <section className="ticket-group" aria-labelledby="awaiting">
          <h2 id="awaiting">Finish paying</h2>
          {awaiting.map((b) => (
            <TicketStub
              key={b._id}
              title={b.show?.movie?.title || 'Movie'}
              startsAt={b.show?.startsAt}
              screen={b.show?.screen}
              seats={b.seats}
              amount={b.amount}
              status="PENDING"
              aside={
                <Link className="stub-action" to={`/checkout/${b._id}`}>
                  Continue
                  <small>{Math.max(1, Math.ceil((new Date(b.expiresAt) - now) / 60000))} min left</small>
                </Link>
              }
            />
          ))}
        </section>
      )}

      {upcoming.length > 0 && (
        <section className="ticket-group" aria-labelledby="upcoming">
          <h2 id="upcoming">Upcoming</h2>
          {upcoming.map((b) =>
            stub(
              b,
              qr[b._id] ? (
                <img className="stub-qr" src={qr[b._id]} alt={`QR code for ticket ${b.ticketCode}`} />
              ) : (
                <div className="stub-done">Admit {b.seats.length}</div>
              )
            )
          )}
        </section>
      )}

      {history.length > 0 && (
        <section className="ticket-group" aria-labelledby="history">
          <h2 id="history">Past and cancelled</h2>
          {history.map((b) => stub(b, <div className="stub-done muted-stub">{b.status === 'CONFIRMED' ? 'Used' : 'Not valid'}</div>))}
        </section>
      )}
    </div>
  );
}
