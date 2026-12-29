import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { FloorPlanViewer } from '../FloorPlanViewer';
import type { FloorPlanRoom, RoomStatus } from '../types';
import { ROOM_STATUS_META } from '../constants';

function room(roomId: string, roomNumber: string, status: RoomStatus, patch: Partial<FloorPlanRoom> = {}): FloorPlanRoom {
  return {
    roomId,
    label: null,
    positionX: 60,
    positionY: 60,
    width: 230,
    height: 160,
    rotation: 0,
    room: {
      id: roomId,
      propertyId: 'property',
      floorId: 'floor',
      roomNumber,
      roomType: 'Standard',
      monthlyRent: 1500000,
      facilities: [],
      images: [],
      status,
      isAvailable: status === 'AVAILABLE',
    },
    ...patch,
  };
}

function mockSvgRect(svg: SVGElement) {
  vi.spyOn(svg, 'getBoundingClientRect').mockReturnValue({
    x: 0,
    y: 0,
    left: 0,
    top: 0,
    right: 1000,
    bottom: 700,
    width: 1000,
    height: 700,
    toJSON: () => ({}),
  } as DOMRect);
}

describe('FloorPlanViewer', () => {
  it('renders the same room blocks and status colors in public mode, read-only', () => {
    const onRoomClick = vi.fn();
    const rooms = [
      room('r1', '101', 'AVAILABLE', { positionX: 30 }),
      room('r2', '102', 'RESERVED', { positionX: 310 }),
      room('r3', '103', 'OCCUPIED', { positionX: 590 }),
      room('r4', '104', 'MAINTENANCE', { positionX: 30, positionY: 300 }),
      room('r5', '201', 'INACTIVE', { positionX: 310, positionY: 300 }),
    ];
    const { container } = render(
      <FloorPlanViewer mode="public" rooms={rooms} editable onRoomClick={onRoomClick} />,
    );
    const blocks = container.querySelectorAll('[data-room-block="true"]');
    expect(blocks).toHaveLength(5);
    expect(screen.getByText('Read-only')).toBeInTheDocument();
    expect(screen.queryByText('Edit mode')).not.toBeInTheDocument();
    expect(container.querySelector('[data-resize-handle]')).not.toBeInTheDocument();
    expect(screen.getAllByText('Occupied').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Maintenance').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Inactive').length).toBeGreaterThan(0);

    const firstShape = blocks[0].querySelector('.fp-room__shape') as SVGRectElement;
    expect(firstShape.getAttribute('fill')).toBe(ROOM_STATUS_META.AVAILABLE.fill);
    expect(firstShape.getAttribute('stroke')).toBe(ROOM_STATUS_META.AVAILABLE.border);

    fireEvent.click(screen.getByRole('button', { name: '101, Available' }));
    expect(onRoomClick).toHaveBeenCalledWith('r1');
  });

  it('supports keyboard selection and shows loading, empty, and error states', () => {
    const onRoomClick = vi.fn();
    const { rerender } = render(<FloorPlanViewer mode="public" rooms={[]} loading />);
    expect(screen.getByText('Loading floor plan…')).toBeInTheDocument();

    rerender(<FloorPlanViewer mode="public" rooms={[]} loading={false} emptyMessage="Nothing published yet." />);
    expect(screen.getByText('No rooms on the plan')).toBeInTheDocument();
    expect(screen.getByText('Nothing published yet.')).toBeInTheDocument();

    rerender(<FloorPlanViewer mode="public" rooms={[]} error="The plan is unavailable." />);
    expect(screen.getByRole('alert')).toHaveTextContent('The plan is unavailable.');

    rerender(<FloorPlanViewer mode="public" rooms={[room('r1', '101', 'AVAILABLE')]} onRoomClick={onRoomClick} />);
    fireEvent.keyDown(screen.getByRole('button', { name: '101, Available' }), { key: 'Enter' });
    expect(onRoomClick).toHaveBeenCalledWith('r1');
  });

  it('supports admin drag, resize, selection, and keyboard nudge without any API calls', () => {
    const onLayoutChange = vi.fn();
    const onRoomClick = vi.fn();
    const onRoomSelect = vi.fn();
    const initial = room('r1', '101', 'AVAILABLE', { positionX: 100, positionY: 100 });
    const { container } = render(
      <FloorPlanViewer
        mode="admin"
        floorId="floor"
        rooms={[initial]}
        editable
        selectedRoomId="r1"
        onLayoutChange={onLayoutChange}
        onRoomClick={onRoomClick}
        onRoomSelect={onRoomSelect}
      />,
    );
    const svg = screen.getByTestId('floor-plan-canvas') as unknown as SVGSVGElement;
    mockSvgRect(svg);
    expect(screen.getByText('Edit mode')).toBeInTheDocument();
    expect(container.querySelector('[data-resize-handle="r1"]')).toBeInTheDocument();

    const block = screen.getByRole('button', { name: '101, Available' });
    fireEvent.pointerDown(block, { clientX: 100, clientY: 100, pointerId: 1, button: 0 });
    fireEvent.pointerMove(svg, { clientX: 150, clientY: 130, pointerId: 1 });
    fireEvent.pointerUp(svg, { clientX: 150, clientY: 130, pointerId: 1 });
    expect(onRoomSelect).toHaveBeenCalledWith('r1');
    expect(onLayoutChange).toHaveBeenCalledTimes(1);
    const moved = onLayoutChange.mock.calls[0][0];
    expect(moved.rooms[0]).toMatchObject({ positionX: 150, positionY: 130 });
    expect(onRoomClick).not.toHaveBeenCalled();

    onLayoutChange.mockClear();
    fireEvent.pointerDown(block, { clientX: 100, clientY: 100, pointerId: 2, button: 0 });
    fireEvent.pointerUp(svg, { clientX: 101, clientY: 100, pointerId: 2 });
    expect(onRoomClick).toHaveBeenCalledWith('r1');
    expect(onLayoutChange).not.toHaveBeenCalled();

    const handle = container.querySelector('[data-resize-handle="r1"]') as Element;
    fireEvent.pointerDown(handle, { clientX: 330, clientY: 260, pointerId: 3, button: 0 });
    fireEvent.pointerMove(svg, { clientX: 380, clientY: 280, pointerId: 3 });
    fireEvent.pointerUp(svg, { clientX: 380, clientY: 280, pointerId: 3 });
    const resized = onLayoutChange.mock.calls.at(-1)![0];
    expect(resized.rooms[0]).toMatchObject({ width: 280, height: 180 });

    onLayoutChange.mockClear();
    fireEvent.keyDown(block, { key: 'ArrowRight', shiftKey: true });
    expect(onLayoutChange).toHaveBeenCalledTimes(1);
    expect(onLayoutChange.mock.calls[0][0].rooms[0]).toMatchObject({ positionX: 102, positionY: 100 });
  });

  it('zooms with controls and pans the SVG viewBox', () => {
    const { container } = render(
      <FloorPlanViewer mode="public" rooms={[room('r1', '101', 'AVAILABLE')]} />,
    );
    const svg = screen.getByTestId('floor-plan-canvas') as unknown as SVGSVGElement;
    mockSvgRect(svg);
    expect(screen.getByText('100%')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Zoom in' }));
    expect(screen.getByText('120%')).toBeInTheDocument();
    expect(svg.getAttribute('viewBox')).not.toBe('0 0 1000 700');

    const beforePan = svg.getAttribute('viewBox');
    const background = container.querySelector('[data-floor-background="true"]') as Element;
    fireEvent.pointerDown(background, { clientX: 400, clientY: 300, pointerId: 5, button: 0 });
    fireEvent.pointerMove(svg, { clientX: 330, clientY: 270, pointerId: 5 });
    fireEvent.pointerUp(svg, { clientX: 330, clientY: 270, pointerId: 5 });
    expect(svg.getAttribute('viewBox')).not.toBe(beforePan);

    fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
    expect(screen.getByText('100%')).toBeInTheDocument();
    expect(svg.getAttribute('viewBox')).toBe('0 0 1000 700');

    fireEvent.wheel(svg, { deltaY: -100, clientX: 500, clientY: 350 });
    expect(screen.getByText('112%')).toBeInTheDocument();
  });
});
