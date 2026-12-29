import { apiRequest } from '../../shared/api/client';
import type { FloorPlanRoom, FloorOption, RoomSummary, RoomStatus } from '../../shared/floor-plan/types';

export interface PublicProperty {
  id: string;
  name: string;
  addressLine1: string;
  city: string;
}

export interface PublicFloor extends FloorOption {
  publishedVersion: number;
}

export interface PublicLayout {
  version: number;
  publishedAt: string;
  canvasWidth: number;
  canvasHeight: number;
  placements: FloorPlanRoom[];
}

export interface PublicLayoutResponse {
  property: PublicProperty;
  floor: PublicFloor;
  layout: PublicLayout;
}

export interface PublicRoom extends RoomSummary {
  propertyName: string;
  propertyAddress: string;
  city: string;
  floorName: string;
  status: RoomStatus;
}

export const publicApi = {
  properties: () => apiRequest<PublicProperty[]>('/public/properties'),
  floors: (propertyId: string) =>
    apiRequest<PublicFloor[]>(`/public/properties/${encodeURIComponent(propertyId)}/floors`),
  layout: (floorId: string) => apiRequest<PublicLayoutResponse>(`/public/floors/${encodeURIComponent(floorId)}/layout`),
  room: (roomId: string) => apiRequest<PublicRoom>(`/public/rooms/${encodeURIComponent(roomId)}`),
};
