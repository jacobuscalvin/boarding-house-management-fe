import { useEffect, useRef, useState, type FormEvent } from 'react';
import { errorMessage } from '../api/client';
import {
  addDaysLocal,
  formatDateOnly,
  formatDateTime,
  formatIDR,
  leaseStatusLabel,
  paymentMethodLabel,
  paymentStatusLabel,
  todayLocalDate,
} from '../lib/format';
import { ROOM_STATUS_META, statusLabel } from './constants';
import type { RoomDetail, RoomStatus } from './types';
import type { AddTenantInput, RoomUpdateInput } from '../../features/admin/admin-api';

interface RoomDetailDrawerProps {
  open: boolean;
  detail: RoomDetail | null;
  loading: boolean;
  error: string | null;
  onClose: () => void;
  onRetry: () => void;
  onEditRoom: (payload: RoomUpdateInput) => Promise<void>;
  onAddTenant: (payload: AddTenantInput, pending: boolean) => Promise<void>;
  onApproveReservation: (leaseId: string) => Promise<void>;
  onCheckIn: (leaseId: string) => Promise<void>;
  onCheckOut: (leaseId: string) => Promise<void>;
  onCancelReservation: (leaseId: string) => Promise<void>;
  onCreateMaintenance: (title: string, description: string) => Promise<void>;
  onResolveMaintenance: (maintenanceId: string) => Promise<void>;
}

const splitList = (value: string): string[] =>
  value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);

function StatusBadge({ status }: { status: RoomStatus }) {
  const meta = ROOM_STATUS_META[status];
  return (
    <span
      className="fp-badge"
      style={{ backgroundColor: meta.fill, color: meta.text, borderColor: meta.border }}
      data-status={status}
    >
      <span className="fp-badge__dot" style={{ backgroundColor: meta.border }} aria-hidden="true" />
      {statusLabel(status)}
    </span>
  );
}

function ImageGallery({ images, alt }: { images: string[]; alt: string }) {
  if (images.length === 0) {
    return <div className="fp-image-empty">No room images have been added.</div>;
  }
  return (
    <div className="fp-image-gallery">
      {images.map((src, index) => (
        <img key={`${src}-${index}`} src={src} alt={`${alt} image ${index + 1}`} loading="lazy" />
      ))}
    </div>
  );
}

/**
 * Admin room drawer. It receives all data and action callbacks from the page;
 * it never calls the API and is never rendered for public guests.
 */
export function RoomDetailDrawer({
  open,
  detail,
  loading,
  error,
  onClose,
  onRetry,
  onEditRoom,
  onAddTenant,
  onApproveReservation,
  onCheckIn,
  onCheckOut,
  onCancelReservation,
  onCreateMaintenance,
  onResolveMaintenance,
}: RoomDetailDrawerProps) {
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  const financeRef = useRef<HTMLElement>(null);
  const historyRef = useRef<HTMLElement>(null);
  const [editing, setEditing] = useState(false);
  const [addingTenant, setAddingTenant] = useState(false);
  const [pendingAction, setPendingAction] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const [roomNumber, setRoomNumber] = useState('');
  const [roomType, setRoomType] = useState('');
  const [monthlyRent, setMonthlyRent] = useState('');
  const [facilities, setFacilities] = useState('');
  const [images, setImages] = useState('');
  const [notes, setNotes] = useState('');
  const [lifecycleStatus, setLifecycleStatus] = useState<'ACTIVE' | 'INACTIVE'>('ACTIVE');

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [emergencyName, setEmergencyName] = useState('');
  const [emergencyPhone, setEmergencyPhone] = useState('');
  const [profileNotes, setProfileNotes] = useState('');
  const [startDate, setStartDate] = useState(todayLocalDate());
  const [endDate, setEndDate] = useState(addDaysLocal(30));
  const [tenantRent, setTenantRent] = useState('');
  const [pendingReservation, setPendingReservation] = useState(false);
  const [addingMaintenance, setAddingMaintenance] = useState(false);
  const [maintenanceTitle, setMaintenanceTitle] = useState('');
  const [maintenanceDescription, setMaintenanceDescription] = useState('');

  const room = detail?.room ?? null;
  const addTenantAllowed = Boolean(
    room &&
      room.lifecycleStatus === 'ACTIVE' &&
      !['OCCUPIED', 'RESERVED', 'MAINTENANCE'].includes(room.status),
  );
  const approveAllowed =
    room?.lifecycleStatus === 'ACTIVE' && room.status === 'AVAILABLE';

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    setEditing(false);
    setAddingTenant(false);
    setAddingMaintenance(false);
    setPendingAction(null);
    setActionError(null);
    setFormError(null);
    const previouslyFocused = document.activeElement as HTMLElement | null;
    window.setTimeout(() => closeButtonRef.current?.focus(), 0);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCloseRef.current();
    };
    window.addEventListener('keydown', onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
      previouslyFocused?.focus?.();
    };
  }, [open]);

  useEffect(() => {
    setEditing(false);
    setAddingTenant(false);
    setAddingMaintenance(false);
    setActionError(null);
    setFormError(null);
  }, [detail?.room.id]);

  if (!open) return null;

  const runAction = async (label: string, action: () => Promise<void>) => {
    setPendingAction(label);
    setActionError(null);
    try {
      await action();
      return true;
    } catch (caught) {
      setActionError(errorMessage(caught));
      return false;
    } finally {
      setPendingAction(null);
    }
  };

  const startEditingRoom = () => {
    if (!detail) return;
    setRoomNumber(detail.room.roomNumber);
    setRoomType(detail.room.roomType);
    setMonthlyRent(String(detail.room.monthlyRent));
    setFacilities(detail.room.facilities.join(', '));
    setImages(detail.room.images.join(', '));
    setNotes(detail.room.notes);
    setLifecycleStatus(detail.room.lifecycleStatus);
    setFormError(null);
    setEditing(true);
    setAddingTenant(false);
  };

  const startAddingTenant = () => {
    if (!detail) return;
    setFullName('');
    setPhone('');
    setEmail('');
    setEmergencyName('');
    setEmergencyPhone('');
    setProfileNotes('');
    setStartDate(todayLocalDate());
    setEndDate(addDaysLocal(30));
    setTenantRent(String(detail.room.monthlyRent));
    setPendingReservation(false);
    setFormError(null);
    setAddingTenant(true);
    setEditing(false);
  };

  const submitRoomEdit = async (event: FormEvent) => {
    event.preventDefault();
    const rent = Number(monthlyRent);
    if (!Number.isFinite(rent) || rent <= 0) {
      setFormError('Monthly rent must be a positive number.');
      return;
    }
    const payload: RoomUpdateInput = {
      roomNumber: roomNumber.trim(),
      roomType: roomType.trim(),
      monthlyRent: Math.round(rent),
      facilities: splitList(facilities),
      images: splitList(images),
      notes: notes.trim(),
      status: lifecycleStatus,
    };
    setPendingAction('edit-room');
    setFormError(null);
    setActionError(null);
    try {
      await onEditRoom(payload);
      setEditing(false);
    } catch (caught) {
      setFormError(errorMessage(caught));
    } finally {
      setPendingAction(null);
    }
  };

  const submitTenant = async (event: FormEvent) => {
    event.preventDefault();
    const rent = Number(tenantRent);
    if (!Number.isFinite(rent) || rent <= 0) {
      setFormError('Monthly rent must be a positive number.');
      return;
    }
    const payload: AddTenantInput = {
      fullName: fullName.trim(),
      phone: phone.trim(),
      email: email.trim() ? email.trim() : undefined,
      emergencyContactName: emergencyName.trim() ? emergencyName.trim() : undefined,
      emergencyContactPhone: emergencyPhone.trim() ? emergencyPhone.trim() : undefined,
      profileNotes: profileNotes.trim() ? profileNotes.trim() : undefined,
      startDate,
      endDate: endDate || null,
      monthlyRent: Math.round(rent),
    };
    setPendingAction('add-tenant');
    setFormError(null);
    setActionError(null);
    try {
      await onAddTenant(payload, pendingReservation);
      setAddingTenant(false);
    } catch (caught) {
      setFormError(errorMessage(caught));
    } finally {
      setPendingAction(null);
    }
  };

  const startMaintenance = () => {
    setMaintenanceTitle('');
    setMaintenanceDescription('');
    setFormError(null);
    setActionError(null);
    setEditing(false);
    setAddingTenant(false);
    setAddingMaintenance(true);
  };

  const submitMaintenance = async (event: FormEvent) => {
    event.preventDefault();
    if (!maintenanceTitle.trim()) {
      setFormError('A maintenance title is required.');
      return;
    }
    setPendingAction('maintenance-create');
    setFormError(null);
    setActionError(null);
    try {
      await onCreateMaintenance(maintenanceTitle.trim(), maintenanceDescription.trim());
      setAddingMaintenance(false);
    } catch (caught) {
      setFormError(errorMessage(caught));
    } finally {
      setPendingAction(null);
    }
  };

  const scrollTo = (element: HTMLElement | null) => {
    element?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div
      className="drawer-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <aside className="room-drawer" role="dialog" aria-modal="true" aria-labelledby="room-drawer-title">
        <header className="room-drawer__header">
          <div>
            {room && (
              <p className="eyebrow">
                {room.propertyName} · {room.floorName}
              </p>
            )}
            <h2 id="room-drawer-title">{room ? `Room ${room.roomNumber}` : 'Room details'}</h2>
            {room && (
              <div className="room-drawer__meta">
                <StatusBadge status={room.status} />
                <span>{room.roomType}</span>
                <span>{formatIDR(room.monthlyRent)} / month</span>
              </div>
            )}
          </div>
          <button ref={closeButtonRef} type="button" className="drawer-close" onClick={onClose} aria-label="Close room details">
            ×
          </button>
        </header>

        <div className="room-drawer__body">
          {loading && !detail && (
            <div className="drawer-state" role="status">
              <div className="fp-spinner" aria-hidden="true" />
              <p>Loading room details…</p>
            </div>
          )}
          {error && !detail && (
            <div className="drawer-state drawer-state--error" role="alert">
              <h3>Could not load this room</h3>
              <p>{error}</p>
              <button type="button" className="fp-button fp-button--primary" onClick={onRetry}>Try again</button>
            </div>
          )}
          {actionError && <div className="fp-alert fp-alert--error" role="alert">{actionError}</div>}
          {detail && room && (
            <>
              <div className="room-drawer__quick-actions" aria-label="Room actions">
                <button
                  type="button"
                  className="fp-button fp-button--secondary fp-button--compact"
                  onClick={startEditingRoom}
                  disabled={pendingAction !== null}
                >
                  Edit room
                </button>
                <button
                  type="button"
                  className="fp-button fp-button--primary fp-button--compact"
                  onClick={startAddingTenant}
                  disabled={!addTenantAllowed || pendingAction !== null}
                  title={addTenantAllowed ? undefined : 'The room is inactive, occupied, reserved, or under maintenance.'}
                >
                  Add tenant
                </button>
                <button type="button" className="fp-button fp-button--ghost fp-button--compact" onClick={() => scrollTo(financeRef.current)}>
                  View invoices
                </button>
                <button type="button" className="fp-button fp-button--ghost fp-button--compact" onClick={() => scrollTo(historyRef.current)}>
                  View rental history
                </button>
              </div>

              {editing && (
                <form className="drawer-form" onSubmit={submitRoomEdit} aria-label="Edit room">
                  <div className="drawer-form__title">
                    <h3>Edit room information</h3>
                    <button type="button" className="text-button" onClick={() => setEditing(false)}>Cancel</button>
                  </div>
                  <div className="fp-field-grid fp-field-grid--two">
                    <div className="fp-field">
                      <label htmlFor="edit-room-number">Room number</label>
                      <input id="edit-room-number" value={roomNumber} onChange={(e) => setRoomNumber(e.target.value)} maxLength={20} required />
                    </div>
                    <div className="fp-field">
                      <label htmlFor="edit-room-type">Room type</label>
                      <input id="edit-room-type" value={roomType} onChange={(e) => setRoomType(e.target.value)} maxLength={60} required />
                    </div>
                    <div className="fp-field">
                      <label htmlFor="edit-room-rent">Monthly rent (IDR)</label>
                      <input id="edit-room-rent" type="number" min={1} value={monthlyRent} onChange={(e) => setMonthlyRent(e.target.value)} required />
                    </div>
                    <div className="fp-field">
                      <label htmlFor="edit-room-status">Room lifecycle</label>
                      <select id="edit-room-status" value={lifecycleStatus} onChange={(e) => setLifecycleStatus(e.target.value as 'ACTIVE' | 'INACTIVE')}>
                        <option value="ACTIVE">Active</option>
                        <option value="INACTIVE">Inactive</option>
                      </select>
                    </div>
                  </div>
                  <div className="fp-field">
                    <label htmlFor="edit-room-facilities">Facilities</label>
                    <input id="edit-room-facilities" value={facilities} onChange={(e) => setFacilities(e.target.value)} placeholder="Wi-Fi, Desk, AC" />
                    <small>Comma-separated. These are public-safe details.</small>
                  </div>
                  <div className="fp-field">
                    <label htmlFor="edit-room-images">Image URLs</label>
                    <input id="edit-room-images" value={images} onChange={(e) => setImages(e.target.value)} placeholder="/rooms/room-1.svg, https://…" />
                    <small>Comma-separated image paths or URLs.</small>
                  </div>
                  <div className="fp-field">
                    <label htmlFor="edit-room-notes">Internal notes</label>
                    <textarea id="edit-room-notes" rows={3} maxLength={2000} value={notes} onChange={(e) => setNotes(e.target.value)} />
                    <small>Internal only; never returned by the public API.</small>
                  </div>
                  {formError && <div className="fp-alert fp-alert--error" role="alert">{formError}</div>}
                  <div className="drawer-form__actions">
                    <button type="submit" className="fp-button fp-button--primary" disabled={pendingAction !== null}>
                      {pendingAction === 'edit-room' ? 'Saving…' : 'Save room changes'}
                    </button>
                  </div>
                </form>
              )}

              {addingTenant && (
                <form className="drawer-form" onSubmit={submitTenant} aria-label="Add tenant">
                  <div className="drawer-form__title">
                    <h3>Add tenant</h3>
                    <button type="button" className="text-button" onClick={() => setAddingTenant(false)}>Cancel</button>
                  </div>
                  <p className="drawer-form__intro">
                    Adding a tenant creates a resident profile and a reserved lease. Check-in is a separate step.
                  </p>
                  <div className="fp-field-grid fp-field-grid--two">
                    <div className="fp-field">
                      <label htmlFor="tenant-name">Full name</label>
                      <input id="tenant-name" value={fullName} onChange={(e) => setFullName(e.target.value)} maxLength={120} required />
                    </div>
                    <div className="fp-field">
                      <label htmlFor="tenant-phone">Phone</label>
                      <input id="tenant-phone" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={30} required />
                    </div>
                    <div className="fp-field">
                      <label htmlFor="tenant-email">Email (optional)</label>
                      <input id="tenant-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={254} />
                    </div>
                    <div className="fp-field">
                      <label htmlFor="tenant-rent">Monthly rent (IDR)</label>
                      <input id="tenant-rent" type="number" min={1} value={tenantRent} onChange={(e) => setTenantRent(e.target.value)} required />
                    </div>
                    <div className="fp-field">
                      <label htmlFor="tenant-start">Rental start</label>
                      <input id="tenant-start" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} required />
                    </div>
                    <div className="fp-field">
                      <label htmlFor="tenant-end">Rental end (optional)</label>
                      <input id="tenant-end" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
                    </div>
                    <div className="fp-field">
                      <label htmlFor="tenant-emergency-name">Emergency contact</label>
                      <input id="tenant-emergency-name" value={emergencyName} onChange={(e) => setEmergencyName(e.target.value)} maxLength={120} />
                    </div>
                    <div className="fp-field">
                      <label htmlFor="tenant-emergency-phone">Emergency phone</label>
                      <input id="tenant-emergency-phone" value={emergencyPhone} onChange={(e) => setEmergencyPhone(e.target.value)} maxLength={30} />
                    </div>
                  </div>
                  <div className="fp-field">
                    <label htmlFor="tenant-notes">Tenant profile notes</label>
                    <textarea id="tenant-notes" rows={2} maxLength={2000} value={profileNotes} onChange={(e) => setProfileNotes(e.target.value)} />
                  </div>
                  <label className="fp-checkbox">
                    <input type="checkbox" checked={pendingReservation} onChange={(e) => setPendingReservation(e.target.checked)} />
                    <span>
                      Hold as a pending reservation
                      <small>The room stays Available until an administrator approves it.</small>
                    </span>
                  </label>
                  {formError && <div className="fp-alert fp-alert--error" role="alert">{formError}</div>}
                  <div className="drawer-form__actions">
                    <button type="submit" className="fp-button fp-button--primary" disabled={pendingAction !== null}>
                      {pendingAction === 'add-tenant'
                        ? 'Saving…'
                        : pendingReservation
                          ? 'Record reservation'
                          : 'Add tenant'}
                    </button>
                  </div>
                </form>
              )}

              <section className="drawer-section" aria-labelledby="room-info-heading">
                <h3 id="room-info-heading">Room information</h3>
                <div className="drawer-facts">
                  <div><span>Property</span><strong>{room.propertyName}</strong></div>
                  <div><span>Floor</span><strong>{room.floorName}</strong></div>
                  <div><span>Room type</span><strong>{room.roomType}</strong></div>
                  <div><span>Rental price</span><strong>{formatIDR(room.monthlyRent)} / month</strong></div>
                  <div><span>Lifecycle</span><strong>{room.lifecycleStatus === 'ACTIVE' ? 'Active' : 'Inactive'}</strong></div>
                  <div><span>Derived status</span><strong>{statusLabel(room.status)}</strong></div>
                </div>
                <div className="drawer-subsection">
                  <h4>Facilities</h4>
                  {room.facilities.length > 0 ? (
                    <ul className="tag-list">
                      {room.facilities.map((facility) => <li key={facility}>{facility}</li>)}
                    </ul>
                  ) : (
                    <p className="muted">No facilities recorded.</p>
                  )}
                </div>
                <div className="drawer-subsection">
                  <h4>Room images</h4>
                  <ImageGallery images={room.images} alt={`Room ${room.roomNumber}`} />
                </div>
                {room.notes && (
                  <div className="drawer-subsection">
                    <h4>Internal notes</h4>
                    <p className="drawer-note">{room.notes}</p>
                  </div>
                )}
              </section>

              <section className="drawer-section" aria-labelledby="tenant-heading">
                <h3 id="tenant-heading">Current tenant</h3>
                {detail.currentLease ? (
                  <div className="tenant-card">
                    <div className="tenant-card__head">
                      <div>
                        <h4>{detail.currentLease.resident.fullName}</h4>
                        <p>
                          {formatDateOnly(detail.currentLease.startDate)} →{' '}
                          {detail.currentLease.endDate ? formatDateOnly(detail.currentLease.endDate) : 'open-ended'}
                        </p>
                      </div>
                      <span className="fp-chip">Lease {leaseStatusLabel[detail.currentLease.status] ?? detail.currentLease.status}</span>
                    </div>
                    <dl className="tenant-facts">
                      <div><dt>Phone</dt><dd>{detail.currentLease.resident.phone}</dd></div>
                      <div><dt>Email</dt><dd>{detail.currentLease.resident.email || 'Not provided'}</dd></div>
                      <div><dt>Emergency contact</dt><dd>{detail.currentLease.resident.emergencyContactName || 'Not provided'}</dd></div>
                      <div><dt>Emergency phone</dt><dd>{detail.currentLease.resident.emergencyContactPhone || 'Not provided'}</dd></div>
                    </dl>
                    {detail.currentLease.resident.profileNotes && (
                      <p className="drawer-note">{detail.currentLease.resident.profileNotes}</p>
                    )}
                    <div className="drawer-section__actions">
                      <button
                        type="button"
                        className="fp-button fp-button--danger fp-button--compact"
                        disabled={pendingAction !== null}
                        onClick={() => runAction('cancel-upcoming', () => onCancelReservation(detail.upcomingLease!.id))}
                      >
                        {pendingAction === 'cancel-upcoming' ? 'Canceling…' : 'Cancel reservation'}
                      </button>
                      <button
                        type="button"
                        className="fp-button fp-button--danger fp-button--compact"
                        disabled={pendingAction !== null}
                        onClick={() => runAction('check-out', () => onCheckOut(detail.currentLease!.id))}
                      >
                        {pendingAction === 'check-out' ? 'Checking out…' : 'Check-out'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="muted">No tenant is currently checked in.</p>
                )}

                {detail.upcomingLease && (
                  <div className="tenant-card tenant-card--upcoming">
                    <div className="tenant-card__head">
                      <div>
                        <h4>Reserved for {detail.upcomingLease.resident.fullName}</h4>
                        <p>
                          {formatDateOnly(detail.upcomingLease.startDate)} →{' '}
                          {detail.upcomingLease.endDate ? formatDateOnly(detail.upcomingLease.endDate) : 'open-ended'}
                        </p>
                      </div>
                      <span className="fp-chip">Reserved</span>
                    </div>
                    <p className="muted">
                      {detail.upcomingLease.resident.phone} · {formatIDR(detail.upcomingLease.monthlyRent)} / month
                    </p>
                    <div className="drawer-section__actions">
                      <button
                        type="button"
                        className="fp-button fp-button--primary fp-button--compact"
                        disabled={pendingAction !== null || room.status !== 'RESERVED'}
                        title={room.status === 'RESERVED' ? undefined : 'The room is not currently in Reserved status.'}
                        onClick={() => runAction('check-in', () => onCheckIn(detail.upcomingLease!.id))}
                      >
                        {pendingAction === 'check-in' ? 'Checking in…' : 'Check-in'}
                      </button>
                    </div>
                  </div>
                )}

                {detail.pendingReservations.length > 0 && (
                  <div className="drawer-subsection">
                    <h4>Reservations awaiting approval</h4>
                    <div className="stack">
                      {detail.pendingReservations.map((reservation) => (
                        <div key={reservation.id} className="reservation-row">
                          <div>
                            <strong>{reservation.resident.fullName}</strong>
                            <p>
                              {formatDateOnly(reservation.startDate)} →{' '}
                              {reservation.endDate ? formatDateOnly(reservation.endDate) : 'open-ended'} ·{' '}
                              {formatIDR(reservation.monthlyRent)} / month
                            </p>
                          </div>
                          <button
                            type="button"
                            className="fp-button fp-button--secondary fp-button--compact"
                            disabled={pendingAction !== null}
                            onClick={() => runAction('cancel-pending', () => onCancelReservation(reservation.id))}
                          >
                            {pendingAction === 'cancel-pending' ? 'Canceling…' : 'Cancel'}
                          </button>
                          <button
                            type="button"
                            className="fp-button fp-button--primary fp-button--compact"
                            disabled={pendingAction !== null || !approveAllowed}
                            title={approveAllowed ? undefined : 'Only an available room can approve a reservation.'}
                            onClick={() => runAction('approve', () => onApproveReservation(reservation.id))}
                          >
                            {pendingAction === 'approve' ? 'Approving…' : 'Approve reservation'}
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </section>

              <section ref={financeRef} className="drawer-section" aria-labelledby="finance-heading">
                <h3 id="finance-heading">Financial</h3>
                {detail.finance.currentInvoice ? (
                  <div className="invoice-card">
                    <div className="invoice-card__head">
                      <div>
                        <span className="eyebrow">Current invoice</span>
                        <h4>{detail.finance.currentInvoice.invoiceNumber}</h4>
                      </div>
                      <span className="fp-chip">{paymentStatusLabel[detail.finance.currentInvoice.paymentStatus] ?? detail.finance.currentInvoice.paymentStatus}</span>
                    </div>
                    <dl className="money-grid">
                      <div><dt>Invoice total</dt><dd>{formatIDR(detail.finance.currentInvoice.totalAmount)}</dd></div>
                      <div><dt>Paid</dt><dd>{formatIDR(detail.finance.currentInvoice.paidAmount)}</dd></div>
                      <div><dt>Outstanding</dt><dd className="money-due">{formatIDR(detail.finance.currentInvoice.outstandingAmount)}</dd></div>
                    </dl>
                    <p className="muted">
                      Due {formatDateOnly(detail.finance.currentInvoice.dueDate)} · Period{' '}
                      {formatDateOnly(detail.finance.currentInvoice.billingPeriodStart)} –{' '}
                      {formatDateOnly(detail.finance.currentInvoice.billingPeriodEnd)}
                    </p>
                  </div>
                ) : (
                  <p className="muted">No current invoice for this room.</p>
                )}
                <div className="drawer-subsection">
                  <h4>Payment history</h4>
                  {detail.finance.paymentHistory.length > 0 ? (
                    <div className="table-scroll">
                      <table className="data-table">
                        <thead>
                          <tr><th>Date</th><th>Receipt</th><th>Method</th><th>Amount</th><th>Status</th></tr>
                        </thead>
                        <tbody>
                          {detail.finance.paymentHistory.map((payment) => (
                            <tr key={payment.id}>
                              <td>{formatDateTime(payment.paidAt)}</td>
                              <td>{payment.paymentNumber}</td>
                              <td>{paymentMethodLabel[payment.method] ?? payment.method}</td>
                              <td>{formatIDR(payment.amount)}</td>
                              <td>{payment.status === 'POSTED' ? 'Posted' : 'Voided'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <p className="muted">No payments recorded for the current lease.</p>
                  )}
                </div>
              </section>

              <section ref={historyRef} className="drawer-section" aria-labelledby="history-heading">
                <h3 id="history-heading">Room history</h3>
                <div className="drawer-subsection">
                  <h4>Previous tenants</h4>
                  {detail.history.previousTenants.length > 0 ? (
                    <ul className="tag-list">
                      {detail.history.previousTenants.map((tenant) => <li key={tenant.id}>{tenant.fullName}</li>)}
                    </ul>
                  ) : (
                    <p className="muted">No previous tenants.</p>
                  )}
                </div>
                <div className="drawer-subsection">
                  <h4>Previous rental periods</h4>
                  {detail.history.previousLeases.length > 0 ? (
                    <ul className="history-list">
                      {detail.history.previousLeases.map((lease) => (
                        <li key={lease.id}>
                          <strong>{lease.resident.fullName}</strong>
                          <span>
                            {formatDateOnly(lease.startDate)} → {lease.endDate ? formatDateOnly(lease.endDate) : 'open-ended'} ·{' '}
                            {formatIDR(lease.monthlyRent)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="muted">No previous rental periods.</p>
                  )}
                </div>
                <div className="drawer-subsection">
                  <div className="drawer-subsection__head">
                    <h4>Maintenance records</h4>
                    {!addingMaintenance && (
                      <button type="button" className="text-button" onClick={startMaintenance}>
                        + Report maintenance
                      </button>
                    )}
                  </div>
                  {addingMaintenance && (
                    <form className="drawer-form drawer-form--compact" onSubmit={submitMaintenance} aria-label="Report maintenance">
                      <div className="fp-field">
                        <label htmlFor="maintenance-title">Issue title</label>
                        <input
                          id="maintenance-title"
                          value={maintenanceTitle}
                          maxLength={120}
                          onChange={(event) => setMaintenanceTitle(event.target.value)}
                          required
                        />
                      </div>
                      <div className="fp-field">
                        <label htmlFor="maintenance-description">Description (optional)</label>
                        <textarea
                          id="maintenance-description"
                          rows={2}
                          maxLength={2000}
                          value={maintenanceDescription}
                          onChange={(event) => setMaintenanceDescription(event.target.value)}
                        />
                      </div>
                      {formError && <div className="fp-alert fp-alert--error" role="alert">{formError}</div>}
                      <div className="drawer-form__actions">
                        <button type="button" className="fp-button fp-button--secondary fp-button--compact" onClick={() => setAddingMaintenance(false)}>
                          Cancel
                        </button>
                        <button type="submit" className="fp-button fp-button--primary fp-button--compact" disabled={pendingAction !== null}>
                          {pendingAction === 'maintenance-create' ? 'Reporting…' : 'Open maintenance'}
                        </button>
                      </div>
                    </form>
                  )}
                  {detail.history.maintenance.length > 0 ? (
                    <ul className="history-list">
                      {detail.history.maintenance.map((record) => (
                        <li key={record.id} className="history-list__row">
                          <div>
                            <strong>{record.title}</strong>
                            <span>
                              {record.status === 'RESOLVED' ? 'Resolved' : 'Open'} · {formatDateTime(record.openedAt)}
                              {record.description ? ` — ${record.description}` : ''}
                            </span>
                          </div>
                          {record.status !== 'RESOLVED' && (
                            <button
                              type="button"
                              className="fp-button fp-button--secondary fp-button--compact"
                              disabled={pendingAction !== null}
                              onClick={() => runAction(`resolve-${record.id}`, () => onResolveMaintenance(record.id))}
                            >
                              {pendingAction === `resolve-${record.id}` ? 'Resolving…' : 'Resolve'}
                            </button>
                          )}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="muted">No maintenance records.</p>
                  )}
                </div>
              </section>
            </>
          )}
        </div>
      </aside>
    </div>
  );
}
