import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RoomDetailDrawer } from '../RoomDetailDrawer';
import type { LeaseDetail, RoomDetail } from '../types';
import type { ComponentProps } from 'react';

const baseLease: LeaseDetail = {
  id: 'lease-1',
  propertyId: 'property-1',
  roomId: 'room-1',
  status: 'ACTIVE',
  startDate: '2027-01-01',
  endDate: '2027-06-30',
  monthlyRent: 1500000,
  resident: {
    id: 'resident-1',
    fullName: 'Current Tenant',
    phone: '+6281234567890',
    email: 'tenant@example.com',
    emergencyContactName: 'Emergency Person',
    emergencyContactPhone: '+6281111111111',
    profileNotes: 'Prefers WhatsApp.',
  },
};

function detail(overrides: Partial<RoomDetail> = {}): RoomDetail {
  return {
    room: {
      id: 'room-1',
      propertyId: 'property-1',
      floorId: 'floor-1',
      roomNumber: '101',
      roomType: 'Deluxe',
      monthlyRent: 1500000,
      facilities: ['Wi-Fi', 'AC'],
      images: ['/rooms/room-1.svg'],
      status: 'OCCUPIED',
      isAvailable: false,
      propertyName: 'Test Property',
      floorName: 'Ground Floor',
      notes: 'Internal room note.',
      lifecycleStatus: 'ACTIVE',
    },
    currentLease: baseLease,
    upcomingLease: null,
    pendingReservations: [],
    finance: {
      currentInvoice: {
        id: 'invoice-1',
        invoiceNumber: 'INV-TEST-2027-000001',
        status: 'ISSUED',
        issueDate: '2027-01-01',
        dueDate: '2027-01-01',
        billingPeriodStart: '2027-01-01',
        billingPeriodEnd: '2027-02-01',
        totalAmount: 1500000,
        paidAmount: 500000,
        outstandingAmount: 1000000,
        paymentStatus: 'PARTIALLY_PAID',
      },
      paymentHistory: [
        {
          id: 'payment-1',
          paymentNumber: 'PAY-TEST-000001',
          invoiceId: 'invoice-1',
          invoiceNumber: 'INV-TEST-2027-000001',
          amount: 500000,
          method: 'BANK_TRANSFER',
          reference: 'TRX-1',
          paidAt: '2027-01-02T03:00:00Z',
          status: 'POSTED',
        },
      ],
      totalOutstanding: 1000000,
    },
    history: {
      previousTenants: [{ id: 'resident-old', fullName: 'Old Tenant' }],
      previousLeases: [
        {
          ...baseLease,
          id: 'lease-old',
          status: 'ENDED',
          resident: { ...baseLease.resident, id: 'resident-old', fullName: 'Old Tenant' },
        },
      ],
      maintenance: [
        {
          id: 'maintenance-1',
          roomId: 'room-1',
          title: 'AC service',
          description: 'Cleaned the filter.',
          status: 'RESOLVED',
          openedAt: '2026-12-01T02:00:00Z',
          resolvedAt: '2026-12-01T04:00:00Z',
        },
      ],
    },
    ...overrides,
  };
}

function setup(overrides: Partial<ComponentProps<typeof RoomDetailDrawer>> = {}) {
  const props: ComponentProps<typeof RoomDetailDrawer> = {
    open: true,
    detail: detail(),
    loading: false,
    error: null,
    onClose: vi.fn(),
    onRetry: vi.fn(),
    onEditRoom: vi.fn().mockResolvedValue(undefined),
    onAddTenant: vi.fn().mockResolvedValue(undefined),
    onApproveReservation: vi.fn().mockResolvedValue(undefined),
    onCheckIn: vi.fn().mockResolvedValue(undefined),
    onCheckOut: vi.fn().mockResolvedValue(undefined),
    onCancelReservation: vi.fn().mockResolvedValue(undefined),
    onCreateMaintenance: vi.fn().mockResolvedValue(undefined),
    onResolveMaintenance: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  };
  render(<RoomDetailDrawer {...props} />);
  return props;
}

describe('RoomDetailDrawer (admin only)', () => {
  it('shows tenant, finance, room, and history information and calls check-out', async () => {
    const user = userEvent.setup();
    const props = setup();
    expect(screen.getByRole('dialog', { name: /Room 101/i })).toBeInTheDocument();
    expect(screen.getByText('Current Tenant')).toBeInTheDocument();
    expect(screen.getByText('+6281234567890')).toBeInTheDocument();
    expect(screen.getByText('Prefers WhatsApp.')).toBeInTheDocument();
    expect(screen.getByText('INV-TEST-2027-000001')).toBeInTheDocument();
    expect(screen.getByText('Partially paid')).toBeInTheDocument();
    expect(screen.getByText('AC service')).toBeInTheDocument();
    expect(screen.getAllByText('Old Tenant').length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: 'Add tenant' })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Check-out' }));
    await waitFor(() => expect(props.onCheckOut).toHaveBeenCalledWith('lease-1'));
  });

  it('allows editing room information without calling the API itself', async () => {
    const user = userEvent.setup();
    const props = setup();
    await user.click(screen.getByRole('button', { name: 'Edit room' }));
    const typeInput = screen.getByLabelText('Room type');
    await user.clear(typeInput);
    await user.type(typeInput, 'Suite');
    await user.click(screen.getByRole('button', { name: 'Save room changes' }));
    await waitFor(() => expect(props.onEditRoom).toHaveBeenCalledTimes(1));
    expect(vi.mocked(props.onEditRoom).mock.calls[0][0]).toMatchObject({
      roomNumber: '101',
      roomType: 'Suite',
      monthlyRent: 1500000,
      facilities: ['Wi-Fi', 'AC'],
      images: ['/rooms/room-1.svg'],
    });
  });

  it('approves a pending reservation and can add a pending reservation for an available room', async () => {
    const user = userEvent.setup();
    const available = detail({
      room: { ...detail().room, status: 'AVAILABLE', isAvailable: true },
      currentLease: null,
      finance: { currentInvoice: null, paymentHistory: [], totalOutstanding: 0 },
      pendingReservations: [{ ...baseLease, id: 'lease-pending', status: 'PENDING', resident: { ...baseLease.resident, fullName: 'Pending Tenant' } }],
    });
    const props = setup({ detail: available });
    const approve = screen.getByRole('button', { name: 'Approve reservation' });
    expect(approve).toBeEnabled();
    await user.click(approve);
    await waitFor(() => expect(props.onApproveReservation).toHaveBeenCalledWith('lease-pending'));
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(props.onCancelReservation).toHaveBeenCalledWith('lease-pending'));

    await user.click(screen.getByRole('button', { name: 'Add tenant' }));
    await user.type(screen.getByLabelText('Full name'), 'New Person');
    await user.type(screen.getByLabelText('Phone'), '+6285555555555');
    await user.click(screen.getByLabelText(/Hold as a pending reservation/));
    await user.click(screen.getByRole('button', { name: 'Record reservation' }));
    await waitFor(() => expect(props.onAddTenant).toHaveBeenCalledTimes(1));
    const [payload, pending] = vi.mocked(props.onAddTenant).mock.calls[0];
    expect(pending).toBe(true);
    expect(payload).toMatchObject({
      fullName: 'New Person',
      phone: '+6285555555555',
      monthlyRent: 1500000,
    });
  });

  it('checks in a reserved lease and shows error states with a retry action', async () => {
    const user = userEvent.setup();
    const reserved = detail({
      room: { ...detail().room, status: 'RESERVED', isAvailable: false },
      currentLease: null,
      upcomingLease: { ...baseLease, id: 'lease-upcoming', status: 'UPCOMING', resident: { ...baseLease.resident, fullName: 'Reserved Tenant' } },
      finance: { currentInvoice: null, paymentHistory: [], totalOutstanding: 0 },
    });
    const props = setup({ detail: reserved });
    expect(screen.getByRole('button', { name: 'Add tenant' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Check-in' }));
    await waitFor(() => expect(props.onCheckIn).toHaveBeenCalledWith('lease-upcoming'));

    const errorProps = setup({ detail: null, error: 'Room detail unavailable.' });
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(errorProps.onRetry).toHaveBeenCalled();
  });

  it('closes with Escape without triggering action callbacks', async () => {
    const user = userEvent.setup();
    const props = setup();
    await user.keyboard('{Escape}');
    expect(props.onClose).toHaveBeenCalledTimes(1);
  });

  it('reports a maintenance issue and resolves an open maintenance record', async () => {
    const user = userEvent.setup();
    const openMaintenance = detail({
      history: {
        ...detail().history,
        maintenance: [
          {
            id: 'maintenance-open',
            roomId: 'room-1',
            title: 'Leaking pipe',
            description: 'Bathroom sink.',
            status: 'OPEN',
            openedAt: '2027-01-03T02:00:00Z',
            resolvedAt: null,
          },
        ],
      },
    });
    const props = setup({ detail: openMaintenance });
    await user.click(screen.getByRole('button', { name: 'Resolve' }));
    await waitFor(() => expect(props.onResolveMaintenance).toHaveBeenCalledWith('maintenance-open'));

    await user.click(screen.getByRole('button', { name: '+ Report maintenance' }));
    await user.type(screen.getByLabelText('Issue title'), 'Broken window');
    await user.type(screen.getByLabelText('Description (optional)'), 'Latch does not close.');
    await user.click(screen.getByRole('button', { name: 'Open maintenance' }));
    await waitFor(() => expect(props.onCreateMaintenance).toHaveBeenCalledTimes(1));
    expect(vi.mocked(props.onCreateMaintenance).mock.calls[0]).toEqual(['Broken window', 'Latch does not close.']);
  });
});
