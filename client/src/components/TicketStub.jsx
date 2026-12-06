import { rupees, time, longDay } from '../lib/format.js';

const STATUS_TEXT = {
  PENDING: 'Awaiting payment',
  CONFIRMED: 'Confirmed',
  EXPIRED: 'Expired',
  FAILED: 'Payment failed',
  REFUND_REQUIRED: 'Refund due',
};

/**
 * The paper ticket: main body on the left, a torn-off counterfoil on the right.
 * `aside` fills the counterfoil (a QR code, a timer, an action).
 */
export default function TicketStub({ title, startsAt, screen, seats, amount, status, code, aside, children }) {
  return (
    <article className={`ticket ticket-${(status || 'pending').toLowerCase()}`}>
      <div className="ticket-main">
        <div className="ticket-head">
          <span className="ticket-house">Talkies</span>
          {status && <span className="ticket-status">{STATUS_TEXT[status] || status}</span>}
        </div>
        <h3 className="ticket-title">{title}</h3>
        <dl className="ticket-facts">
          {startsAt && (
            <div>
              <dt>Date</dt>
              <dd>{longDay(startsAt)}</dd>
            </div>
          )}
          {startsAt && (
            <div>
              <dt>Time</dt>
              <dd>{time(startsAt)}</dd>
            </div>
          )}
          {screen && (
            <div>
              <dt>Screen</dt>
              <dd>{screen}</dd>
            </div>
          )}
          <div>
            <dt>Seats</dt>
            <dd>{[...seats].sort(seatOrder).join(', ')}</dd>
          </div>
          {amount != null && (
            <div>
              <dt>{status === 'CONFIRMED' || status === 'REFUND_REQUIRED' ? 'Paid' : 'Total'}</dt>
              <dd>{rupees(amount)}</dd>
            </div>
          )}
        </dl>
        {code && <p className="ticket-code">{code}</p>}
        {children}
      </div>
      <div className="ticket-stub">{aside}</div>
    </article>
  );
}

export function seatOrder(a, b) {
  if (a[0] !== b[0]) return a.charCodeAt(0) - b.charCodeAt(0);
  return Number(a.slice(1)) - Number(b.slice(1));
}
