import { useEffect, useState } from 'react';
import { statusLabel } from './constants';
import {
  clampRoomToCanvas,
  rotateRoom,
  updateRoomInLayout,
} from './geometry';
import type { FloorPlanLayout, FloorPlanRoom } from './types';

interface RoomLayoutPropertiesPanelProps {
  layout: FloorPlanLayout;
  selectedRoom: FloorPlanRoom | null;
  onChange: (layout: FloorPlanLayout) => void;
  onRemoveRoom: (roomId: string) => void;
  onOpenRoomDetails?: (roomId: string) => void;
}

const numberValue = (raw: string): number | null => {
  if (raw.trim() === '') return null;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : null;
};

interface NumberFieldProps {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  onCommit: (value: number) => void;
}

/**
 * Number input that keeps an in-progress draft while focused and commits a
 * finite value on blur or Enter. This lets a user clear "280" and type "320"
 * without the controlled value snapping back after the first keystroke.
 */
function NumberField({ id, label, value, min, max, onCommit }: NumberFieldProps) {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => {
    setDraft(String(value));
  }, [value]);

  const commitDraft = () => {
    const parsed = Number(draft);
    if (draft.trim() === '' || !Number.isFinite(parsed)) {
      setDraft(String(value));
      return;
    }
    const clamped = Math.min(Math.max(Math.round(parsed), min), max);
    onCommit(clamped);
    setDraft(String(clamped));
  };

  return (
    <div className="fp-field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        type="number"
        min={min}
        max={max}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commitDraft}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            commitDraft();
            event.currentTarget.blur();
          }
        }}
      />
    </div>
  );
}

/**
 * Precise geometry and label controls for the selected room block. This is a
 * presentational editor; membership and persistence are owned by the parent.
 */
export function RoomLayoutPropertiesPanel({
  layout,
  selectedRoom,
  onChange,
  onRemoveRoom,
  onOpenRoomDetails,
}: RoomLayoutPropertiesPanelProps) {
  if (!selectedRoom) {
    return (
      <section className="fp-properties fp-properties--empty" aria-label="Room layout properties">
        <div className="fp-properties__eyebrow">Layout properties</div>
        <h3>Select a room block</h3>
        <p>Choose a room on the canvas to edit its label, position, size, or rotation.</p>
        <div className="fp-tips">
          <h4>Designer tips</h4>
          <ul>
            <li>Click a placed room to open its room details.</li>
            <li>Drag a room to move it; drag the corner handle to resize it.</li>
            <li>Arrow keys nudge by 10 units; hold Shift for 2 units.</li>
            <li>Removing a block only changes this layout version. The room itself is never deleted.</li>
          </ul>
        </div>
      </section>
    );
  }

  const room = selectedRoom;
  const canvas = { width: layout.canvasWidth, height: layout.canvasHeight };
  const commit = (update: (current: FloorPlanRoom) => FloorPlanRoom) => {
    onChange(updateRoomInLayout(layout, room.roomId, update));
  };
  const updateNumber = (key: 'positionX' | 'positionY' | 'width' | 'height' | 'rotation', raw: string) => {
    const value = numberValue(raw);
    if (value === null) return;
    if (key === 'rotation') {
      commit((current) => rotateRoom(current, value, canvas));
    } else {
      commit((current) => clampRoomToCanvas({ ...current, [key]: Math.round(value) }, canvas));
    }
  };
  const commitNumber = (key: 'positionX' | 'positionY' | 'width' | 'height') => (value: number) => {
    commit((current) => clampRoomToCanvas({ ...current, [key]: value }, canvas));
  };

  return (
    <section className="fp-properties" aria-label="Room layout properties">
      <div className="fp-properties__eyebrow">Layout properties</div>
      <div className="fp-properties__identity">
        <div>
          <h3>{room.label || room.room.roomNumber}</h3>
          <p>
            Room {room.room.roomNumber} · {room.room.roomType} · {statusLabel(room.room.status)}
          </p>
        </div>
        <span className="fp-status-dot" data-status={room.room.status} aria-hidden="true" />
      </div>

      <div className="fp-field">
        <label htmlFor="fp-room-label">Display label</label>
        <input
          id="fp-room-label"
          type="text"
          maxLength={60}
          value={room.label ?? ''}
          placeholder={room.room.roomNumber}
          onChange={(event) =>
            commit((current) => ({
              ...current,
              label: event.target.value.trim() === '' ? null : event.target.value,
            }))
          }
        />
        <small>Leave empty to use the room number automatically.</small>
      </div>

      <div className="fp-field-grid fp-field-grid--two">
        <NumberField id="fp-room-x" label="Position X" value={room.positionX} min={0} max={layout.canvasWidth} onCommit={commitNumber('positionX')} />
        <NumberField id="fp-room-y" label="Position Y" value={room.positionY} min={0} max={layout.canvasHeight} onCommit={commitNumber('positionY')} />
        <NumberField id="fp-room-width" label="Width" value={room.width} min={40} max={layout.canvasWidth} onCommit={commitNumber('width')} />
        <NumberField id="fp-room-height" label="Height" value={room.height} min={40} max={layout.canvasHeight} onCommit={commitNumber('height')} />
      </div>

      <div className="fp-field">
        <label htmlFor="fp-room-rotation">Rotation</label>
        <select
          id="fp-room-rotation"
          value={room.rotation}
          onChange={(event) => updateNumber('rotation', event.target.value)}
        >
          <option value={0}>0° — upright</option>
          <option value={90}>90° — clockwise</option>
          <option value={180}>180° — upside down</option>
          <option value={270}>270° — clockwise</option>
        </select>
      </div>

      <p className="fp-properties__note">
        All values use the fixed {layout.canvasWidth} × {layout.canvasHeight} floor plan grid. Blocks are kept inside the canvas.
      </p>

      <div className="fp-properties__actions">
        {onOpenRoomDetails && (
          <button type="button" className="fp-button fp-button--secondary" onClick={() => onOpenRoomDetails(room.roomId)}>
            Open room details
          </button>
        )}
        <button
          type="button"
          className="fp-button fp-button--danger"
          onClick={() => {
            onRemoveRoom(room.roomId);
          }}
        >
          Remove from layout
        </button>
      </div>
    </section>
  );
}
