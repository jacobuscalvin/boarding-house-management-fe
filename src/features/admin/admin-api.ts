import { apiRequest } from '../../shared/api/client';
import type {
  FloorPlanLayout,
  FloorPlanRoom,
  FloorOption,
  LeaseDetail,
  MaintenanceRecord,
  RoomAdminInfo,
  RoomDetail,
  RoomSummary,
} from '../../shared/floor-plan/types';

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  role: 'ADMIN' | 'MANAGER';
}

export interface SessionData {
  user: AuthUser;
  csrfToken: string;
  expiresAt: string;
}

export interface AdminProperty {
  id: string;
  code: string;
  name: string;
  addressLine1: string;
  city: string;
  isPublic: boolean;
}

export interface AdminFloor extends FloorOption {
  status: 'ACTIVE' | 'INACTIVE';
  roomCount: number;
  latestVersion: number | null;
  publishedVersion: number | null;
}

export interface LayoutPayload {
  version: number;
  publishedVersion: number | null;
  isPublished: boolean;
  canvasWidth: number;
  canvasHeight: number;
  updatedAt: string | null;
  publishedAt: string | null;
  placements: FloorPlanRoom[];
}

export interface AdminLayoutResponse {
  property: AdminProperty;
  floor: AdminFloor;
  layout: LayoutPayload;
  unplacedRooms: RoomSummary[];
}

export interface AdminLayoutData {
  property: AdminProperty;
  floor: AdminFloor;
  version: number;
  publishedVersion: number | null;
  isPublished: boolean;
  canvasWidth: number;
  canvasHeight: number;
  updatedAt: string | null;
  publishedAt: string | null;
  rooms: FloorPlanRoom[];
  allRooms: RoomSummary[];
}

export interface PlacementPayload {
  roomId: string;
  label: string | null;
  positionX: number;
  positionY: number;
  width: number;
  height: number;
  rotation: number;
}

export interface SaveLayoutRequest {
  baseVersion: number;
  placements: PlacementPayload[];
}

export interface RoomUpdateInput {
  roomNumber?: string;
  roomType?: string;
  monthlyRent?: number;
  facilities?: string[];
  images?: string[];
  notes?: string;
  status?: 'ACTIVE' | 'INACTIVE';
}

export interface AddTenantInput {
  fullName: string;
  phone: string;
  email?: string | null;
  emergencyContactName?: string | null;
  emergencyContactPhone?: string | null;
  profileNotes?: string | null;
  startDate: string;
  endDate?: string | null;
  monthlyRent?: number;
}

export interface CreatePropertyInput {
  code: string;
  name: string;
  addressLine1?: string;
  city?: string;
  isPublic?: boolean;
}

export interface UpdatePropertyInput {
  name?: string;
  addressLine1?: string;
  city?: string;
  isPublic?: boolean;
}

export interface CreateRoomInput {
  floorId: string;
  roomNumber: string;
  roomType: string;
  monthlyRent: number;
  facilities?: string[];
  images?: string[];
  notes?: string;
}

function toLayoutData(response: AdminLayoutResponse): AdminLayoutData {
  const allRoomMap = new Map<string, RoomSummary>();
  for (const placement of response.layout.placements) {
    allRoomMap.set(placement.room.id, placement.room);
  }
  for (const room of response.unplacedRooms) {
    allRoomMap.set(room.id, room);
  }
  return {
    property: response.property,
    floor: response.floor,
    version: response.layout.version,
    publishedVersion: response.layout.publishedVersion,
    isPublished: response.layout.isPublished,
    canvasWidth: response.layout.canvasWidth,
    canvasHeight: response.layout.canvasHeight,
    updatedAt: response.layout.updatedAt,
    publishedAt: response.layout.publishedAt,
    rooms: response.layout.placements,
    allRooms: Array.from(allRoomMap.values()),
  };
}

export function layoutFromData(data: AdminLayoutData): FloorPlanLayout {
  return {
    canvasWidth: data.canvasWidth,
    canvasHeight: data.canvasHeight,
    rooms: data.rooms,
  };
}

export function roomSummaryFromDetail(detail: RoomDetail): RoomSummary {
  const { room } = detail;
  return {
    id: room.id,
    propertyId: room.propertyId,
    floorId: room.floorId,
    roomNumber: room.roomNumber,
    roomType: room.roomType,
    monthlyRent: room.monthlyRent,
    facilities: room.facilities,
    images: room.images,
    status: room.status,
    isAvailable: room.isAvailable,
  };
}

export const authApi = {
  session: () => apiRequest<SessionData>('/auth/session'),
  login: (email: string, password: string) =>
    apiRequest<SessionData>('/auth/login', { method: 'POST', body: { email, password } }),
  logout: (csrfToken: string) => apiRequest<void>('/auth/logout', { method: 'POST', csrfToken }),
};

export const adminApi = {
  async listProperties(): Promise<AdminProperty[]> {
    return apiRequest<AdminProperty[]>('/properties');
  },
  async listFloors(propertyId: string): Promise<AdminFloor[]> {
    return apiRequest<AdminFloor[]>(`/properties/${encodeURIComponent(propertyId)}/floors`);
  },
  async createProperty(payload: CreatePropertyInput, csrfToken: string): Promise<AdminProperty> {
    return apiRequest<AdminProperty>('/properties', { method: 'POST', csrfToken, body: payload });
  },
  async updateProperty(propertyId: string, payload: UpdatePropertyInput, csrfToken: string): Promise<AdminProperty> {
    return apiRequest<AdminProperty>(`/properties/${encodeURIComponent(propertyId)}`, {
      method: 'PATCH',
      csrfToken,
      body: payload,
    });
  },
  async listRooms(propertyId: string): Promise<RoomAdminInfo[]> {
    return apiRequest<RoomAdminInfo[]>(`/properties/${encodeURIComponent(propertyId)}/rooms`);
  },
  async createRoom(propertyId: string, payload: CreateRoomInput, csrfToken: string): Promise<RoomAdminInfo> {
    return apiRequest<RoomAdminInfo>(`/properties/${encodeURIComponent(propertyId)}/rooms`, {
      method: 'POST',
      csrfToken,
      body: payload,
    });
  },
  async createFloor(propertyId: string, name: string, csrfToken: string, displayOrder?: number): Promise<AdminFloor> {
    return apiRequest<AdminFloor>(`/properties/${encodeURIComponent(propertyId)}/floors`, {
      method: 'POST',
      csrfToken,
      body: { name, ...(displayOrder === undefined ? {} : { displayOrder }) },
    });
  },
  async getLayout(floorId: string): Promise<AdminLayoutData> {
    const response = await apiRequest<AdminLayoutResponse>(`/floors/${encodeURIComponent(floorId)}/layout`);
    return toLayoutData(response);
  },
  async saveLayout(floorId: string, baseVersion: number, layout: FloorPlanLayout, csrfToken: string): Promise<AdminLayoutData> {
    const body: SaveLayoutRequest = {
      baseVersion,
      placements: layout.rooms.map((room) => ({
        roomId: room.roomId,
        label: room.label,
        positionX: room.positionX,
        positionY: room.positionY,
        width: room.width,
        height: room.height,
        rotation: room.rotation,
      })),
    };
    const response = await apiRequest<AdminLayoutResponse>(`/floors/${encodeURIComponent(floorId)}/layout`, {
      method: 'PUT',
      csrfToken,
      body,
    });
    return toLayoutData(response);
  },
  async publishLayout(floorId: string, version: number, csrfToken: string): Promise<AdminLayoutData> {
    const response = await apiRequest<AdminLayoutResponse>(`/floors/${encodeURIComponent(floorId)}/layout/publish`, {
      method: 'POST',
      csrfToken,
      body: { version },
    });
    return toLayoutData(response);
  },
  async getRoomDetail(roomId: string): Promise<RoomDetail> {
    return apiRequest<RoomDetail>(`/rooms/${encodeURIComponent(roomId)}`);
  },
  async updateRoom(roomId: string, payload: RoomUpdateInput, csrfToken: string): Promise<RoomDetail> {
    return apiRequest<RoomDetail>(`/rooms/${encodeURIComponent(roomId)}`, {
      method: 'PATCH',
      csrfToken,
      body: payload,
    });
  },
  async addTenant(roomId: string, payload: AddTenantInput, csrfToken: string, pending = false): Promise<LeaseDetail> {
    const suffix = pending ? 'reservations' : 'tenants';
    return apiRequest<LeaseDetail>(`/rooms/${encodeURIComponent(roomId)}/${suffix}`, {
      method: 'POST',
      csrfToken,
      body: payload,
    });
  },
  async approveReservation(leaseId: string, csrfToken: string): Promise<LeaseDetail> {
    return apiRequest<LeaseDetail>(`/leases/${encodeURIComponent(leaseId)}/approve`, {
      method: 'POST',
      csrfToken,
    });
  },
  async checkIn(leaseId: string, csrfToken: string): Promise<LeaseDetail> {
    return apiRequest<LeaseDetail>(`/leases/${encodeURIComponent(leaseId)}/check-in`, {
      method: 'POST',
      csrfToken,
    });
  },
  async checkOut(leaseId: string, csrfToken: string): Promise<LeaseDetail> {
    return apiRequest<LeaseDetail>(`/leases/${encodeURIComponent(leaseId)}/check-out`, {
      method: 'POST',
      csrfToken,
    });
  },
  async cancelLease(leaseId: string, csrfToken: string): Promise<LeaseDetail> {
    return apiRequest<LeaseDetail>(`/leases/${encodeURIComponent(leaseId)}/cancel`, {
      method: 'POST',
      csrfToken,
    });
  },
  async createMaintenance(roomId: string, title: string, description: string, csrfToken: string): Promise<MaintenanceRecord> {
    return apiRequest<MaintenanceRecord>(`/rooms/${encodeURIComponent(roomId)}/maintenance`, {
      method: 'POST',
      csrfToken,
      body: { title, description },
    });
  },
  async resolveMaintenance(maintenanceId: string, csrfToken: string): Promise<MaintenanceRecord> {
    return apiRequest<MaintenanceRecord>(`/maintenance/${encodeURIComponent(maintenanceId)}/resolve`, {
      method: 'POST',
      csrfToken,
    });
  },
};
