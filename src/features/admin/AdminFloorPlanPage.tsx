import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AdminHeader } from '../../app/AdminHeader';
import { useAuth } from '../../app/auth';
import { errorMessage } from '../../shared/api/client';
import { FloorPlanEditor } from '../../shared/floor-plan/FloorPlanEditor';
import { FloorSelector } from '../../shared/floor-plan/FloorSelector';
import { RoomDetailDrawer } from '../../shared/floor-plan/RoomDetailDrawer';
import { RoomStatusLegend } from '../../shared/floor-plan/RoomStatusLegend';
import type { FloorPlanLayout, RoomDetail, RoomSummary } from '../../shared/floor-plan/types';
import {
  adminApi,
  layoutFromData,
  roomSummaryFromDetail,
  type AdminFloor,
  type AdminLayoutData,
  type AdminProperty,
} from './admin-api';
import { useRoomDrawer } from './useRoomDrawer';

interface Notice {
  message: string;
  tone: 'info' | 'error';
}

function mergeServerMetadata(previous: AdminLayoutData, incoming: AdminLayoutData): AdminLayoutData {
  const incomingRooms = new Map(incoming.allRooms.map((room) => [room.id, room]));
  return {
    ...previous,
    property: incoming.property,
    floor: incoming.floor,
    publishedVersion: incoming.publishedVersion,
    isPublished: incoming.isPublished,
    updatedAt: incoming.updatedAt,
    publishedAt: incoming.publishedAt,
    allRooms: incoming.allRooms,
    rooms: previous.rooms.map((placement) => ({
      ...placement,
      room: incomingRooms.get(placement.roomId) ?? placement.room,
    })),
  };
}

export function AdminFloorPlanPage() {
  const { csrfToken } = useAuth();
  const queryClient = useQueryClient();

  const [selectedPropertyId, setSelectedPropertyId] = useState<string | null>(null);
  const [selectedFloorId, setSelectedFloorId] = useState<string | null>(null);
  const [editorState, setEditorState] = useState<AdminLayoutData | null>(null);
  const [selectedRoomId, setSelectedRoomId] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);

  const [newFloorOpen, setNewFloorOpen] = useState(false);
  const [newFloorName, setNewFloorName] = useState('');
  const [floorFormError, setFloorFormError] = useState<string | null>(null);
  const [creatingFloor, setCreatingFloor] = useState(false);

  const mergeDetailIntoEditor = useCallback((detail: RoomDetail) => {
    const summary = roomSummaryFromDetail(detail);
    setEditorState((previous) => {
      if (!previous) return previous;
      const hasRoom = previous.allRooms.some((room) => room.id === summary.id);
      return {
        ...previous,
        allRooms: hasRoom
          ? previous.allRooms.map((room) => (room.id === summary.id ? summary : room))
          : [...previous.allRooms, summary],
        rooms: previous.rooms.map((placement) =>
          placement.roomId === summary.id ? { ...placement, room: summary } : placement,
        ),
      };
    });
  }, []);

  const roomDrawer = useRoomDrawer({
    csrfToken,
    onRoomUpdated: mergeDetailIntoEditor,
  });

  const clearLayoutState = useCallback(() => {
    setEditorState(null);
    setSelectedRoomId(null);
    roomDrawer.closeRoom();
    setDirty(false);
    setNotice(null);
  }, [roomDrawer.closeRoom]);

  const propertiesQuery = useQuery({
    queryKey: ['admin', 'properties'],
    queryFn: adminApi.listProperties,
  });
  const properties = useMemo(() => propertiesQuery.data ?? [], [propertiesQuery.data]);

  useEffect(() => {
    if (!propertiesQuery.data) return;
    if (selectedPropertyId && properties.some((property) => property.id === selectedPropertyId)) return;
    // Prefer a public property for the initial view so the designer opens on
    // something guests can actually see; private properties remain selectable.
    const initialProperty = properties.find((property) => property.isPublic) ?? properties[0];
    setSelectedPropertyId(initialProperty?.id ?? null);
    setSelectedFloorId(null);
    setNewFloorOpen(false);
    clearLayoutState();
  }, [clearLayoutState, properties, propertiesQuery.data, selectedPropertyId]);

  const floorsQuery = useQuery({
    queryKey: ['admin', 'floors', selectedPropertyId],
    queryFn: () => adminApi.listFloors(selectedPropertyId as string),
    enabled: Boolean(selectedPropertyId),
  });
  const floors = useMemo(() => floorsQuery.data ?? [], [floorsQuery.data]);

  useEffect(() => {
    if (!selectedPropertyId || !floorsQuery.data) return;
    if (selectedFloorId && floors.some((floor) => floor.id === selectedFloorId)) return;
    setSelectedFloorId(floors[0]?.id ?? null);
    clearLayoutState();
  }, [clearLayoutState, floors, floorsQuery.data, selectedFloorId, selectedPropertyId]);

  const layoutQuery = useQuery({
    queryKey: ['admin', 'layout', selectedFloorId],
    queryFn: () => adminApi.getLayout(selectedFloorId as string),
    enabled: Boolean(selectedFloorId),
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    retry: 1,
  });

  useEffect(() => {
    const data = layoutQuery.data;
    if (!data) return;
    setEditorState((previous) => {
      if (!previous || previous.floor.id !== data.floor.id || previous.version !== data.version) {
        return data;
      }
      return mergeServerMetadata(previous, data);
    });
  }, [layoutQuery.data]);

  const selectedProperty = properties.find((property) => property.id === selectedPropertyId) ?? null;
  const activeEditor = editorState && editorState.floor.id === selectedFloorId ? editorState : null;
  const availableRooms = useMemo<RoomSummary[]>(() => {
    if (!activeEditor) return [];
    const placed = new Set(activeEditor.rooms.map((room) => room.roomId));
    return activeEditor.allRooms
      .filter((room) => !placed.has(room.id))
      .sort((a, b) => a.roomNumber.localeCompare(b.roomNumber, undefined, { numeric: true }));
  }, [activeEditor]);
  const layout: FloorPlanLayout | null = activeEditor
    ? { canvasWidth: activeEditor.canvasWidth, canvasHeight: activeEditor.canvasHeight, rooms: activeEditor.rooms }
    : null;

  const requireCsrf = useCallback(() => {
    if (!csrfToken) throw new Error('Your session has expired. Sign in again.');
    return csrfToken;
  }, [csrfToken]);

  const applyServerLayout = useCallback(
    (data: AdminLayoutData) => {
      setEditorState(data);
      setDirty(false);
      queryClient.setQueryData(['admin', 'layout', data.floor.id], data);
      if (selectedPropertyId) {
        void queryClient.invalidateQueries({ queryKey: ['admin', 'floors', selectedPropertyId] });
      }
    },
    [queryClient, selectedPropertyId],
  );

  const handlePropertyChange = (propertyId: string) => {
    if (propertyId === selectedPropertyId) return;
    setSelectedPropertyId(propertyId);
    setSelectedFloorId(null);
    setNewFloorOpen(false);
    setNewFloorName('');
    setFloorFormError(null);
    clearLayoutState();
  };

  const handleFloorChange = (floorId: string) => {
    if (floorId === selectedFloorId) return;
    setSelectedFloorId(floorId);
    clearLayoutState();
  };

  const handleLayoutChange = (next: FloorPlanLayout) => {
    setEditorState((previous) => {
      if (!previous) return previous;
      return {
        ...previous,
        canvasWidth: next.canvasWidth,
        canvasHeight: next.canvasHeight,
        rooms: next.rooms,
      };
    });
    setDirty(true);
    setNotice(null);
  };

  const handleSave = async () => {
    if (!activeEditor || saving || publishing) return;
    setSaving(true);
    setNotice(null);
    try {
      const saved = await adminApi.saveLayout(
        activeEditor.floor.id,
        activeEditor.version,
        layoutFromData(activeEditor),
        requireCsrf(),
      );
      applyServerLayout(saved);
      setNotice({
        message: `Draft saved as version ${saved.version}. Publish when you are ready for guests to see it.`,
        tone: 'info',
      });
    } catch (error) {
      setNotice({ message: errorMessage(error), tone: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handlePublish = async () => {
    if (!activeEditor || saving || publishing) return;
    setPublishing(true);
    setNotice(null);
    try {
      let version = activeEditor.version;
      if (dirty) {
        const saved = await adminApi.saveLayout(
          activeEditor.floor.id,
          activeEditor.version,
          layoutFromData(activeEditor),
          requireCsrf(),
        );
        applyServerLayout(saved);
        version = saved.version;
      }
      if (version <= 0) {
        setNotice({ message: 'Add at least one room and save a version before publishing.', tone: 'error' });
        return;
      }
      const published = await adminApi.publishLayout(activeEditor.floor.id, version, requireCsrf());
      applyServerLayout(published);
      setNotice({
        message: `Published version ${published.version}. The public floor plan now shows this layout.`,
        tone: 'info',
      });
    } catch (error) {
      setNotice({ message: errorMessage(error), tone: 'error' });
    } finally {
      setPublishing(false);
    }
  };

  const handleCreateFloor = async (event: FormEvent) => {
    event.preventDefault();
    if (!selectedPropertyId || creatingFloor) return;
    setCreatingFloor(true);
    setFloorFormError(null);
    try {
      const floor = await adminApi.createFloor(selectedPropertyId, newFloorName.trim(), requireCsrf());
      queryClient.setQueryData<AdminFloor[]>(['admin', 'floors', selectedPropertyId], (existing) => {
        const list = existing ?? [];
        return [...list, floor].sort(
          (a, b) => a.displayOrder - b.displayOrder || a.name.localeCompare(b.name) || a.id.localeCompare(b.id),
        );
      });
      setSelectedFloorId(floor.id);
      clearLayoutState();
      setNewFloorName('');
      setNewFloorOpen(false);
      void queryClient.invalidateQueries({ queryKey: ['admin', 'floors', selectedPropertyId] });
    } catch (error) {
      setFloorFormError(errorMessage(error));
    } finally {
      setCreatingFloor(false);
    }
  };

  const loading =
    propertiesQuery.isLoading ||
    (Boolean(selectedPropertyId) && floorsQuery.isLoading) ||
    (Boolean(selectedFloorId) && layoutQuery.isLoading && !activeEditor);
  const loadError = propertiesQuery.error
    ? errorMessage(propertiesQuery.error)
    : floorsQuery.error
      ? errorMessage(floorsQuery.error)
      : layoutQuery.error && !activeEditor
        ? errorMessage(layoutQuery.error)
        : null;

  return (
    <div className="site site--admin">
      <AdminHeader />

      <main className="admin-page">
        <div className="admin-page__heading">
          <div>
            <p className="eyebrow">Admin workspace</p>
            <h1>Interactive room floor plans</h1>
            <p className="admin-page__lead">
              Arrange room blocks on a simple 2D grid. Saving creates a new version; only a published version is visible to guests.
              Room colors and labels always come from live occupancy, maintenance, and room data.
            </p>
          </div>
        </div>

        <section className="admin-controls" aria-label="Floor plan selection">
          <div className="control-field">
            <label htmlFor="admin-property">Property</label>
            <select
              id="admin-property"
              value={selectedPropertyId ?? ''}
              onChange={(event) => handlePropertyChange(event.target.value)}
              disabled={properties.length === 0}
            >
              {properties.length === 0 && <option value="">No properties available</option>}
              {properties.map((property: AdminProperty) => (
                <option key={property.id} value={property.id}>{property.name}</option>
              ))}
            </select>
          </div>
          <FloorSelector floors={floors} value={selectedFloorId} onChange={handleFloorChange} disabled={floors.length === 0} />
          <div className="admin-controls__floor-action">
            <button
              type="button"
              className="fp-button fp-button--secondary fp-button--compact"
              onClick={() => {
                setNewFloorOpen((open) => !open);
                setFloorFormError(null);
              }}
              disabled={!selectedPropertyId}
            >
              {newFloorOpen ? 'Cancel new floor' : '+ New floor'}
            </button>
            {selectedProperty && (
              <span className="fp-chip fp-chip--readonly">
                {selectedProperty.isPublic ? 'Public property' : 'Private property'}
              </span>
            )}
          </div>
        </section>

        {newFloorOpen && selectedPropertyId && (
          <form className="new-floor-form" onSubmit={handleCreateFloor} aria-label="Create floor">
            <div className="fp-field">
              <label htmlFor="new-floor-name">New floor name</label>
              <input
                id="new-floor-name"
                value={newFloorName}
                maxLength={60}
                placeholder="e.g. Third Floor"
                onChange={(event) => setNewFloorName(event.target.value)}
                required
              />
            </div>
            <button type="submit" className="fp-button fp-button--primary fp-button--compact" disabled={creatingFloor}>
              {creatingFloor ? 'Creating…' : 'Create floor'}
            </button>
            {floorFormError && <div className="fp-alert fp-alert--error" role="alert">{floorFormError}</div>}
          </form>
        )}

        {loadError && (
          <div className="state-card state-card--error" role="alert">
            <h2>{layoutQuery.error && !activeEditor ? 'Could not load this floor plan' : 'Could not load floor plan data'}</h2>
            <p>{loadError}</p>
            <button
              type="button"
              className="fp-button fp-button--primary"
              onClick={() => {
                if (propertiesQuery.error) void propertiesQuery.refetch();
                else if (floorsQuery.error) void floorsQuery.refetch();
                else void layoutQuery.refetch();
              }}
            >
              Try again
            </button>
          </div>
        )}

        {loading && !loadError && (
          <div className="state-card" role="status">
            <div className="fp-spinner" aria-hidden="true" />
            <h2>Loading workspace…</h2>
          </div>
        )}

        {!loading && !loadError && propertiesQuery.isSuccess && properties.length === 0 && (
          <div className="state-card">
            <span className="state-card__icon" aria-hidden="true">⌂</span>
            <h2>No properties assigned</h2>
            <p>This account does not have access to any property yet. Ask an administrator to assign one.</p>
          </div>
        )}

        {!loading && !loadError && selectedPropertyId && floorsQuery.isSuccess && floors.length === 0 && (
          <div className="state-card">
            <span className="state-card__icon" aria-hidden="true">▤</span>
            <h2>No floors yet</h2>
            <p>Create the first floor, then add existing rooms from that floor to the layout.</p>
            {!newFloorOpen && (
              <button type="button" className="fp-button fp-button--primary" onClick={() => setNewFloorOpen(true)}>
                + Create a floor
              </button>
            )}
          </div>
        )}

        {activeEditor && layout && selectedFloorId && floorsQuery.isSuccess && (
          <FloorPlanEditor
            floorId={selectedFloorId}
            layout={layout}
            availableRooms={availableRooms}
            selectedRoomId={selectedRoomId}
            versionInfo={{
              version: activeEditor.version,
              publishedVersion: activeEditor.publishedVersion,
              isPublished: activeEditor.isPublished,
              updatedAt: activeEditor.updatedAt,
            }}
            dirty={dirty}
            saving={saving}
            publishing={publishing}
            notice={notice?.message ?? null}
            noticeTone={notice?.tone ?? 'info'}
            onLayoutChange={handleLayoutChange}
            onSelectRoom={setSelectedRoomId}
            onRoomClick={roomDrawer.openRoom}
            onSave={handleSave}
            onPublish={handlePublish}
          />
        )}

        {activeEditor && layout && selectedFloorId && floorsQuery.isSuccess && (
          <div className="admin-page__foot">
            <RoomStatusLegend />
            <p>
              Layout status is derived from room, reservation/lease, and maintenance records. A floor plan block never stores its own editable status.
            </p>
          </div>
        )}
      </main>

      <RoomDetailDrawer
        open={Boolean(roomDrawer.drawerRoomId)}
        detail={roomDrawer.detail}
        loading={roomDrawer.loading}
        error={roomDrawer.error}
        onClose={roomDrawer.closeRoom}
        onRetry={roomDrawer.retry}
        onEditRoom={roomDrawer.editRoom}
        onAddTenant={roomDrawer.addTenant}
        onApproveReservation={roomDrawer.approveReservation}
        onCheckIn={roomDrawer.checkIn}
        onCheckOut={roomDrawer.checkOut}
        onCancelReservation={roomDrawer.cancelReservation}
        onCreateMaintenance={roomDrawer.createMaintenance}
        onResolveMaintenance={roomDrawer.resolveMaintenance}
      />
    </div>
  );
}

export default AdminFloorPlanPage;
