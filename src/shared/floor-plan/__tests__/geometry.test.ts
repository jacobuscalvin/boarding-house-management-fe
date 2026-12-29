import { describe, expect, it } from 'vitest';
import {
  addRoomToLayout,
  boundingSize,
  clampRoomToCanvas,
  moveRoom,
  resizeRoom,
  rotateRoom,
} from '../geometry';
import type { FloorPlanLayout, FloorPlanRoom, RoomSummary } from '../types';

const canvas = { width: 1000, height: 700 };

function summary(id: string, roomNumber: string): RoomSummary {
  return {
    id,
    propertyId: 'property',
    floorId: 'floor',
    roomNumber,
    roomType: 'Standard',
    monthlyRent: 1500000,
    facilities: ['Wi-Fi'],
    images: [],
    status: 'AVAILABLE',
    isAvailable: true,
  };
}

function room(overrides: Partial<FloorPlanRoom> = {}): FloorPlanRoom {
  return {
    roomId: 'room-1',
    label: '101',
    positionX: 100,
    positionY: 100,
    width: 200,
    height: 120,
    rotation: 0,
    room: summary('room-1', '101'),
    ...overrides,
  };
}

describe('floor plan geometry', () => {
  it('uses swapped bounding dimensions for quarter turns', () => {
    expect(boundingSize({ width: 200, height: 100, rotation: 0 })).toEqual({ width: 200, height: 100 });
    expect(boundingSize({ width: 200, height: 100, rotation: 90 })).toEqual({ width: 100, height: 200 });
    expect(boundingSize({ width: 200, height: 100, rotation: 270 })).toEqual({ width: 100, height: 200 });
  });

  it('moves within canvas bounds', () => {
    expect(moveRoom(room(), 50, 30, canvas)).toMatchObject({ positionX: 150, positionY: 130 });
    expect(moveRoom(room({ positionX: 850, positionY: 550 }), 500, 500, canvas)).toMatchObject({
      positionX: 800,
      positionY: 580,
    });
    expect(moveRoom(room(), -500, -500, canvas)).toMatchObject({ positionX: 0, positionY: 0 });
  });

  it('resizes from the bottom-right corner, including rotated rooms', () => {
    expect(resizeRoom(room(), 50, 20, canvas)).toMatchObject({ width: 250, height: 140 });
    expect(resizeRoom(room(), -500, -500, canvas)).toMatchObject({ width: 40, height: 40 });
    expect(resizeRoom(room({ rotation: 90 }), 50, 20, canvas)).toMatchObject({ width: 220, height: 170 });
  });

  it('keeps a rotated block inside the canvas', () => {
    const rotated = rotateRoom(room({ positionX: 780, positionY: 550, rotation: 0 }), 90, canvas);
    expect(rotated.rotation).toBe(90);
    expect(rotated.positionX + rotated.height).toBeLessThanOrEqual(canvas.width);
    expect(rotated.positionY + rotated.width).toBeLessThanOrEqual(canvas.height);
    expect(rotateRoom(room({ rotation: 45 }), 45, canvas).rotation).toBe(0);
    expect(clampRoomToCanvas(room({ positionX: -30 }), canvas).positionX).toBe(0);
  });

  it('adds an unplaced room once at a free position', () => {
    const layout: FloorPlanLayout = { canvasWidth: 1000, canvasHeight: 700, rooms: [room()] };
    const next = addRoomToLayout(layout, summary('room-2', '102'));
    expect(next.layout.rooms).toHaveLength(2);
    expect(next.placed.roomId).toBe('room-2');
    expect(next.placed.positionX).toBeGreaterThanOrEqual(0);
    expect(next.placed.positionY).toBeGreaterThanOrEqual(0);
    expect(() => addRoomToLayout(next.layout, summary('room-2', '102'))).toThrow(/already/);
  });
});
