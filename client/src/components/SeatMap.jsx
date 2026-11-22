/**
 * Auditorium seat map. Rows run from the screen (A) to the back; an aisle splits
 * each row in the middle. Seats are real buttons, so the whole map works with a
 * keyboard and a screen reader.
 */
export default function SeatMap({ rows, seatsPerRow, seats, selected, onToggle }) {
  const byRow = [];
  for (let r = 0; r < rows; r += 1) byRow.push(seats.slice(r * seatsPerRow, (r + 1) * seatsPerRow));
  const aisleAfter = Math.floor(seatsPerRow / 2);

  return (
    <div className="hall">
      <div className="screen-wrap" aria-hidden="true">
        <div className="screen-arc" />
        <span className="screen-label">Screen this way</span>
      </div>

      <div className="seat-rows" role="grid" aria-label="Seat map">
        {byRow.map((row) => {
          const letter = row[0].id[0];
          return (
            <div className="seat-row" role="row" key={letter}>
              <span className="row-label" aria-hidden="true">{letter}</span>
              {row.map((seat, i) => {
                const isSelected = selected.includes(seat.id);
                const disabled = seat.status !== 'available' && !isSelected;
                const label = `Seat ${seat.id}, ${isSelected ? 'selected' : seat.status === 'available' ? 'available' : seat.status === 'held' ? 'being booked' : 'sold'}`;
                return (
                  <button
                    key={seat.id}
                    role="gridcell"
                    type="button"
                    className={`seat seat-${isSelected ? 'selected' : seat.status}${i === aisleAfter ? ' seat-aisle' : ''}`}
                    onClick={() => onToggle(seat)}
                    disabled={disabled}
                    aria-pressed={isSelected}
                    aria-label={label}
                    title={label}
                  >
                    <span className="seat-num">{seat.id.slice(1)}</span>
                  </button>
                );
              })}
              <span className="row-label" aria-hidden="true">{letter}</span>
            </div>
          );
        })}
      </div>

      <ul className="seat-legend">
        <li><i className="seat seat-available" aria-hidden="true" /> Available</li>
        <li><i className="seat seat-selected" aria-hidden="true" /> Your pick</li>
        <li><i className="seat seat-held" aria-hidden="true" /> Someone is booking</li>
        <li><i className="seat seat-booked" aria-hidden="true" /> Sold</li>
      </ul>
    </div>
  );
}
