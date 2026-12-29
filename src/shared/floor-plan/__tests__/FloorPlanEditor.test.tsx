import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState, type ComponentProps } from 'react';
import { FloorPlanEditor } from '../FloorPlanEditor';
import type { FloorPlanRoom, RoomSummary } from '../types';

function summary(id: string, roomNumber: string, status: RoomSummary['status'] = 'AVAILABLE'): RoomSummary {
  return {
    id,
    propertyId: 'property',
    floorId: 'floor',
    roomNumber,
    roomType: 'Standard',
    monthlyRent: 1500000,
    facilities: ['Wi-Fi'],
    images: [],
    status,
    isAvailable: status === 'AVAILABLE',
  };
}

const placed: FloorPlanRoom = {
  roomId: 'r1',
  label: 'Deluxe 101',
  positionX: 80,
  positionY: 80,
  width: 280,
  height: 200,
  rotation: 0,
  room: summary('r1', '101', 'OCCUPIED'),
};
const available = summary('r2', '102');

function setup(overrides: Partial<ComponentProps<typeof FloorPlanEditor>> = {}) {
  const props: ComponentProps<typeof FloorPlanEditor> = {
    floorId: 'floor',
    layout: { canvasWidth: 1000, canvasHeight: 700, rooms: [placed] },
    availableRooms: [available],
    selectedRoomId: 'r1',
    versionInfo: { version: 2, publishedVersion: 1, isPublished: false, updatedAt: null },
    dirty: true,
    onLayoutChange: vi.fn(),
    onSelectRoom: vi.fn(),
    onRoomClick: vi.fn(),
    onSave: vi.fn(),
    onPublish: vi.fn(),
    ...overrides,
  };
  const view = render(<FloorPlanEditor {...props} />);
  return { props, view };
}

describe('FloorPlanEditor', () => {
  it('adds an existing unplaced room and leaves editing callbacks to the page', async () => {
    const user = userEvent.setup();
    const { props } = setup();
    const select = screen.getByLabelText('Add existing room');
    expect(within(select).getByRole('option', { name: '102 · Standard' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '+ Add to plan' }));
    expect(props.onLayoutChange).toHaveBeenCalledTimes(1);
    const next = vi.mocked(props.onLayoutChange).mock.calls[0][0];
    expect(next.rooms).toHaveLength(2);
    expect(next.rooms[1]).toMatchObject({ roomId: 'r2', label: null });
    expect(props.onSelectRoom).toHaveBeenCalledWith('r2');
    expect(props.onSave).not.toHaveBeenCalled();
  });

  it('edits label, dimensions, position, and rotation through the properties panel', async () => {
    const user = userEvent.setup();
    const onLayoutChange = vi.fn();
    function Harness() {
      const [layout, setLayout] = useState({ canvasWidth: 1000, canvasHeight: 700, rooms: [placed] });
      const [selected, setSelected] = useState<string | null>('r1');
      return (
        <FloorPlanEditor
          floorId="floor"
          layout={layout}
          availableRooms={[available]}
          selectedRoomId={selected}
          versionInfo={{ version: 2, publishedVersion: 1, isPublished: false, updatedAt: null }}
          dirty
          onLayoutChange={(next) => {
            onLayoutChange(next);
            setLayout(next);
          }}
          onSelectRoom={setSelected}
          onRoomClick={vi.fn()}
          onSave={vi.fn()}
          onPublish={vi.fn()}
        />
      );
    }
    render(<Harness />);
    const label = screen.getByLabelText('Display label');
    await user.clear(label);
    await user.type(label, 'Corner room');
    let next = onLayoutChange.mock.calls.at(-1)![0];
    expect(next.rooms[0].label).toBe('Corner room');

    const width = screen.getByLabelText('Width');
    await user.clear(width);
    await user.type(width, '320');
    await user.tab();
    next = onLayoutChange.mock.calls.at(-1)![0];
    expect(next.rooms[0].width).toBe(320);

    const x = screen.getByLabelText('Position X');
    await user.clear(x);
    await user.type(x, '950');
    await user.tab();
    next = onLayoutChange.mock.calls.at(-1)![0];
    expect(next.rooms[0].positionX).toBe(680);

    const rotation = screen.getByLabelText('Rotation');
    await user.selectOptions(rotation, '90');
    next = onLayoutChange.mock.calls.at(-1)![0];
    expect(next.rooms[0].rotation).toBe(90);
    expect(next.rooms[0].positionX + next.rooms[0].height).toBeLessThanOrEqual(1000);
  });

  it('removes a room from the layout without deleting the room and lets the page save or publish', async () => {
    const user = userEvent.setup();
    const { props } = setup();
    await user.click(screen.getByRole('button', { name: 'Remove from layout' }));
    expect(props.onLayoutChange).toHaveBeenCalledWith({
      canvasWidth: 1000,
      canvasHeight: 700,
      rooms: [],
    });
    expect(props.onSelectRoom).toHaveBeenCalledWith(null);
    expect(screen.getByText('Published v1')).toBeInTheDocument();
    expect(screen.getByText('Unsaved changes')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Save draft' }));
    expect(props.onSave).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole('button', { name: 'Publish layout' }));
    expect(props.onPublish).toHaveBeenCalledTimes(1);
  });

  it('disables adding when every room is already placed', () => {
    const { props } = setup({ availableRooms: [] });
    expect(screen.getByRole('button', { name: '+ Add to plan' })).toBeDisabled();
    expect(screen.getByLabelText('Add existing room')).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Publish layout' })).toBeEnabled();
    for (const value of Object.values(props)) {
      if (typeof value === 'function') expect(value).not.toHaveBeenCalled();
    }
  });

  it('does not allow publishing an empty layout', () => {
    setup({
      layout: { canvasWidth: 1000, canvasHeight: 700, rooms: [] },
      availableRooms: [available],
      selectedRoomId: null,
    });
    expect(screen.getByRole('button', { name: 'Publish layout' })).toBeDisabled();
    expect(screen.getByText('Select a room block')).toBeInTheDocument();
  });
});
