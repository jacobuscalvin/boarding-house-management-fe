import type { KeyboardEvent, PointerEvent as ReactPointerEvent } from 'react';
import { ROOM_STATUS_META, statusLabel } from './constants';
import { boundingSize, displayLabel } from './geometry';
import type { FloorPlanRoom as FloorPlanRoomModel } from './types';

export type RoomDragMode = 'move' | 'resize';

interface FloorPlanRoomProps {
  room: FloorPlanRoomModel;
  selected: boolean;
  hovered: boolean;
  editable: boolean;
  onClick?: (roomId: string) => void;
  onHover?: (roomId: string | null) => void;
  onPointerDown?: (event: ReactPointerEvent<SVGGElement | SVGRectElement>, roomId: string, mode: RoomDragMode) => void;
  onKeyDown?: (event: KeyboardEvent<SVGGElement>, roomId: string) => void;
}

function truncateLabel(label: string, width: number): string {
  const max = Math.max(6, Math.floor(width / 9));
  return label.length > max ? `${label.slice(0, Math.max(1, max - 1))}…` : label;
}

/**
 * A single room block, shared by the admin designer and the public viewer.
 * All geometry is expressed in the fixed logical floor plan coordinate space.
 */
export function FloorPlanRoom({
  room,
  selected,
  hovered,
  editable,
  onClick,
  onHover,
  onPointerDown,
  onKeyDown,
}: FloorPlanRoomProps) {
  const meta = ROOM_STATUS_META[room.room.status];
  const bounds = boundingSize(room);
  const centerX = room.positionX + bounds.width / 2;
  const centerY = room.positionY + bounds.height / 2;
  const shapeCenterX = centerX;
  const shapeCenterY = centerY;
  const label = truncateLabel(displayLabel(room), bounds.width);
  const showStatus = bounds.height >= 88 && bounds.width >= 105;
  const showRoomNumber = Boolean(room.label) && bounds.height >= 136 && bounds.width >= 150;
  const ariaLabel = `${displayLabel(room)}, ${statusLabel(room.room.status)}`;

  const handlePointerDown = (event: ReactPointerEvent<SVGGElement>, mode: RoomDragMode) => {
    if (!editable) return;
    event.stopPropagation();
    event.preventDefault();
    event.currentTarget.focus?.({ preventScroll: true });
    onPointerDown?.(event, room.roomId, mode);
  };

  return (
    <g
      data-room-block="true"
      data-room-id={room.roomId}
      data-status={room.room.status}
      className={`fp-room${selected ? ' is-selected' : ''}${hovered ? ' is-hovered' : ''}${editable ? ' is-editable' : ''}`}
      role="button"
      tabIndex={0}
      aria-label={ariaLabel}
      aria-pressed={selected}
      onClick={editable ? undefined : () => onClick?.(room.roomId)}
      onPointerDown={(event) => handlePointerDown(event, 'move')}
      onPointerEnter={() => onHover?.(room.roomId)}
      onPointerLeave={() => onHover?.(null)}
      onFocus={() => onHover?.(room.roomId)}
      onBlur={() => onHover?.(null)}
      onKeyDown={(event) => onKeyDown?.(event, room.roomId)}
    >
      <title>{`${displayLabel(room)} · ${statusLabel(room.room.status)}`}</title>
      <g transform={`rotate(${room.rotation} ${shapeCenterX} ${shapeCenterY})`}>
        <rect
          x={shapeCenterX - room.width / 2}
          y={shapeCenterY - room.height / 2}
          width={room.width}
          height={room.height}
          rx="12"
          className="fp-room__shape"
          fill={meta.fill}
          stroke={meta.border}
          strokeWidth="2"
        />
      </g>
      <text
        x={centerX}
        y={centerY - (showStatus ? 6 : 0)}
        textAnchor="middle"
        dominantBaseline="middle"
        className="fp-room__label"
        fill={meta.text}
        style={{ fontSize: bounds.width < 150 ? 12 : 16, pointerEvents: 'none' }}
      >
        {label}
      </text>
      {showStatus && (
        <text
          x={centerX}
          y={centerY + 16}
          textAnchor="middle"
          dominantBaseline="middle"
          className="fp-room__status-text"
          fill={meta.text}
          style={{ pointerEvents: 'none' }}
        >
          {statusLabel(room.room.status)}
        </text>
      )}
      {showRoomNumber && (
        <text
          x={centerX}
          y={centerY + 35}
          textAnchor="middle"
          dominantBaseline="middle"
          className="fp-room__subtext"
          fill={meta.text}
          style={{ pointerEvents: 'none' }}
        >
          Room {room.room.roomNumber}
        </text>
      )}
      {selected && (
        <rect
          x={room.positionX - 2}
          y={room.positionY - 2}
          width={bounds.width + 4}
          height={bounds.height + 4}
          rx="14"
          className="fp-room__selected-frame"
          pointerEvents="none"
        />
      )}
      {selected && editable && (
        <rect
          data-resize-handle={room.roomId}
          x={room.positionX + bounds.width - 9}
          y={room.positionY + bounds.height - 9}
          width="18"
          height="18"
          rx="5"
          className="fp-room__resize-handle"
          role="slider"
          aria-label={`Resize ${displayLabel(room)}`}
          onPointerDown={(event) => handlePointerDown(event as unknown as ReactPointerEvent<SVGGElement>, 'resize')}
        />
      )}
    </g>
  );
}
