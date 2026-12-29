import type { RoomStatus } from './types';

export const FLOOR_PLAN_WIDTH = 1000;
export const FLOOR_PLAN_HEIGHT = 700;
export const MIN_ROOM_WIDTH = 40;
export const MIN_ROOM_HEIGHT = 40;
export const DEFAULT_ROOM_WIDTH = 230;
export const DEFAULT_ROOM_HEIGHT = 150;

export const ROOM_STATUS_ORDER: RoomStatus[] = [
  'AVAILABLE',
  'RESERVED',
  'OCCUPIED',
  'MAINTENANCE',
  'INACTIVE',
];

export interface RoomStatusStyle {
  label: string;
  fill: string;
  border: string;
  text: string;
  soft: string;
}

export const ROOM_STATUS_META: Record<RoomStatus, RoomStatusStyle> = {
  AVAILABLE: {
    label: 'Available',
    fill: '#dcfce7',
    border: '#16a34a',
    text: '#14532d',
    soft: '#f0fdf4',
  },
  RESERVED: {
    label: 'Reserved',
    fill: '#fef3c7',
    border: '#d97706',
    text: '#78350f',
    soft: '#fffbeb',
  },
  OCCUPIED: {
    label: 'Occupied',
    fill: '#dbeafe',
    border: '#2563eb',
    text: '#1e3a8a',
    soft: '#eff6ff',
  },
  MAINTENANCE: {
    label: 'Maintenance',
    fill: '#ffedd5',
    border: '#ea580c',
    text: '#7c2d12',
    soft: '#fff7ed',
  },
  INACTIVE: {
    label: 'Inactive',
    fill: '#e2e8f0',
    border: '#64748b',
    text: '#334155',
    soft: '#f8fafc',
  },
};

export function statusLabel(status: RoomStatus): string {
  return ROOM_STATUS_META[status]?.label ?? status;
}

