import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { SiteHeader } from '../../app/SiteHeader';
import { errorMessage } from '../../shared/api/client';
import { ROOM_STATUS_META, statusLabel } from '../../shared/floor-plan/constants';
import { formatIDR } from '../../shared/lib/format';
import { publicApi } from './public-api';

export function PublicRoomPage() {
  const { roomId } = useParams<{ roomId: string }>();
  const roomQuery = useQuery({
    queryKey: ['public', 'room', roomId],
    queryFn: () => publicApi.room(roomId as string),
    enabled: Boolean(roomId),
  });
  const room = roomQuery.data;
  const backTo = room
    ? `/floor-plans?propertyId=${encodeURIComponent(room.propertyId)}&floorId=${encodeURIComponent(room.floorId)}`
    : '/floor-plans';

  return (
    <div className="site">
      <SiteHeader />
      <main className="public-room-page">
        <Link to={backTo} className="back-link">← Back to floor plan</Link>
        {roomQuery.isPending && (
          <div className="state-card" role="status">
            <div className="fp-spinner" aria-hidden="true" />
            <h2>Loading room details…</h2>
          </div>
        )}
        {roomQuery.isError && (
          <div className="state-card state-card--error" role="alert">
            <h2>Room not available</h2>
            <p>{errorMessage(roomQuery.error)}</p>
            <button type="button" className="fp-button fp-button--primary" onClick={() => roomQuery.refetch()}>Try again</button>
            <Link to="/floor-plans" className="fp-button fp-button--secondary">Browse published floor plans</Link>
          </div>
        )}
        {room && (
          <article className="room-profile">
            <div className="room-profile__gallery">
              {room.images.length > 0 ? (
                <div className="room-profile__images">
                  {room.images.map((image, index) => (
                    <img key={`${image}-${index}`} src={image} alt={`${room.roomNumber} room view ${index + 1}`} />
                  ))}
                </div>
              ) : (
                <div className="room-profile__placeholder" aria-label="No room images">
                  <span aria-hidden="true">⌂</span>
                  <p>Photos for this room are coming soon.</p>
                </div>
              )}
            </div>
            <div className="room-profile__content">
              <div className="room-profile__head">
                <div>
                  <p className="eyebrow">{room.propertyName} · {room.floorName}</p>
                  <h1>Room {room.roomNumber}</h1>
                  <p className="room-profile__type">{room.roomType}</p>
                </div>
                <span
                  className="fp-badge fp-badge--large"
                  style={{
                    backgroundColor: ROOM_STATUS_META[room.status].fill,
                    color: ROOM_STATUS_META[room.status].text,
                    borderColor: ROOM_STATUS_META[room.status].border,
                  }}
                >
                  <span className="fp-badge__dot" style={{ backgroundColor: ROOM_STATUS_META[room.status].border }} aria-hidden="true" />
                  {statusLabel(room.status)}
                </span>
              </div>
              <div className="room-profile__price">
                <span>{formatIDR(room.monthlyRent)}</span>
                <small>per month</small>
              </div>
              <p className="room-profile__availability">
                {room.isAvailable
                  ? 'This room is currently available. Contact the property operator to arrange a viewing.'
                  : 'This room is not currently available. Explore other rooms in this floor plan.'}
              </p>
              <section aria-labelledby="public-facilities">
                <h2 id="public-facilities">Facilities</h2>
                {room.facilities.length > 0 ? (
                  <ul className="tag-list tag-list--large">
                    {room.facilities.map((facility) => <li key={facility}>{facility}</li>)}
                  </ul>
                ) : (
                  <p className="muted">No facilities are listed for this room.</p>
                )}
              </section>
              <section aria-labelledby="public-location">
                <h2 id="public-location">Location</h2>
                <p>{room.propertyAddress}{room.city ? `, ${room.city}` : ''}</p>
                <p className="muted">{room.floorName}</p>
              </section>
              <div className="room-profile__privacy">
                <strong>Your privacy</strong>
                <p>This page shows room information only. Tenant identities, contacts, contracts, payment records, and internal notes are never exposed publicly.</p>
              </div>
            </div>
          </article>
        )}
      </main>
    </div>
  );
}
