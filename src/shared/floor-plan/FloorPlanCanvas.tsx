import { useId, type PointerEvent as ReactPointerEvent, type ReactNode, type RefObject } from 'react';

export interface FloorPlanViewBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface FloorPlanCanvasProps {
  canvasWidth: number;
  canvasHeight: number;
  viewBox: FloorPlanViewBox;
  svgRef: RefObject<SVGSVGElement | null>;
  children: ReactNode;
  ariaLabel: string;
  onPointerDown: (event: ReactPointerEvent<SVGSVGElement>) => void;
  onPointerMove: (event: ReactPointerEvent<SVGSVGElement>) => void;
  onPointerUp: (event: ReactPointerEvent<SVGSVGElement>) => void;
  onPointerCancel: (event: ReactPointerEvent<SVGSVGElement>) => void;
}

/**
 * The single SVG rendering surface. It contains no data fetching, API calls,
 * or authorization logic; it only owns the grid, viewBox, and pointer plumbing.
 */
export function FloorPlanCanvas({
  canvasWidth,
  canvasHeight,
  viewBox,
  svgRef,
  children,
  ariaLabel,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onPointerCancel,
}: FloorPlanCanvasProps) {
  const patternId = `grid-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  return (
    <div className="fp-canvas-shell">
      <svg
        ref={svgRef}
        className="fp-canvas"
        data-testid="floor-plan-canvas"
        viewBox={`${viewBox.x} ${viewBox.y} ${viewBox.width} ${viewBox.height}`}
        preserveAspectRatio="xMidYMid meet"
        role="application"
        aria-label={ariaLabel}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
      >
        <defs>
          <pattern id={patternId} width="40" height="40" patternUnits="userSpaceOnUse">
            <path d="M 40 0 L 0 0 0 40" fill="none" stroke="#dbe3ea" strokeWidth="1" />
          </pattern>
        </defs>
        <rect
          data-floor-background="true"
          x={viewBox.x}
          y={viewBox.y}
          width={viewBox.width}
          height={viewBox.height}
          fill={`url(#${patternId})`}
          className="fp-canvas__surface"
        />
        <rect
          x="0"
          y="0"
          width={canvasWidth}
          height={canvasHeight}
          rx="10"
          className="fp-canvas__boundary"
          pointerEvents="none"
        />
        <g>{children}</g>
      </svg>
    </div>
  );
}

