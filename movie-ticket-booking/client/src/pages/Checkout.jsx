import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { useToast } from '../context/ToastContext.jsx';
import TicketStub from '../components/TicketStub.jsx';
import { rupees } from '../lib/format.js';

export default function Checkout() {
  const { bookingId } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const [booking, setBooking] = useState(null);
  const [error, setError] = useState('');
  const [now, setNow] = useState(Date.now());
  const [paying, setPaying] = useState(false);

  useEffect(() => {
    api(`/bookings/${bookingId}`)
      .then((d) => setBooking(d.booking))
      .catch((err) => setError(err.message));
  }, [bookingId]);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  if (error) {
    return (
      <div className="page page-narrow">
        <div className="empty">
          <h1>Booking not found</h1>
          <p>{error}</p>
          <Link className="btn" to="/bookings">Go to my tickets</Link>
        </div>
      </div>
    );
  }
  if (!booking) return <div className="page page-narrow"><div className="ticket skeleton ticket-skeleton" aria-hidden="true" /></div>;

  const secondsLeft = Math.max(0, Math.round((new Date(booking.expiresAt) - now) / 1000));
  const expired = booking.status === 'PENDING' && secondsLeft === 0;
  const status = expired ? 'EXPIRED' : booking.status;
  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');

  /**
   * A real app opens the payment gateway here, and the gateway calls our webhook.
   * In development, /api/dev/simulate-payment plays the gateway: it sends a signed
   * webhook to the server exactly as Razorpay or PayPal would.
   */
  const pay = async (outcome) => {
    setPaying(true);
    try {
      await api(`/dev/simulate-payment/${booking._id}`, { method: 'POST', body: { outcome } });
      const { booking: fresh } = await api(`/bookings/${booking._id}`);
      setBooking(fresh);
      if (fresh.status === 'CONFIRMED') toast.show('Payment received. Your ticket is confirmed.', 'success');
      else toast.show('Payment failed. Your seats have been released.', 'error');
    } catch (err) {
      toast.show(err.message, 'error');
    } finally {
      setPaying(false);
    }
  };

  const release = async () => {
    try {
      await api(`/bookings/${booking._id}`, { method: 'DELETE' });
      toast.show('Seats released.', 'info');
    } catch {
      /* hold may already be gone */
    }
    navigate(`/shows/${booking.show._id}`);
  };

  const urgent = secondsLeft <= 60;

  const aside =
    status === 'PENDING' ? (
      <div className={`stub-timer${urgent ? ' urgent' : ''}`}>
        <span>Seats held for</span>
        <strong aria-live={urgent ? 'polite' : 'off'}>{mm}:{ss}</strong>
      </div>
    ) : status === 'CONFIRMED' ? (
      <div className="stub-done">Admit {booking.seats.length}</div>
    ) : (
      <div className="stub-done muted-stub">Not valid</div>
    );

  return (
    <div className="page page-narrow">
      <h1 className="checkout-title">
        {status === 'PENDING' && 'Review and pay'}
        {status === 'CONFIRMED' && 'You’re all set'}
        {status === 'EXPIRED' && 'Your hold ran out'}
        {status === 'FAILED' && 'Payment didn’t go through'}
        {status === 'REFUND_REQUIRED' && 'Seats were taken before payment'}
      </h1>

      <TicketStub
        title={booking.show?.movie?.title || 'Movie'}
        startsAt={booking.show?.startsAt}
        screen={booking.show?.screen}
        seats={booking.seats}
        amount={booking.amount}
        status={status}
        code={booking.ticketCode}
        aside={aside}
      />

      {status === 'PENDING' && (
        <div className="checkout-actions">
          <button className="btn btn-primary btn-wide" onClick={() => pay('success')} disabled={paying}>
            {paying ? 'Processing payment…' : `Pay ${rupees(booking.amount)}`}
          </button>
          <div className="checkout-secondary">
            <button className="btn btn-ghost" onClick={() => pay('failed')} disabled={paying}>
              Test a failed payment
            </button>
            <button className="btn btn-ghost" onClick={release} disabled={paying}>
              Change seats
            </button>
          </div>
          <p className="fine-print">Test mode: no real money is charged. Order {booking.paymentOrderId}</p>
        </div>
      )}
      {status === 'CONFIRMED' && (
        <div className="checkout-actions">
          <p>Your QR ticket is in My tickets and on its way to your email.</p>
          <Link className="btn btn-primary btn-wide" to="/bookings">View my tickets</Link>
        </div>
      )}
      {['EXPIRED', 'FAILED', 'REFUND_REQUIRED'].includes(status) && (
        <div className="checkout-actions">
          <p>
            {status === 'EXPIRED' && 'Seats are held for 10 minutes. They’ve been released so others can book them.'}
            {status === 'FAILED' && 'No money was taken and the seats are free again.'}
            {status === 'REFUND_REQUIRED' && 'Your payment will be refunded in full.'}
          </p>
          <Link className="btn btn-primary btn-wide" to={`/shows/${booking.show?._id}`}>Pick seats again</Link>
        </div>
      )}
    </div>
  );
}
