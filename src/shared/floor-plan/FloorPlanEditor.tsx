import { useEffect, useMemo, useState } from 'react';
import { FloorPlanViewer } from './FloorPlanViewer';
import { RoomLayoutPropertiesPanel } from './RoomLayoutPropertiesPanel';
import { RoomStatusLegend } from './RoomStatusLegend';
import { addRoomToLayout } from './geometry';
import type { FloorPlanLayout, RoomSummary } from './types';

export interface FloorPlanVersionInfo {
  version: number;
  publishedVersion: number | null;
  isPublished: boolean;
  updatedAt: string | null;
}

interface FloorPlanEditorProps {
  floorId: string;
  layout: FloorPlanLayout;
  availableRooms: RoomSummary[];
  selectedRoomId: string | null;
  versionInfo: FloorPlanVersionInfo;
  dirty: boolean;
  saving?: boolean;
  publishing?: boolean;
  notice?: string | null;
  noticeTone?: 'info' | 'error';
  onLayoutChange: (layout: FloorPlanLayout) => void;
  onSelectRoom: (roomId: string | null) => void;
  onRoomClick: (roomId: string) => void;
  onSave: () => void;
  onPublish: () => void;
}

/**
 * Admin-only composition around the shared FloorPlanViewer. It owns UI state
 * such as the "add room" selection and delegates persistence to the page.
 */
export function FloorPlanEditor({
  floorId,
  layout,
  availableRooms,
  selectedRoomId,
  versionInfo,
  dirty,
  saving = false,
  publishing = false,
  notice = null,
  noticeTone = 'info',
  onLayoutChange,
  onSelectRoom,
  onRoomClick,
  onSave,
  onPublish,
}: FloorPlanEditorProps) {
  const [roomToAdd, setRoomToAdd] = useState('');
  useEffect(() => {
    if (roomToAdd && !availableRooms.some((room) => room.id === roomToAdd)) {
      setRoomToAdd('');
    }
  }, [availableRooms, roomToAdd]);

  const selectedRoom = useMemo(
    () => layout.rooms.find((room) => room.roomId === selectedRoomId) ?? null,
    [layout.rooms, selectedRoomId],
  );
  const floorRoomCount = layout.rooms.length + availableRooms.length;
  const busy = saving || publishing;

  const addSelectedRoom = () => {
    const room = availableRooms.find((item) => item.id === roomToAdd) ?? availableRooms[0];
    if (!room) return;
    try {
      const result = addRoomToLayout(layout, room);
      onLayoutChange(result.layout);
      onSelectRoom(result.placed.roomId);
      setRoomToAdd('');
    } catch {
      // The only expected error is a duplicate; availableRooms already excludes
      // placed rooms, so ignore a stale click rather than crashing the editor.
    }
  };

  return (
    <div className="fp-editor">
      <div className="fp-editor__main">
        <div className="fp-editor__bar">
          <div className="fp-editor__add">
            <label htmlFor="fp-add-room">Add existing room</label>
            <div className="fp-editor__add-row">
              <select
                id="fp-add-room"
                value={roomToAdd || (availableRooms[0]?.id ?? '')}
                onChange={(event) => setRoomToAdd(event.target.value)}
                disabled={availableRooms.length === 0 || busy}
              >
                {availableRooms.length === 0 && (
                  <option value="">
                    {floorRoomCount === 0 ? 'No rooms belong to this floor yet' : 'All floor rooms are placed'}
                  </option>
                )}
                {availableRooms.map((room) => (
                  <option key={room.id} value={room.id}>
                    {room.roomNumber} · {room.roomType}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="fp-button fp-button--primary fp-button--compact"
                onClick={addSelectedRoom}
                disabled={availableRooms.length === 0 || busy}
              >
                + Add to plan
              </button>
            </div>
          </div>
          <div className="fp-editor__status">
            <div className="fp-version">
              <span className={`fp-version__badge${versionInfo.isPublished ? ' is-published' : ''}`}>
                {versionInfo.version === 0 ? 'Not saved' : `Version ${versionInfo.version}`}
              </span>
              {versionInfo.publishedVersion && (
                <span className="fp-version__published">Published v{versionInfo.publishedVersion}</span>
              )}
              {dirty && <span className="fp-version__dirty">Unsaved changes</span>}
              {!dirty && versionInfo.version > 0 && !versionInfo.isPublished && (
                <span className="fp-version__draft">Draft saved</span>
              )}
            </div>
            <div className="fp-editor__buttons">
              <button
                type="button"
                className="fp-button fp-button--secondary"
                onClick={onSave}
                disabled={busy}
              >
                {saving ? 'Saving…' : 'Save draft'}
              </button>
              <button
                type="button"
                className="fp-button fp-button--primary"
                onClick={onPublish}
                disabled={busy || layout.rooms.length === 0}
                title={layout.rooms.length === 0 ? 'Add at least one room before publishing' : undefined}
              >
                {publishing ? 'Publishing…' : 'Publish layout'}
              </button>
            </div>
          </div>
        </div>
        {notice && (
          <div className={`fp-notice${noticeTone === 'error' ? ' fp-notice--error' : ''}`} role={noticeTone === 'error' ? 'alert' : 'status'}>
            {notice}
          </div>
        )}
        <FloorPlanViewer
          mode="admin"
          floorId={floorId}
          rooms={layout.rooms}
          canvasWidth={layout.canvasWidth}
          canvasHeight={layout.canvasHeight}
          editable
          selectedRoomId={selectedRoomId}
          onRoomSelect={onSelectRoom}
          onRoomClick={onRoomClick}
          onLayoutChange={onLayoutChange}
        />
        <div className="fp-editor__legend-row">
          <RoomStatusLegend />
        </div>
      </div>
      <aside className="fp-editor__side">
        <RoomLayoutPropertiesPanel
          layout={layout}
          selectedRoom={selectedRoom}
          onChange={onLayoutChange}
          onRemoveRoom={(roomId) => {
            onLayoutChange({ ...layout, rooms: layout.rooms.filter((room) => room.roomId !== roomId) });
            onSelectRoom(null);
          }}
          onOpenRoomDetails={onRoomClick}
        />
      </aside>
    </div>
  );
}

export default FloorPlanEditor;
