import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError } from '../../shared/api/client';
import type { RoomDetail } from '../../shared/floor-plan/types';
import { adminApi, type AddTenantInput, type RoomUpdateInput } from './admin-api';

interface UseRoomDrawerOptions {
  csrfToken: string;
  /** Called for every detail load and every successful room mutation. */
  onRoomUpdated?: (detail: RoomDetail) => void;
  /** Called only after a mutation, for cache invalidation/refetching. */
  onRoomMutated?: (detail: RoomDetail) => void;
}

/**
 * Reusable admin room-detail drawer controller. It owns the network calls and
 * loading/error state that were previously duplicated between pages. The
 * visual drawer still receives data and callbacks only.
 */
export function useRoomDrawer({ csrfToken, onRoomUpdated, onRoomMutated }: UseRoomDrawerOptions) {
  const [drawerRoomId, setDrawerRoomId] = useState<string | null>(null);
  const [detail, setDetail] = useState<RoomDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const updatedRef = useRef(onRoomUpdated);
  const mutatedRef = useRef(onRoomMutated);

  useEffect(() => {
    updatedRef.current = onRoomUpdated;
  }, [onRoomUpdated]);
  useEffect(() => {
    mutatedRef.current = onRoomMutated;
  }, [onRoomMutated]);

  useEffect(() => {
    if (!drawerRoomId) {
      setDetail(null);
      setError(null);
      setLoading(false);
      return;
    }
    let active = true;
    setDetail(null);
    setError(null);
    setLoading(true);
    adminApi
      .getRoomDetail(drawerRoomId)
      .then((loaded) => {
        if (!active) return;
        setDetail(loaded);
        updatedRef.current?.(loaded);
      })
      .catch((caught) => {
        if (!active) return;
        setError(caught instanceof Error ? caught.message : 'Could not load this room.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [drawerRoomId, reloadKey]);

  const requireCsrf = useCallback(() => {
    if (!csrfToken) {
      throw new ApiError(401, { code: 'UNAUTHENTICATED', message: 'Your session has expired. Sign in again.' });
    }
    return csrfToken;
  }, [csrfToken]);

  const applyMutation = useCallback((updated: RoomDetail) => {
    setDetail(updated);
    updatedRef.current?.(updated);
    mutatedRef.current?.(updated);
  }, []);

  const refresh = useCallback(async () => {
    if (!drawerRoomId) return null;
    const loaded = await adminApi.getRoomDetail(drawerRoomId);
    applyMutation(loaded);
    return loaded;
  }, [applyMutation, drawerRoomId]);

  const openRoom = useCallback((roomId: string) => {
    setDrawerRoomId(roomId);
    setReloadKey((key) => key + 1);
  }, []);

  const closeRoom = useCallback(() => {
    setDrawerRoomId(null);
  }, []);

  const retry = useCallback(() => {
    setReloadKey((key) => key + 1);
  }, []);

  const editRoom = useCallback(async (payload: RoomUpdateInput) => {
    if (!drawerRoomId) return;
    const updated = await adminApi.updateRoom(drawerRoomId, payload, requireCsrf());
    applyMutation(updated);
  }, [applyMutation, drawerRoomId, requireCsrf]);

  const addTenant = useCallback(async (payload: AddTenantInput, pending: boolean) => {
    if (!drawerRoomId) return;
    await adminApi.addTenant(drawerRoomId, payload, requireCsrf(), pending);
    await refresh();
  }, [drawerRoomId, refresh, requireCsrf]);

  const approveReservation = useCallback(async (leaseId: string) => {
    await adminApi.approveReservation(leaseId, requireCsrf());
    await refresh();
  }, [refresh, requireCsrf]);

  const checkIn = useCallback(async (leaseId: string) => {
    await adminApi.checkIn(leaseId, requireCsrf());
    await refresh();
  }, [refresh, requireCsrf]);

  const checkOut = useCallback(async (leaseId: string) => {
    await adminApi.checkOut(leaseId, requireCsrf());
    await refresh();
  }, [refresh, requireCsrf]);

  const cancelReservation = useCallback(async (leaseId: string) => {
    await adminApi.cancelLease(leaseId, requireCsrf());
    await refresh();
  }, [refresh, requireCsrf]);

  const createMaintenance = useCallback(async (title: string, description: string) => {
    if (!drawerRoomId) return;
    await adminApi.createMaintenance(drawerRoomId, title, description, requireCsrf());
    await refresh();
  }, [drawerRoomId, refresh, requireCsrf]);

  const resolveMaintenance = useCallback(async (maintenanceId: string) => {
    await adminApi.resolveMaintenance(maintenanceId, requireCsrf());
    await refresh();
  }, [refresh, requireCsrf]);

  return {
    drawerRoomId,
    detail,
    loading,
    error,
    openRoom,
    closeRoom,
    retry,
    editRoom,
    addTenant,
    approveReservation,
    checkIn,
    checkOut,
    cancelReservation,
    createMaintenance,
    resolveMaintenance,
  };
}
