import { useEffect, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { SiteHeader } from '../../app/SiteHeader';
import { errorMessage } from '../../shared/api/client';
import { FloorPlanViewer } from '../../shared/floor-plan/FloorPlanViewer';
import { FloorSelector } from '../../shared/floor-plan/FloorSelector';
import { RoomStatusLegend } from '../../shared/floor-plan/RoomStatusLegend';
import { publicApi } from './public-api';

export function PublicFloorPlanPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const propertyParam = searchParams.get('propertyId');
  const floorParam = searchParams.get('floorId');

  const propertiesQuery = useQuery({
    queryKey: ['public', 'properties'],
    queryFn: publicApi.properties,
  });
  const properties = useMemo(() => propertiesQuery.data ?? [], [propertiesQuery.data]);
  const propertyId = properties.some((property) => property.id === propertyParam)
    ? propertyParam
    : properties[0]?.id ?? null;

  useEffect(() => {
    if (!propertiesQuery.data || properties.length === 0) return;
    if (propertyParam === propertyId) return;
    const next = new URLSearchParams(searchParams);
    next.delete('floorId');
    if (propertyId) next.set('propertyId', propertyId);
    setSearchParams(next, { replace: true });
  }, [floorParam, properties.length, propertiesQuery.data, propertyId, propertyParam, searchParams, setSearchParams]);

  const floorsQuery = useQuery({
    queryKey: ['public', 'floors', propertyId],
    queryFn: () => publicApi.floors(propertyId as string),
    enabled: Boolean(propertyId),
  });
  const floors = useMemo(() => floorsQuery.data ?? [], [floorsQuery.data]);
  const floorId = floors.some((floor) => floor.id === floorParam) ? floorParam : floors[0]?.id ?? null;

  useEffect(() => {
    if (!floorsQuery.data || floors.length === 0) return;
    if (floorParam === floorId) return;
    const next = new URLSearchParams(searchParams);
    if (floorId) next.set('floorId', floorId);
    setSearchParams(next, { replace: true });
  }, [floorId, floorParam, floors.length, floorsQuery.data, searchParams, setSearchParams]);

  const layoutQuery = useQuery({
    queryKey: ['public', 'layout', floorId],
    queryFn: () => publicApi.layout(floorId as string),
    enabled: Boolean(floorId),
  });
  const layout = layoutQuery.data;

  const updateProperty = (nextPropertyId: string) => {
    const next = new URLSearchParams();
    next.set('propertyId', nextPropertyId);
    setSearchParams(next, { replace: true });
  };

  const updateFloor = (nextFloorId: string) => {
    const next = new URLSearchParams(searchParams);
    next.set('propertyId', propertyId ?? '');
    next.set('floorId', nextFloorId);
    setSearchParams(next, { replace: true });
  };

  const selectedProperty = properties.find((property) => property.id === propertyId) ?? null;
  const loading =
    propertiesQuery.isLoading ||
    (Boolean(propertyId) && floorsQuery.isLoading) ||
    (Boolean(floorId) && layoutQuery.isLoading);
  const loadError = propertiesQuery.error
    ? errorMessage(propertiesQuery.error)
    : floorsQuery.error
      ? errorMessage(floorsQuery.error)
      : layoutQuery.error
        ? errorMessage(layoutQuery.error)
        : null;

  return (
    <div className="site">
      <SiteHeader />
      <main className="public-page">
        <section className="public-hero">
          <div>
            <p className="eyebrow">Live room availability</p>
            <h1>Find your next room at a glance.</h1>
            <p className="public-hero__lead">
              Explore a simple visual floor plan, select a room, and see its price, facilities, and current availability.
              Tenant and payment information is never shown here.
            </p>
          </div>
          <div className="public-hero__art" aria-hidden="true">
            <div className="mini-room mini-room--green" />
            <div className="mini-room mini-room--blue" />
            <div className="mini-room mini-room--amber" />
            <div className="mini-room mini-room--slate" />
          </div>
        </section>

        <section className="public-controls" aria-label="Choose a floor plan">
          <div className="control-field">
            <label htmlFor="public-property">Property</label>
            <select
              id="public-property"
              value={propertyId ?? ''}
              onChange={(event) => updateProperty(event.target.value)}
              disabled={properties.length === 0}
            >
              {properties.length === 0 && <option value="">No published properties</option>}
              {properties.map((property) => (
                <option key={property.id} value={property.id}>{property.name}</option>
              ))}
            </select>
          </div>
          <FloorSelector floors={floors} value={floorId} onChange={updateFloor} disabled={floors.length === 0} />
          {selectedProperty && (
            <div className="public-controls__address">
              <span className="pin" aria-hidden="true">⌖</span>
              <span>{selectedProperty.addressLine1}{selectedProperty.city ? `, ${selectedProperty.city}` : ''}</span>
            </div>
          )}
        </section>

        {propertiesQuery.isError && (
          <div className="state-card state-card--error" role="alert">
            <h2>Floor plans are unavailable right now</h2>
            <p>{loadError}</p>
            <button type="button" className="fp-button fp-button--primary" onClick={() => propertiesQuery.refetch()}>Try again</button>
          </div>
        )}
        {!propertiesQuery.isError && !loading && properties.length === 0 && (
          <div className="state-card">
            <span className="state-card__icon" aria-hidden="true">⌂</span>
            <h2>No public floor plans yet</h2>
            <p>Published floor plans for public properties will appear here.</p>
          </div>
        )}
        {!propertiesQuery.isError && !loading && properties.length > 0 && floors.length === 0 && (
          <div className="state-card">
            <h2>No published floors for this property</h2>
            <p>Choose another property or check back after the operator publishes a floor plan.</p>
          </div>
        )}
        {loadError && properties.length > 0 && !propertiesQuery.isError && (
          <div className="state-card state-card--error" role="alert">
            <h2>Could not load this floor plan</h2>
            <p>{loadError}</p>
            <button type="button" className="fp-button fp-button--primary" onClick={() => layoutQuery.refetch()}>Try again</button>
          </div>
        )}
        {properties.length > 0 && floorId && (
          <section className="plan-panel" aria-labelledby="plan-title">
            <div className="plan-panel__heading">
              <div>
                <p className="eyebrow">{layout?.property.name ?? selectedProperty?.name ?? 'Floor plan'}</p>
                <h2 id="plan-title">{layout?.floor.name ?? floors.find((floor) => floor.id === floorId)?.name ?? 'Loading floor…'}</h2>
              </div>
              {layout && (
                <span className="fp-chip fp-chip--readonly">
                  Published plan · v{layout.layout.version}
                </span>
              )}
            </div>
            <FloorPlanViewer
              mode="public"
              floorId={floorId}
              rooms={layout?.layout.placements ?? []}
              canvasWidth={layout?.layout.canvasWidth}
              canvasHeight={layout?.layout.canvasHeight}
              loading={layoutQuery.isPending}
              error={layoutQuery.isError ? errorMessage(layoutQuery.error) : null}
              emptyMessage="This published floor plan has no rooms yet."
              onRoomClick={(roomId) => navigate(`/rooms/${roomId}`)}
            />
            <div className="plan-panel__foot">
              <RoomStatusLegend />
              <p>Select any room block to open its public room details.</p>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
