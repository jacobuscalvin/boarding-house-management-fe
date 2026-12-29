import {
  DEFAULT_ROOM_HEIGHT,
  DEFAULT_ROOM_WIDTH,
  FLOOR_PLAN_HEIGHT,
  FLOOR_PLAN_WIDTH,
  MIN_ROOM_HEIGHT,
  MIN_ROOM_WIDTH,
} from './constants';
import type { FloorPlanLayout, FloorPlanRoom, RoomSummary } from './types';

export interface CanvasSize {
  width: number;
  height: number;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

export function boundingSize(room: Pick<FloorPlanRoom, 'width' | 'height' | 'rotation'>): {
  width: number;
  height: number;
} {
  const rotated = Math.abs(room.rotation) % 180 === 90;
  return rotated ? { width: room.height, height: room.width } : { width: room.width, height: room.height };
}

export function displayLabel(room: FloorPlanRoom): string {
  const custom = room.label?.trim();
  return custom && custom.length > 0 ? custom : room.room.roomNumber;
}

export function moveRoom(room: FloorPlanRoom, dx: number, dy: number, canvas: CanvasSize): FloorPlanRoom {
  const bounds = boundingSize(room);
  return {
    ...room,
    positionX: Math.round(clamp(room.positionX + dx, 0, Math.max(0, canvas.width - bounds.width))),
    positionY: Math.round(clamp(room.positionY + dy, 0, Math.max(0, canvas.height - bounds.height))),
  };
}

/**
 * Resizes a block from its bottom-right handle. rotation 90/270 swaps which
 * stored dimension corresponds to the visible width and height.
 */
export function resizeRoom(room: FloorPlanRoom, dx: number, dy: number, canvas: CanvasSize): FloorPlanRoom {
  const rotated = Math.abs(room.rotation) % 180 === 90;
  let width = room.width;
  let height = room.height;
  if (!rotated) {
    width = clamp(room.width + dx, MIN_ROOM_WIDTH, canvas.width - room.positionX);
    height = clamp(room.height + dy, MIN_ROOM_HEIGHT, canvas.height - room.positionY);
  } else {
    height = clamp(room.height + dx, MIN_ROOM_HEIGHT, canvas.width - room.positionX);
    width = clamp(room.width + dy, MIN_ROOM_WIDTH, canvas.height - room.positionY);
  }
  return {
    ...room,
    width: Math.round(Math.max(MIN_ROOM_WIDTH, width)),
    height: Math.round(Math.max(MIN_ROOM_HEIGHT, height)),
  };
}

export function validateRoomBounds(room: FloorPlanRoom, canvas: CanvasSize): boolean {
  const bounds = boundingSize(room);
  return (
    room.width >= MIN_ROOM_WIDTH &&
    room.height >= MIN_ROOM_HEIGHT &&
    room.positionX >= 0 &&
    room.positionY >= 0 &&
    room.positionX + bounds.width <= canvas.width &&
    room.positionY + bounds.height <= canvas.height &&
    [0, 90, 180, 270].includes(room.rotation)
  );
}

export function clampRoomToCanvas(room: FloorPlanRoom, canvas: CanvasSize): FloorPlanRoom {
  const next = {
    ...room,
    width: Math.round(clamp(room.width, MIN_ROOM_WIDTH, canvas.width)),
    height: Math.round(clamp(room.height, MIN_ROOM_HEIGHT, canvas.height)),
    rotation: [0, 90, 180, 270].includes(room.rotation) ? room.rotation : 0,
  };
  const bounds = boundingSize(next);
  return {
    ...next,
    positionX: Math.round(clamp(next.positionX, 0, Math.max(0, canvas.width - bounds.width))),
    positionY: Math.round(clamp(next.positionY, 0, Math.max(0, canvas.height - bounds.height))),
  };
}

export function rotateRoom(room: FloorPlanRoom, rotation: number, canvas: CanvasSize): FloorPlanRoom {
  return clampRoomToCanvas({ ...room, rotation }, canvas);
}

export function defaultCanvas(rooms?: FloorPlanRoom[]): CanvasSize {
  void rooms;
  return { width: FLOOR_PLAN_WIDTH, height: FLOOR_PLAN_HEIGHT };
}

function overlaps(
  a: { x: number; y: number; w: number; h: number },
  b: { x: number; y: number; w: number; h: number },
  gap = 18,
): boolean {
  return !(
    a.x + a.w + gap <= b.x ||
    b.x + b.w + gap <= a.x ||
    a.y + a.h + gap <= b.y ||
    b.y + b.h + gap <= a.y
  );
}

export function findFreeRoomPosition(
  rooms: FloorPlanRoom[],
  width = DEFAULT_ROOM_WIDTH,
  height = DEFAULT_ROOM_HEIGHT,
  canvas: CanvasSize = { width: FLOOR_PLAN_WIDTH, height: FLOOR_PLAN_HEIGHT },
): { x: number; y: number } {
  const margin = 30;
  const stepX = 20;
  const stepY = 20;
  const occupied = rooms.map((room) => {
    const bounds = boundingSize(room);
    return { x: room.positionX, y: room.positionY, w: bounds.width, h: bounds.height };
  });
  for (let y = margin; y + height <= canvas.height - margin; y += stepY) {
    for (let x = margin; x + width <= canvas.width - margin; x += stepX) {
      if (!occupied.some((other) => overlaps({ x, y, w: width, h: height }, other))) {
        return { x, y };
      }
    }
  }
  return { x: margin, y: margin };
}

export function addRoomToLayout(
  layout: FloorPlanLayout,
  room: RoomSummary,
): { layout: FloorPlanLayout; placed: FloorPlanRoom } {
  const existingIds = new Set(layout.rooms.map((item) => item.roomId));
  if (existingIds.has(room.id)) {
    throw new Error('Room is already on this floor plan.');
  }
  const { x, y } = findFreeRoomPosition(layout.rooms, DEFAULT_ROOM_WIDTH, DEFAULT_ROOM_HEIGHT, {
    width: layout.canvasWidth,
    height: layout.canvasHeight,
  });
  const placed: FloorPlanRoom = {
    roomId: room.id,
    label: null,
    positionX: x,
    positionY: y,
    width: DEFAULT_ROOM_WIDTH,
    height: DEFAULT_ROOM_HEIGHT,
    rotation: 0,
    room,
  };
  return { layout: { ...layout, rooms: [...layout.rooms, placed] }, placed };
}

export function updateRoomInLayout(
  layout: FloorPlanLayout,
  roomId: string,
  update: (room: FloorPlanRoom) => FloorPlanRoom,
): FloorPlanLayout {
  return {
    ...layout,
    rooms: layout.rooms.map((room) => (room.roomId === roomId ? update(room) : room)),
  };
}
