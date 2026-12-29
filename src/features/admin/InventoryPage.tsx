import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AdminHeader } from '../../app/AdminHeader';
import { useAuth } from '../../app/auth';
import { errorMessage } from '../../shared/api/client';
import { ROOM_STATUS_META, statusLabel } from '../../shared/floor-plan/constants';
import { RoomDetailDrawer } from '../../shared/floor-plan/RoomDetailDrawer';
import { formatIDR } from '../../shared/lib/format';
import type { AdminFloor, AdminProperty, CreatePropertyInput } from './admin-api';
import { adminApi } from './admin-api';
import { useRoomDrawer } from './useRoomDrawer';

const splitList = (value: string): string[] =>
  value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);

function sortProperties(properties: AdminProperty[]): AdminProperty[] {
  return [...properties].sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
}

function sortFloors(floors: AdminFloor[]): AdminFloor[] {
  return [...floors].sort(
    (a, b) => a.displayOrder - b.displayOrder || a.name.localeCompare(b.name) || a.id.localeCompare(b.id),
  );
}

const emptyPropertyForm = (): CreatePropertyInput => ({
  code: '',
  name: '',
  addressLine1: '',
  city: '',
  isPublic: false,
});

/**
 * Staff inventory onboarding. Properties, floors, and rooms are created through
 * their owning modules; this page never writes into floor-plan layout tables.
 * Room detail/action forms reuse the same drawer and hook as the designer.
 */
export function InventoryPage() {
  const { csrfToken, user } = useAuth();
  const queryClient = useQueryClient();
  const isAdmin = user?.role === 'ADMIN';

  const [selectedPropertyId, setSelectedPropertyId] = useState<string | null>(null);
  const [newPropertyOpen, setNewPropertyOpen] = useState(false);
  const [propertyForm, setPropertyForm] = useState<CreatePropertyInput>(emptyPropertyForm);
  const [propertyFormError, setPropertyFormError] = useState<string | null>(null);
  const [propertyBusy, setPropertyBusy] = useState<string | null>(null);
  const [pageError, setPageError] = useState<string | null>(null);
  const [editingProperty, setEditingProperty] = useState(false);
  const [editPropertyForm, setEditPropertyForm] = useState({
    name: '',
    addressLine1: '',
    city: '',
    isPublic: false,
  });

  const [newFloorOpen, setNewFloorOpen] = useState(false);
  const [newFloorName, setNewFloorName] = useState('');
  const [floorFormError, setFloorFormError] = useState<string | null>(null);
  const [creatingFloor, setCreatingFloor] = useState(false);

  const [roomFormFloorId, setRoomFormFloorId] = useState<string | null>(null);
  const [roomForm, setRoomForm] = useState({
    roomNumber: '',
    roomType: 'Standard',
    monthlyRent: '',
    facilities: 'Wi-Fi, Desk',
    images: '',
    notes: '',
  });
  const [roomFormError, setRoomFormError] = useState<string | null>(null);
  const [roomCreating, setRoomCreating] = useState(false);

  const propertiesQuery = useQuery({
    queryKey: ['admin', 'properties'],
    queryFn: adminApi.listProperties,
  });
  const properties = useMemo(() => propertiesQuery.data ?? [], [propertiesQuery.data]);

  useEffect(() => {
    if (!propertiesQuery.data) return;
    if (selectedPropertyId && properties.some((property) => property.id === selectedPropertyId)) return;
    const initial = properties.find((property) => property.isPublic) ?? properties[0];
    setSelectedPropertyId(initial?.id ?? null);
  }, [properties, propertiesQuery.data, selectedPropertyId]);

  const floorsQuery = useQuery({
    queryKey: ['admin', 'floors', selectedPropertyId],
    queryFn: () => adminApi.listFloors(selectedPropertyId as string),
    enabled: Boolean(selectedPropertyId),
  });
  const floors = useMemo(() => floorsQuery.data ?? [], [floorsQuery.data]);

  const roomsQuery = useQuery({
    queryKey: ['admin', 'rooms', selectedPropertyId],
    queryFn: () => adminApi.listRooms(selectedPropertyId as string),
    enabled: Boolean(selectedPropertyId),
  });
  const rooms = useMemo(() => roomsQuery.data ?? [], [roomsQuery.data]);

  const selectedProperty = properties.find((property) => property.id === selectedPropertyId) ?? null;
  const roomsByFloor = useMemo(() => {
    const map = new Map<string, typeof rooms>();
    for (const room of rooms) {
      const existing = map.get(room.floorId) ?? [];
      existing.push(room);
      map.set(room.floorId, existing);
    }
    return map;
  }, [rooms]);

  const onRoomMutated = useCallback(() => {
    if (!selectedPropertyId) return;
    void queryClient.invalidateQueries({ queryKey: ['admin', 'rooms', selectedPropertyId] });
    void queryClient.invalidateQueries({ queryKey: ['admin', 'layout'] });
    void queryClient.invalidateQueries({ queryKey: ['public', 'layout'] });
    void queryClient.invalidateQueries({ queryKey: ['public', 'room'] });
    void queryClient.invalidateQueries({ queryKey: ['public', 'properties'] });
    void queryClient.invalidateQueries({ queryKey: ['public', 'floors'] });
  }, [queryClient, selectedPropertyId]);

  const roomDrawer = useRoomDrawer({ csrfToken, onRoomMutated });

  const ensureCsrf = useCallback(() => {
    if (!csrfToken) throw new Error('Your session has expired. Sign in again.');
    return csrfToken;
  }, [csrfToken]);

  const invalidatePropertySurfaces = useCallback(
    (propertyId: string) => {
      void queryClient.invalidateQueries({ queryKey: ['admin', 'layout'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'rooms', propertyId] });
      void queryClient.invalidateQueries({ queryKey: ['public', 'properties'] });
      void queryClient.invalidateQueries({ queryKey: ['public', 'floors', propertyId] });
      void queryClient.invalidateQueries({ queryKey: ['public', 'layout'] });
      void queryClient.invalidateQueries({ queryKey: ['public', 'room'] });
    },
    [queryClient],
  );

  const selectProperty = (propertyId: string) => {
    setSelectedPropertyId(propertyId);
    roomDrawer.closeRoom();
    setEditingProperty(false);
    setNewFloorOpen(false);
    setRoomFormFloorId(null);
    setPageError(null);
    setFloorFormError(null);
    setRoomFormError(null);
  };

  const submitNewProperty = async (event: FormEvent) => {
    event.preventDefault();
    if (propertyBusy) return;
    setPropertyBusy('create');
    setPropertyFormError(null);
    try {
      const created = await adminApi.createProperty(
        {
          ...propertyForm,
          code: propertyForm.code.trim().toUpperCase(),
          name: propertyForm.name.trim(),
          addressLine1: propertyForm.addressLine1?.trim() ?? '',
          city: propertyForm.city?.trim() ?? '',
        },
        ensureCsrf(),
      );
      queryClient.setQueryData<AdminProperty[]>(['admin', 'properties'], (existing) =>
        sortProperties([...(existing ?? []), created]),
      );
      setSelectedPropertyId(created.id);
      setPropertyForm(emptyPropertyForm());
      setNewPropertyOpen(false);
      setEditingProperty(false);
      setNewFloorOpen(false);
      setRoomFormFloorId(null);
      roomDrawer.closeRoom();
      void queryClient.invalidateQueries({ queryKey: ['admin', 'properties'] });
      void queryClient.invalidateQueries({ queryKey: ['public', 'properties'] });
    } catch (error) {
      setPropertyFormError(errorMessage(error));
    } finally {
      setPropertyBusy(null);
    }
  };

  const startEditingProperty = () => {
    if (!selectedProperty) return;
    setEditPropertyForm({
      name: selectedProperty.name,
      addressLine1: selectedProperty.addressLine1,
      city: selectedProperty.city,
      isPublic: selectedProperty.isPublic,
    });
    setPropertyFormError(null);
    setEditingProperty(true);
    setNewPropertyOpen(false);
  };

  const submitPropertyEdit = async (event: FormEvent) => {
    event.preventDefault();
    if (!selectedProperty || propertyBusy) return;
    setPropertyBusy('edit');
    setPropertyFormError(null);
    try {
      const updated = await adminApi.updateProperty(
        selectedProperty.id,
        {
          name: editPropertyForm.name.trim(),
          addressLine1: editPropertyForm.addressLine1.trim(),
          city: editPropertyForm.city.trim(),
          isPublic: editPropertyForm.isPublic,
        },
        ensureCsrf(),
      );
      queryClient.setQueryData<AdminProperty[]>(['admin', 'properties'], (existing) =>
        sortProperties((existing ?? []).map((item) => (item.id === updated.id ? updated : item))),
      );
      invalidatePropertySurfaces(updated.id);
      setEditingProperty(false);
    } catch (error) {
      setPropertyFormError(errorMessage(error));
    } finally {
      setPropertyBusy(null);
    }
  };

  const togglePropertyVisibility = async () => {
    if (!selectedProperty || propertyBusy) return;
    setPropertyBusy('toggle');
    setPageError(null);
    try {
      const updated = await adminApi.updateProperty(
        selectedProperty.id,
        { isPublic: !selectedProperty.isPublic },
        ensureCsrf(),
      );
      queryClient.setQueryData<AdminProperty[]>(['admin', 'properties'], (existing) =>
        sortProperties((existing ?? []).map((item) => (item.id === updated.id ? updated : item))),
      );
      invalidatePropertySurfaces(updated.id);
    } catch (error) {
      setPageError(errorMessage(error));
    } finally {
      setPropertyBusy(null);
    }
  };

  const submitNewFloor = async (event: FormEvent) => {
    event.preventDefault();
    if (!selectedPropertyId || creatingFloor) return;
    setCreatingFloor(true);
    setFloorFormError(null);
    try {
      const floor = await adminApi.createFloor(selectedPropertyId, newFloorName.trim(), ensureCsrf());
      queryClient.setQueryData<AdminFloor[]>(['admin', 'floors', selectedPropertyId], (existing) =>
        sortFloors([...(existing ?? []), floor]),
      );
      setNewFloorName('');
      setNewFloorOpen(false);
      void queryClient.invalidateQueries({ queryKey: ['admin', 'floors', selectedPropertyId] });
    } catch (error) {
      setFloorFormError(errorMessage(error));
    } finally {
      setCreatingFloor(false);
    }
  };

  const startAddingRoom = (floorId: string) => {
    setRoomFormFloorId(floorId);
    setRoomForm({ roomNumber: '', roomType: 'Standard', monthlyRent: '', facilities: 'Wi-Fi, Desk', images: '', notes: '' });
    setRoomFormError(null);
  };

  const submitNewRoom = async (event: FormEvent, floorId: string) => {
    event.preventDefault();
    if (!selectedPropertyId || roomCreating) return;
    const rent = Number(roomForm.monthlyRent);
    if (!Number.isFinite(rent) || rent <= 0) {
      setRoomFormError('Monthly rent must be a positive whole IDR amount.');
      return;
    }
    setRoomCreating(true);
    setRoomFormError(null);
    try {
      await adminApi.createRoom(
        selectedPropertyId,
        {
          floorId,
          roomNumber: roomForm.roomNumber.trim(),
          roomType: roomForm.roomType.trim(),
          monthlyRent: Math.round(rent),
          facilities: splitList(roomForm.facilities),
          images: splitList(roomForm.images),
          notes: roomForm.notes.trim(),
        },
        ensureCsrf(),
      );
      setRoomFormFloorId(null);
      void queryClient.invalidateQueries({ queryKey: ['admin', 'rooms', selectedPropertyId] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'floors', selectedPropertyId] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'layout'] });
    } catch (error) {
      setRoomFormError(errorMessage(error));
    } finally {
      setRoomCreating(false);
    }
  };

  const loading =
    propertiesQuery.isLoading ||
    (Boolean(selectedPropertyId) && (floorsQuery.isLoading || roomsQuery.isLoading));
  const queryError = propertiesQuery.error || floorsQuery.error || roomsQuery.error;
  const errorText = queryError ? errorMessage(queryError) : null;

  return (
    <div className="site site--admin">
      <AdminHeader />
      <main className="admin-page inventory-page">
        <div className="admin-page__heading">
          <div>
            <p className="eyebrow">Admin workspace</p>
            <h1>Property &amp; room inventory</h1>
            <p className="admin-page__lead">
              Onboard properties, floors, and rooms without seed data. Once a room exists, open the floor plan designer to
              place it, then publish the plan for guests. Room status and tenant/finance data remain owned by their modules.
            </p>
          </div>
        </div>

        <section className="admin-controls" aria-label="Inventory property selection">
          <div className="control-field">
            <label htmlFor="inventory-property">Property</label>
            <select
              id="inventory-property"
              value={selectedPropertyId ?? ''}
              onChange={(event) => selectProperty(event.target.value)}
              disabled={properties.length === 0}
            >
              {properties.length === 0 && <option value="">No properties yet</option>}
              {properties.map((property) => (
                <option key={property.id} value={property.id}>{property.name}</option>
              ))}
            </select>
          </div>
          {isAdmin && (
            <div className="admin-controls__floor-action">
              <button
                type="button"
                className="fp-button fp-button--primary fp-button--compact"
                onClick={() => {
                  setNewPropertyOpen((open) => !open);
                  setEditingProperty(false);
                  setPropertyFormError(null);
                }}
              >
                {newPropertyOpen ? 'Cancel new property' : '+ New property'}
              </button>
            </div>
          )}
        </section>

        {isAdmin && newPropertyOpen && (
          <form className="inventory-form card-panel" onSubmit={submitNewProperty} aria-label="Create property">
            <div className="inventory-form__head">
              <div>
                <h2>Create a property</h2>
                <p>A property is the top-level scope for floors, rooms, tenants, and finance.</p>
              </div>
            </div>
            <div className="fp-field-grid fp-field-grid--two">
              <div className="fp-field">
                <label htmlFor="new-property-code">Property code</label>
                <input
                  id="new-property-code"
                  value={propertyForm.code}
                  onChange={(event) => setPropertyForm({ ...propertyForm, code: event.target.value })}
                  maxLength={12}
                  placeholder="e.g. MELATI"
                  required
                />
                <small>2–12 uppercase letters or digits; immutable after creation.</small>
              </div>
              <div className="fp-field">
                <label htmlFor="new-property-name">Property name</label>
                <input
                  id="new-property-name"
                  value={propertyForm.name}
                  onChange={(event) => setPropertyForm({ ...propertyForm, name: event.target.value })}
                  maxLength={120}
                  placeholder="e.g. Kost Melati"
                  required
                />
              </div>
              <div className="fp-field">
                <label htmlFor="new-property-address">Address line</label>
                <input
                  id="new-property-address"
                  value={propertyForm.addressLine1 ?? ''}
                  onChange={(event) => setPropertyForm({ ...propertyForm, addressLine1: event.target.value })}
                  maxLength={200}
                />
              </div>
              <div className="fp-field">
                <label htmlFor="new-property-city">City</label>
                <input
                  id="new-property-city"
                  value={propertyForm.city ?? ''}
                  onChange={(event) => setPropertyForm({ ...propertyForm, city: event.target.value })}
                  maxLength={120}
                />
              </div>
            </div>
            <label className="fp-checkbox">
              <input
                type="checkbox"
                checked={Boolean(propertyForm.isPublic)}
                onChange={(event) => setPropertyForm({ ...propertyForm, isPublic: event.target.checked })}
              />
              <span>
                Make this property public
                <small>Guests still see nothing until at least one floor plan is published.</small>
              </span>
            </label>
            {propertyFormError && <div className="fp-alert fp-alert--error" role="alert">{propertyFormError}</div>}
            <div className="inventory-form__actions">
              <button type="button" className="fp-button fp-button--secondary" onClick={() => setNewPropertyOpen(false)}>
                Cancel
              </button>
              <button type="submit" className="fp-button fp-button--primary" disabled={propertyBusy !== null}>
                {propertyBusy === 'create' ? 'Creating…' : 'Create property'}
              </button>
            </div>
          </form>
        )}

        {pageError && <div className="fp-alert fp-alert--error" role="alert">{pageError}</div>}
        {errorText && (
          <div className="state-card state-card--error" role="alert">
            <h2>Could not load inventory</h2>
            <p>{errorText}</p>
            <button
              type="button"
              className="fp-button fp-button--primary"
              onClick={() => {
                if (propertiesQuery.error) void propertiesQuery.refetch();
                else if (floorsQuery.error) void floorsQuery.refetch();
                else void roomsQuery.refetch();
              }}
            >
              Try again
            </button>
          </div>
        )}
        {loading && !errorText && (
          <div className="state-card" role="status">
            <div className="fp-spinner" aria-hidden="true" />
            <h2>Loading inventory…</h2>
          </div>
        )}
        {!loading && !errorText && propertiesQuery.isSuccess && properties.length === 0 && !newPropertyOpen && (
          <div className="state-card">
            <span className="state-card__icon" aria-hidden="true">⌂</span>
            <h2>{isAdmin ? 'No properties yet' : 'No properties assigned'}</h2>
            <p>
              {isAdmin
                ? 'Create the first property to begin onboarding floors and rooms.'
                : 'This account does not have access to any property yet. Ask an administrator to assign one.'}
            </p>
            {isAdmin && (
              <button type="button" className="fp-button fp-button--primary" onClick={() => setNewPropertyOpen(true)}>
                + Create property
              </button>
            )}
          </div>
        )}

        {!loading && !errorText && selectedProperty && (
          <>
            <section className="inventory-property card-panel" aria-labelledby="selected-property-heading">
              <div>
                <p className="eyebrow">Selected property</p>
                <h2 id="selected-property-heading">{selectedProperty.name}</h2>
                <p className="inventory-property__meta">
                  {selectedProperty.code} · {selectedProperty.addressLine1 || 'No address'}
                  {selectedProperty.city ? `, ${selectedProperty.city}` : ''}
                </p>
              </div>
              <div className="inventory-property__actions">
                <span className={`fp-chip${selectedProperty.isPublic ? '' : ' fp-chip--readonly'}`}>
                  {selectedProperty.isPublic ? 'Public property' : 'Private property'}
                </span>
                {isAdmin && (
                  <>
                    <button
                      type="button"
                      className="fp-button fp-button--secondary fp-button--compact"
                      onClick={togglePropertyVisibility}
                      disabled={propertyBusy !== null}
                    >
                      {propertyBusy === 'toggle'
                        ? 'Updating…'
                        : selectedProperty.isPublic
                          ? 'Make private'
                          : 'Make public'}
                    </button>
                    <button type="button" className="fp-button fp-button--ghost fp-button--compact" onClick={startEditingProperty}>
                      Edit details
                    </button>
                  </>
                )}
              </div>
            </section>

            {isAdmin && editingProperty && (
              <form className="inventory-form card-panel" onSubmit={submitPropertyEdit} aria-label="Edit property">
                <div className="inventory-form__head">
                  <div>
                    <h2>Edit property details</h2>
                    <p>Code is immutable. Timezone/currency settings are outside this inventory slice.</p>
                  </div>
                </div>
                <div className="fp-field-grid fp-field-grid--two">
                  <div className="fp-field">
                    <label htmlFor="edit-property-name">Property name</label>
                    <input
                      id="edit-property-name"
                      value={editPropertyForm.name}
                      maxLength={120}
                      required
                      onChange={(event) => setEditPropertyForm({ ...editPropertyForm, name: event.target.value })}
                    />
                  </div>
                  <div className="fp-field">
                    <label htmlFor="edit-property-address">Address line</label>
                    <input
                      id="edit-property-address"
                      value={editPropertyForm.addressLine1}
                      maxLength={200}
                      onChange={(event) => setEditPropertyForm({ ...editPropertyForm, addressLine1: event.target.value })}
                    />
                  </div>
                  <div className="fp-field">
                    <label htmlFor="edit-property-city">City</label>
                    <input
                      id="edit-property-city"
                      value={editPropertyForm.city}
                      maxLength={120}
                      onChange={(event) => setEditPropertyForm({ ...editPropertyForm, city: event.target.value })}
                    />
                  </div>
                </div>
                <label className="fp-checkbox">
                  <input
                    type="checkbox"
                    checked={editPropertyForm.isPublic}
                    onChange={(event) => setEditPropertyForm({ ...editPropertyForm, isPublic: event.target.checked })}
                  />
                  <span>Public property<small>Published floor plans become visible to guests.</small></span>
                </label>
                {propertyFormError && <div className="fp-alert fp-alert--error" role="alert">{propertyFormError}</div>}
                <div className="inventory-form__actions">
                  <button type="button" className="fp-button fp-button--secondary" onClick={() => setEditingProperty(false)}>
                    Cancel
                  </button>
                  <button type="submit" className="fp-button fp-button--primary" disabled={propertyBusy !== null}>
                    {propertyBusy === 'edit' ? 'Saving…' : 'Save property'}
                  </button>
                </div>
              </form>
            )}

            <div className="inventory-section-head">
              <div>
                <h2>Floors &amp; rooms</h2>
                <p>Create floors here or in the floor plan designer. Rooms are created under a floor.</p>
              </div>
              <button
                type="button"
                className="fp-button fp-button--secondary fp-button--compact"
                onClick={() => {
                  setNewFloorOpen((open) => !open);
                  setFloorFormError(null);
                }}
              >
                {newFloorOpen ? 'Cancel new floor' : '+ New floor'}
              </button>
            </div>

            {newFloorOpen && (
              <form className="inventory-inline-form card-panel" onSubmit={submitNewFloor} aria-label="Create floor">
                <div className="fp-field">
                  <label htmlFor="inventory-new-floor">New floor name</label>
                  <input
                    id="inventory-new-floor"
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

            {floorsQuery.isSuccess && floors.length === 0 && (
              <div className="state-card inventory-empty-state">
                <span className="state-card__icon" aria-hidden="true">▤</span>
                <h2>No floors yet</h2>
                <p>Create the first floor, then add rooms to it.</p>
                {!newFloorOpen && (
                  <button type="button" className="fp-button fp-button--primary" onClick={() => setNewFloorOpen(true)}>
                    + Create floor
                  </button>
                )}
              </div>
            )}

            <div className="inventory-floors">
              {sortFloors(floors).map((floor) => {
                const floorRooms = roomsByFloor.get(floor.id) ?? [];
                const adding = roomFormFloorId === floor.id;
                return (
                  <section key={floor.id} className="inventory-floor card-panel" aria-labelledby={`floor-heading-${floor.id}`}>
                    <div className="inventory-floor__head">
                      <div>
                        <h3 id={`floor-heading-${floor.id}`}>{floor.name}</h3>
                        <p>
                          {floorRooms.length} {floorRooms.length === 1 ? 'room' : 'rooms'}
                          {floor.latestVersion ? ` · layout v${floor.latestVersion}` : ' · no layout yet'}
                          {floor.publishedVersion ? ` · published v${floor.publishedVersion}` : ' · not published'}
                        </p>
                      </div>
                      <button
                        type="button"
                        className="fp-button fp-button--secondary fp-button--compact"
                        onClick={() => (adding ? setRoomFormFloorId(null) : startAddingRoom(floor.id))}
                      >
                        {adding ? 'Cancel add room' : '+ Add room'}
                      </button>
                    </div>

                    {adding && (
                      <form className="inventory-form inventory-form--inset" onSubmit={(event) => submitNewRoom(event, floor.id)} aria-label={`Add room to ${floor.name}`}>
                        <div className="fp-field-grid fp-field-grid--two">
                          <div className="fp-field">
                            <label htmlFor={`room-number-${floor.id}`}>Room number</label>
                            <input
                              id={`room-number-${floor.id}`}
                              value={roomForm.roomNumber}
                              maxLength={20}
                              placeholder="e.g. 301"
                              required
                              onChange={(event) => setRoomForm({ ...roomForm, roomNumber: event.target.value })}
                            />
                          </div>
                          <div className="fp-field">
                            <label htmlFor={`room-type-${floor.id}`}>Room type</label>
                            <input
                              id={`room-type-${floor.id}`}
                              value={roomForm.roomType}
                              maxLength={60}
                              required
                              onChange={(event) => setRoomForm({ ...roomForm, roomType: event.target.value })}
                            />
                          </div>
                          <div className="fp-field">
                            <label htmlFor={`room-rent-${floor.id}`}>Monthly rent (IDR)</label>
                            <input
                              id={`room-rent-${floor.id}`}
                              type="number"
                              min={1}
                              value={roomForm.monthlyRent}
                              required
                              onChange={(event) => setRoomForm({ ...roomForm, monthlyRent: event.target.value })}
                            />
                          </div>
                          <div className="fp-field">
                            <label htmlFor={`room-facilities-${floor.id}`}>Facilities</label>
                            <input
                              id={`room-facilities-${floor.id}`}
                              value={roomForm.facilities}
                              placeholder="Wi-Fi, Desk, AC"
                              onChange={(event) => setRoomForm({ ...roomForm, facilities: event.target.value })}
                            />
                            <small>Comma-separated; these are public-safe details after publishing.</small>
                          </div>
                          <div className="fp-field">
                            <label htmlFor={`room-images-${floor.id}`}>Image paths / URLs</label>
                            <input
                              id={`room-images-${floor.id}`}
                              value={roomForm.images}
                              placeholder="/rooms/room-1.svg"
                              onChange={(event) => setRoomForm({ ...roomForm, images: event.target.value })}
                            />
                            <small>Comma-separated; never put tenant or payment data here.</small>
                          </div>
                          <div className="fp-field">
                            <label htmlFor={`room-notes-${floor.id}`}>Internal notes</label>
                            <input
                              id={`room-notes-${floor.id}`}
                              value={roomForm.notes}
                              maxLength={2000}
                              placeholder="Optional staff-only note"
                              onChange={(event) => setRoomForm({ ...roomForm, notes: event.target.value })}
                            />
                            <small>Never returned by public endpoints.</small>
                          </div>
                        </div>
                        {roomFormError && <div className="fp-alert fp-alert--error" role="alert">{roomFormError}</div>}
                        <div className="inventory-form__actions">
                          <button type="submit" className="fp-button fp-button--primary fp-button--compact" disabled={roomCreating}>
                            {roomCreating ? 'Adding…' : 'Add room'}
                          </button>
                        </div>
                      </form>
                    )}

                    {floorRooms.length > 0 ? (
                      <div className="table-scroll">
                        <table className="data-table inventory-table">
                          <thead>
                            <tr>
                              <th>Room</th>
                              <th>Type</th>
                              <th>Rent / month</th>
                              <th>Status</th>
                              <th>Lifecycle</th>
                              <th><span className="sr-only">Actions</span></th>
                            </tr>
                          </thead>
                          <tbody>
                            {floorRooms.map((room) => {
                              const meta = ROOM_STATUS_META[room.status];
                              return (
                                <tr key={room.id}>
                                  <td><strong>{room.roomNumber}</strong></td>
                                  <td>{room.roomType}</td>
                                  <td>{formatIDR(room.monthlyRent)}</td>
                                  <td>
                                    <span className="fp-badge" style={{ backgroundColor: meta.fill, color: meta.text, borderColor: meta.border }}>
                                      <span className="fp-badge__dot" style={{ backgroundColor: meta.border }} aria-hidden="true" />
                                      {statusLabel(room.status)}
                                    </span>
                                  </td>
                                  <td>{room.lifecycleStatus === 'ACTIVE' ? 'Active' : 'Inactive'}</td>
                                  <td className="inventory-table__actions">
                                    <button
                                      type="button"
                                      className="fp-button fp-button--secondary fp-button--compact"
                                      onClick={() => roomDrawer.openRoom(room.id)}
                                    >
                                      Manage room
                                    </button>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <p className="inventory-floor__empty">No rooms on this floor yet. Use “Add room” to create the first one.</p>
                    )}
                  </section>
                );
              })}
            </div>
          </>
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

export default InventoryPage;
