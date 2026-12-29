import { describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { RoomDetail } from '../../../shared/floor-plan/types';
import { adminApi } from '../admin-api';
import { useRoomDrawer } from '../useRoomDrawer';

const roomDetail = {
  room: {
    id: 'room-1',
    propertyId: 'property-1',
    floorId: 'floor-1',
    roomNumber: '101',
    roomType: 'Standard',
    monthlyRent: 1500000,
    facilities: [],
    images: [],
    status: 'AVAILABLE',
    isAvailable: true,
    propertyName: 'Property',
    floorName: 'Ground Floor',
    notes: '',
    lifecycleStatus: 'ACTIVE',
  },
  currentLease: null,
  upcomingLease: null,
  pendingReservations: [],
  finance: { currentInvoice: null, paymentHistory: [], totalOutstanding: 0 },
  history: { previousTenants: [], previousLeases: [], maintenance: [] },
} as RoomDetail;

describe('useRoomDrawer', () => {
  it('loads on open, delegates mutations to the admin API, and refreshes the projection', async () => {
    const getRoomDetail = vi.spyOn(adminApi, 'getRoomDetail').mockResolvedValue(roomDetail);
    const updateRoom = vi.spyOn(adminApi, 'updateRoom').mockResolvedValue({
      ...roomDetail,
      room: { ...roomDetail.room, roomType: 'Suite' },
    });
    const createMaintenance = vi.spyOn(adminApi, 'createMaintenance').mockResolvedValue({
      id: 'maintenance-1', roomId: 'room-1', title: 'Leak', description: '', status: 'OPEN',
      openedAt: '2027-01-01T00:00:00Z', resolvedAt: null,
    });
    const resolveMaintenance = vi.spyOn(adminApi, 'resolveMaintenance').mockResolvedValue({
      id: 'maintenance-1', roomId: 'room-1', title: 'Leak', description: '', status: 'RESOLVED',
      openedAt: '2027-01-01T00:00:00Z', resolvedAt: '2027-01-01T01:00:00Z',
    });
    const onRoomUpdated = vi.fn();
    const onRoomMutated = vi.fn();
    const { result } = renderHook(() =>
      useRoomDrawer({ csrfToken: 'csrf-token', onRoomUpdated, onRoomMutated }),
    );

    act(() => result.current.openRoom('room-1'));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(getRoomDetail).toHaveBeenCalledWith('room-1');
    expect(result.current.detail?.room.id).toBe('room-1');
    expect(onRoomUpdated).toHaveBeenCalledTimes(1);
    expect(onRoomMutated).not.toHaveBeenCalled();

    await act(async () => {
      await result.current.editRoom({ roomType: 'Suite' });
    });
    expect(updateRoom).toHaveBeenCalledWith('room-1', { roomType: 'Suite' }, 'csrf-token');
    expect(result.current.detail?.room.roomType).toBe('Suite');
    expect(onRoomMutated).toHaveBeenCalledTimes(1);

    await act(async () => {
      await result.current.createMaintenance('Leak', 'Bathroom');
    });
    expect(createMaintenance).toHaveBeenCalledWith('room-1', 'Leak', 'Bathroom', 'csrf-token');
    expect(getRoomDetail.mock.calls.length).toBeGreaterThanOrEqual(2);
    expect(onRoomMutated).toHaveBeenCalledTimes(2);

    await act(async () => {
      await result.current.resolveMaintenance('maintenance-1');
    });
    expect(resolveMaintenance).toHaveBeenCalledWith('maintenance-1', 'csrf-token');
    expect(onRoomMutated).toHaveBeenCalledTimes(3);

    act(() => result.current.closeRoom());
    await waitFor(() => expect(result.current.detail).toBeNull());
  });

  it('requires a CSRF token before mutating and reports a failed initial load', async () => {
    vi.spyOn(adminApi, 'getRoomDetail').mockRejectedValue(new Error('Room detail unavailable.'));
    const onRoomMutated = vi.fn();
    const { result } = renderHook(() =>
      useRoomDrawer({ csrfToken: '', onRoomMutated }),
    );
    act(() => result.current.openRoom('room-1'));
    await waitFor(() => expect(result.current.error).toBe('Room detail unavailable.'));
    expect(result.current.loading).toBe(false);
    await expect(result.current.editRoom({ roomType: 'Suite' })).rejects.toThrow(/session has expired/i);
    expect(onRoomMutated).not.toHaveBeenCalled();
  });
});
