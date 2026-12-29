import { ROOM_STATUS_META, ROOM_STATUS_ORDER } from './constants';
import type { RoomStatus } from './types';

interface RoomStatusLegendProps {
  className?: string;
  statuses?: RoomStatus[];
}

export function RoomStatusLegend({ className = '', statuses = ROOM_STATUS_ORDER }: RoomStatusLegendProps) {
  return (
    <ul className={`fp-legend ${className}`.trim()} aria-label="Room status legend">
      {statuses.map((status) => {
        const meta = ROOM_STATUS_META[status];
        return (
          <li key={status} className="fp-legend__item">
            <span
              className="fp-legend__swatch"
              style={{ backgroundColor: meta.fill, borderColor: meta.border }}
              aria-hidden="true"
            />
            <span>{meta.label}</span>
          </li>
        );
      })}
    </ul>
  );
}

