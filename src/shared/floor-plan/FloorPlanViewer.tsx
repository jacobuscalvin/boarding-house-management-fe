import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  FLOOR_PLAN_HEIGHT,
  FLOOR_PLAN_WIDTH,
} from './constants';
import { FloorPlanCanvas, type FloorPlanViewBox } from './FloorPlanCanvas';
import { FloorPlanRoom, type RoomDragMode } from './FloorPlanRoom';
import {
  clamp,
  moveRoom,
  resizeRoom,
} from './geometry';
import type { FloorPlanLayout, FloorPlanViewerProps } from './types';

const MIN_VIEW_WIDTH = 180;
const ZOOM_STEP = 1.2;

interface InteractionState {
  kind: RoomDragMode;
  roomId: string;
  pointerId: number;
  startClientX: number;
  startClientY: number;
  originalRoom: FloorPlanViewerProps['rooms'][number];
  unitsPerPixelX: number;
  unitsPerPixelY: number;
  moved: boolean;
}

interface PanState {
  pointerId: number;
  startClientX: number;
  startClientY: number;
  startViewBox: FloorPlanViewBox;
  unitsPerPixelX: number;
  unitsPerPixelY: number;
}

function fullViewBox(width: number, height: number): FloorPlanViewBox {
  return { x: 0, y: 0, width, height };
}

/**
 * Shared SVG viewer used by the admin designer and the public guest page.
 * It is deliberately unaware of HTTP, cookies, authorization, and persistence.
 * `editable` is honored only in admin mode; public mode is always read-only.
 */
export function FloorPlanViewer({
  mode,
  floorId = 'floor',
  rooms,
  canvasWidth = FLOOR_PLAN_WIDTH,
  canvasHeight = FLOOR_PLAN_HEIGHT,
  editable = false,
  selectedRoomId = null,
  loading = false,
  error = null,
  emptyMessage = 'No rooms have been placed on this floor plan yet.',
  onRoomClick,
  onRoomSelect,
  onLayoutChange,
}: FloorPlanViewerProps) {
  const canEdit = mode === 'admin' && editable;
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [viewBox, setViewBox] = useState<FloorPlanViewBox>(() => fullViewBox(canvasWidth, canvasHeight));
  const [hoveredRoomId, setHoveredRoomId] = useState<string | null>(null);
  const [panning, setPanning] = useState(false);
  const interactionRef = useRef<InteractionState | null>(null);
  const panRef = useRef<PanState | null>(null);

  useEffect(() => {
    setViewBox(fullViewBox(canvasWidth, canvasHeight));
    setHoveredRoomId(null);
    interactionRef.current = null;
    panRef.current = null;
    setPanning(false);
  }, [floorId, canvasWidth, canvasHeight]);

  const constraints = useMemo(() => ({ width: canvasWidth, height: canvasHeight }), [canvasWidth, canvasHeight]);

  const svgScale = useCallback(() => {
    const svg = svgRef.current;
    const rect = svg?.getBoundingClientRect();
    const widthPx = rect && rect.width > 0 ? rect.width : canvasWidth;
    const heightPx = rect && rect.height > 0 ? rect.height : canvasHeight;
    return { widthPx, heightPx };
  }, [canvasHeight, canvasWidth]);

  const clampViewBox = useCallback(
    (next: FloorPlanViewBox): FloorPlanViewBox => {
      const width = clamp(next.width, MIN_VIEW_WIDTH, canvasWidth);
      const height = (width / canvasWidth) * canvasHeight;
      return {
        x: clamp(next.x, 0, Math.max(0, canvasWidth - width)),
        y: clamp(next.y, 0, Math.max(0, canvasHeight - height)),
        width,
        height,
      };
    },
    [canvasHeight, canvasWidth],
  );

  const clientToLogical = useCallback(
    (clientX: number, clientY: number): { x: number; y: number } | null => {
      const svg = svgRef.current;
      if (!svg) return null;
      const rect = svg.getBoundingClientRect();
      const { widthPx, heightPx } = svgScale();
      const scale = Math.min(widthPx / viewBox.width, heightPx / viewBox.height);
      const renderedWidth = viewBox.width * scale;
      const renderedHeight = viewBox.height * scale;
      const offsetX = (widthPx - renderedWidth) / 2;
      const offsetY = (heightPx - renderedHeight) / 2;
      const rectLeft = rect?.left ?? 0;
      const rectTop = rect?.top ?? 0;
      return {
        x: viewBox.x + (clientX - rectLeft - offsetX) / scale,
        y: viewBox.y + (clientY - rectTop - offsetY) / scale,
      };
    },
    [svgScale, viewBox],
  );

  const zoomAt = useCallback(
    (logicalX: number, logicalY: number, factor: number) => {
      setViewBox((current) => {
        const nextWidth = clamp(current.width / factor, MIN_VIEW_WIDTH, canvasWidth);
        const actualFactor = current.width / nextWidth;
        const nextHeight = current.height / actualFactor;
        const nextX = logicalX - (logicalX - current.x) / actualFactor;
        const nextY = logicalY - (logicalY - current.y) / actualFactor;
        return clampViewBox({ x: nextX, y: nextY, width: nextWidth, height: nextHeight });
      });
    },
    [canvasWidth, clampViewBox],
  );

  const zoomByButton = useCallback(
    (factor: number) => {
      const center = { x: viewBox.x + viewBox.width / 2, y: viewBox.y + viewBox.height / 2 };
      zoomAt(center.x, center.y, factor);
    },
    [viewBox, zoomAt],
  );

  const resetView = useCallback(() => {
    setViewBox(fullViewBox(canvasWidth, canvasHeight));
  }, [canvasHeight, canvasWidth]);

  const zoomPercent = Math.round((canvasWidth / viewBox.width) * 100);

  // Native non-passive wheel listener: React's delegated wheel listeners are
  // passive, which would prevent us from stopping the page scroll while zooming.
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg || loading || error) return;
    const handleWheel = (event: WheelEvent) => {
      event.preventDefault();
      const point = clientToLogical(event.clientX, event.clientY);
      if (!point) return;
      zoomAt(point.x, point.y, event.deltaY < 0 ? 1.12 : 1 / 1.12);
    };
    svg.addEventListener('wheel', handleWheel, { passive: false });
    return () => svg.removeEventListener('wheel', handleWheel);
  }, [clientToLogical, error, loading, zoomAt]);

  const emitRooms = useCallback(
    (nextRooms: FloorPlanViewerProps['rooms']) => {
      const layout: FloorPlanLayout = { canvasWidth, canvasHeight, rooms: nextRooms };
      onLayoutChange?.(layout);
    },
    [canvasHeight, canvasWidth, onLayoutChange],
  );

  const handleRoomPointerDown = useCallback(
    (event: ReactPointerEvent<SVGGElement | SVGRectElement>, roomId: string, kind: RoomDragMode) => {
      if (!canEdit) return;
      const originalRoom = rooms.find((room) => room.roomId === roomId);
      const svg = svgRef.current;
      if (!originalRoom || !svg) return;
      const rect = svg.getBoundingClientRect();
      const widthPx = rect.width > 0 ? rect.width : canvasWidth;
      const heightPx = rect.height > 0 ? rect.height : canvasHeight;
      try {
        svg.setPointerCapture(event.pointerId);
      } catch {
        // jsdom and some embedded browsers do not implement pointer capture.
      }
      interactionRef.current = {
        kind,
        roomId,
        pointerId: event.pointerId,
        startClientX: event.clientX,
        startClientY: event.clientY,
        originalRoom,
        unitsPerPixelX: viewBox.width / widthPx,
        unitsPerPixelY: viewBox.height / heightPx,
        moved: false,
      };
      onRoomSelect?.(roomId);
    },
    [canEdit, canvasHeight, canvasWidth, onRoomSelect, rooms, viewBox.height, viewBox.width],
  );

  const handleBackgroundPointerDown = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (event.button !== 0) return;
    const target = event.target as Element;
    if (target.getAttribute('data-floor-background') !== 'true') return;
    const svg = svgRef.current;
    if (!svg) return;
    const { widthPx, heightPx } = svgScale();
    try {
      svg.setPointerCapture(event.pointerId);
    } catch {
      // See the pointer-capture note above.
    }
    panRef.current = {
      pointerId: event.pointerId,
      startClientX: event.clientX,
      startClientY: event.clientY,
      startViewBox: viewBox,
      unitsPerPixelX: viewBox.width / widthPx,
      unitsPerPixelY: viewBox.height / heightPx,
    };
    setPanning(true);
  };

  const handlePointerMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    const pan = panRef.current;
    if (pan) {
      const next = clampViewBox({
        x: pan.startViewBox.x - (event.clientX - pan.startClientX) * pan.unitsPerPixelX,
        y: pan.startViewBox.y - (event.clientY - pan.startClientY) * pan.unitsPerPixelY,
        width: pan.startViewBox.width,
        height: pan.startViewBox.height,
      });
      setViewBox(next);
      return;
    }
    const interaction = interactionRef.current;
    if (!interaction) return;
    const clientDx = event.clientX - interaction.startClientX;
    const clientDy = event.clientY - interaction.startClientY;
    if (!interaction.moved && Math.hypot(clientDx, clientDy) > 3) {
      interaction.moved = true;
      setHoveredRoomId(null);
    }
    if (!interaction.moved) return;
    const dx = clientDx * interaction.unitsPerPixelX;
    const dy = clientDy * interaction.unitsPerPixelY;
    const nextRoom =
      interaction.kind === 'move'
        ? moveRoom(interaction.originalRoom, dx, dy, constraints)
        : resizeRoom(interaction.originalRoom, dx, dy, constraints);
    emitRooms(rooms.map((room) => (room.roomId === interaction.roomId ? nextRoom : room)));
  };

  const finishPointer = (event: ReactPointerEvent<SVGSVGElement>, cancelled: boolean) => {
    const svg = svgRef.current;
    try {
      svg?.releasePointerCapture(event.pointerId);
    } catch {
      // Pointer capture may never have been acquired.
    }
    if (panRef.current) {
      panRef.current = null;
      setPanning(false);
      return;
    }
    const interaction = interactionRef.current;
    if (!interaction) return;
    interactionRef.current = null;
    if (!cancelled && interaction.kind === 'move' && !interaction.moved) {
      onRoomClick?.(interaction.roomId);
    }
  };

  const handleRoomKeyDown = (event: KeyboardEvent<SVGGElement>, roomId: string) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onRoomSelect?.(roomId);
      onRoomClick?.(roomId);
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      onRoomSelect?.(null);
      return;
    }
    if (!canEdit) return;
    const deltas: Record<string, [number, number]> = {
      ArrowLeft: [-10, 0],
      ArrowRight: [10, 0],
      ArrowUp: [0, -10],
      ArrowDown: [0, 10],
    };
    const delta = deltas[event.key];
    if (!delta) return;
    event.preventDefault();
    const room = rooms.find((item) => item.roomId === roomId);
    if (!room) return;
    const step = event.shiftKey ? 2 : 10;
    const nextRoom = moveRoom(room, Math.sign(delta[0]) * step, Math.sign(delta[1]) * step, constraints);
    emitRooms(rooms.map((item) => (item.roomId === roomId ? nextRoom : item)));
    onRoomSelect?.(roomId);
  };

  const ariaLabel =
    mode === 'admin'
      ? 'Admin room floor plan. Drag rooms to move them; use the properties panel for precise edits.'
      : 'Room floor plan. Select a room to view public room details.';

  if (loading) {
    return (
      <section className="fp-viewer fp-viewer--state" data-mode={mode} aria-busy="true" aria-live="polite">
        <div className="fp-spinner" aria-hidden="true" />
        <p>Loading floor plan…</p>
      </section>
    );
  }

  if (error) {
    return (
      <section className="fp-viewer fp-viewer--state fp-viewer--error" data-mode={mode} role="alert">
        <span className="fp-state-icon" aria-hidden="true">!</span>
        <h3>We couldn’t load this floor plan</h3>
        <p>{error}</p>
      </section>
    );
  }

  return (
    <section
      className={`fp-viewer${panning ? ' is-panning' : ''}`}
      data-mode={mode}
      data-testid="floor-plan-viewer"
      aria-label={mode === 'admin' ? 'Admin floor plan' : 'Public floor plan'}
    >
      <div className="fp-viewer__toolbar">
        <div className="fp-viewer__hint">
          {mode === 'admin' && canEdit ? (
            <>
              <span className="fp-chip">Edit mode</span>
              <span>Drag to move · corner handle to resize · arrow keys nudge</span>
            </>
          ) : (
            <>
              <span className="fp-chip fp-chip--readonly">Read-only</span>
              <span>Select a room to view details</span>
            </>
          )}
        </div>
        <div className="fp-zoom" role="toolbar" aria-label="Floor plan zoom controls">
          <button type="button" onClick={() => zoomByButton(1 / ZOOM_STEP)} aria-label="Zoom out" title="Zoom out">−</button>
          <span className="fp-zoom__value" aria-live="polite">{zoomPercent}%</span>
          <button type="button" onClick={() => zoomByButton(ZOOM_STEP)} aria-label="Zoom in" title="Zoom in">+</button>
          <button type="button" className="fp-zoom__reset" onClick={resetView} title="Reset zoom and pan">Reset</button>
        </div>
      </div>
      <FloorPlanCanvas
        canvasWidth={canvasWidth}
        canvasHeight={canvasHeight}
        viewBox={viewBox}
        svgRef={svgRef}
        ariaLabel={ariaLabel}
        onPointerDown={handleBackgroundPointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={(event) => finishPointer(event, false)}
        onPointerCancel={(event) => finishPointer(event, true)}
      >
        {rooms.map((room) => (
          <FloorPlanRoom
            key={room.roomId}
            room={room}
            selected={selectedRoomId === room.roomId}
            hovered={hoveredRoomId === room.roomId}
            editable={canEdit}
            onClick={(roomId) => {
              onRoomSelect?.(roomId);
              onRoomClick?.(roomId);
            }}
            onHover={setHoveredRoomId}
            onPointerDown={handleRoomPointerDown}
            onKeyDown={handleRoomKeyDown}
          />
        ))}
      </FloorPlanCanvas>
      {rooms.length === 0 && (
        <div className="fp-empty" role="status">
          <span className="fp-empty__icon" aria-hidden="true">⌂</span>
          <h3>No rooms on the plan</h3>
          <p>{emptyMessage}</p>
        </div>
      )}
    </section>
  );
}

export default FloorPlanViewer;
