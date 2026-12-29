export type RoomStatus = 'AVAILABLE' | 'RESERVED' | 'OCCUPIED' | 'MAINTENANCE' | 'INACTIVE';

export type ViewerMode = 'admin' | 'public';

export interface RoomSummary {
  id: string;
  propertyId: string;
  floorId: string;
  roomNumber: string;
  roomType: string;
  monthlyRent: number;
  facilities: string[];
  images: string[];
  status: RoomStatus;
  isAvailable: boolean;
}

export interface FloorPlanRoom {
  roomId: string;
  label: string | null;
  positionX: number;
  positionY: number;
  width: number;
  height: number;
  rotation: number;
  room: RoomSummary;
}

export interface FloorPlanLayout {
  canvasWidth: number;
  canvasHeight: number;
  rooms: FloorPlanRoom[];
}

export interface FloorOption {
  id: string;
  propertyId: string;
  name: string;
  displayOrder: number;
  publishedVersion?: number | null;
  latestVersion?: number | null;
}

export interface FloorPlanViewerProps {
  mode: ViewerMode;
  floorId?: string;
  rooms: FloorPlanRoom[];
  canvasWidth?: number;
  canvasHeight?: number;
  editable?: boolean;
  selectedRoomId?: string | null;
  loading?: boolean;
  error?: string | null;
  emptyMessage?: string;
  onRoomClick?: (roomId: string) => void;
  onRoomSelect?: (roomId: string | null) => void;
  onLayoutChange?: (layout: FloorPlanLayout) => void;
}

export interface Resident {
  id: string;
  fullName: string;
  phone: string;
  email: string | null;
  emergencyContactName: string | null;
  emergencyContactPhone: string | null;
  profileNotes: string;
}

export interface LeaseDetail {
  id: string;
  propertyId: string;
  roomId: string;
  status: 'PENDING' | 'UPCOMING' | 'ACTIVE' | 'ENDED' | 'CANCELED';
  startDate: string;
  endDate: string | null;
  monthlyRent: number;
  resident: Resident;
}

export interface RoomAdminInfo extends RoomSummary {
  propertyName: string;
  floorName: string;
  notes: string;
  lifecycleStatus: 'ACTIVE' | 'INACTIVE';
}

export interface InvoiceSummary {
  id: string;
  invoiceNumber: string;
  status: 'ISSUED' | 'VOID';
  issueDate: string;
  dueDate: string;
  billingPeriodStart: string;
  billingPeriodEnd: string;
  totalAmount: number;
  paidAmount: number;
  outstandingAmount: number;
  paymentStatus: 'UNPAID' | 'PARTIALLY_PAID' | 'PAID' | 'VOID';
}

export interface PaymentSummary {
  id: string;
  paymentNumber: string;
  invoiceId: string;
  invoiceNumber: string;
  amount: number;
  method: 'CASH' | 'BANK_TRANSFER' | 'OTHER';
  reference: string;
  paidAt: string;
  status: 'POSTED' | 'VOIDED';
}

export interface MaintenanceRecord {
  id: string;
  roomId: string;
  title: string;
  description: string;
  status: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED';
  openedAt: string;
  resolvedAt: string | null;
}

export interface RoomHistory {
  previousTenants: Array<{ id: string; fullName: string }>;
  previousLeases: LeaseDetail[];
  maintenance: MaintenanceRecord[];
}

export interface RoomDetail {
  room: RoomAdminInfo;
  currentLease: LeaseDetail | null;
  upcomingLease: LeaseDetail | null;
  pendingReservations: LeaseDetail[];
  finance: {
    currentInvoice: InvoiceSummary | null;
    paymentHistory: PaymentSummary[];
    totalOutstanding: number;
  };
  history: RoomHistory;
}

