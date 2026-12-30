import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Bike,
  CheckCircle2,
  Clock,
  Edit3,
  Loader2,
  MapPin,
  MessageCircle,
  PackageCheck,
  Phone,
  Plus,
  Truck,
  XCircle,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  inviteRestaurantStaff,
  markNotificationRead,
  setMyDriverAvailability,
  updateDeliveryStatus,
  updateDriverProfile,
} from '../../lib/restaurantService';
import {
  buildWhatsAppLink,
  computeDriverAvailability,
  formatCurrency,
  formatShortDate,
  formatTime,
  getDeliveryStatusBadgeClass,
  getDeliveryStatusLabel,
  getDriverAvailabilityBadgeClass,
  getDriverAvailabilityLabel,
  getOrderAmountDueLabel,
  getPaymentMethodLabel,
  getPaymentStatusBadgeClass,
  getPaymentStatusLabel,
} from '../../lib/utils';
import type { DeliveryStatus, DriverAvailability, Order, RestaurantMember } from '../../types/restaurant';
import { Modal } from '../ui/Modal';
import { AssignDriverModal } from './AssignDriverModal';

export const DeliveryView: React.FC = () => {
  const {
    activeRestaurant,
    orders,
    members,
    notifications,
    firebaseUser,
    profile,
    activeRole,
    focusedOrderId,
    setFocusedOrderId,
    notificationPermission,
    requestNotificationPermission,
    toast,
  } = useApp();

  const currency = activeRestaurant?.currency || 'PKR';
  const isRiderOnly = activeRole === 'delivery';
  const canDispatch = ['super_admin', 'owner', 'manager'].includes(activeRole);

  const [tab, setTab] = useState<'unassigned' | 'active' | 'completed' | 'cancelled'>(
    isRiderOnly ? 'active' : 'unassigned'
  );
  const [busyId, setBusyId] = useState<string | null>(null);
  const [assignModalOrder, setAssignModalOrder] = useState<Order | null>(null);
  const [delayModalOrder, setDelayModalOrder] = useState<Order | null>(null);
  const [delayMinutes, setDelayMinutes] = useState(15);
  const [delayNote, setDelayNote] = useState('');
  const [highlightedOrderId, setHighlightedOrderId] = useState<string | null>(null);

  // Add / Edit Driver modal state (owner/manager only)
  const [driverModalOpen, setDriverModalOpen] = useState(false);
  const [editingDriver, setEditingDriver] = useState<RestaurantMember | null>(null);
  const [drvName, setDrvName] = useState('');
  const [drvEmail, setDrvEmail] = useState('');
  const [drvPhone, setDrvPhone] = useState('');
  const [drvVehicle, setDrvVehicle] = useState('Bike');
  const [drvRegNo, setDrvRegNo] = useState('');
  const [drvZones, setDrvZones] = useState('');
  const [drvStatus, setDrvStatus] = useState<'active' | 'inactive'>('active');
  const [drvAvailability, setDrvAvailability] = useState<DriverAvailability>('available');
  const [drvSaving, setDrvSaving] = useState(false);
  const [togglingSelfAvail, setTogglingSelfAvail] = useState(false);

  const allDrivers = useMemo(
    () => members.filter((m) => m.role === 'delivery'),
    [members]
  );

  const myMember = useMemo(
    () => (firebaseUser ? members.find((m) => m.uid === firebaseUser.uid) : undefined),
    [members, firebaseUser]
  );

  const myStats = useMemo(
    () => (myMember ? computeDriverAvailability(myMember, orders) : null),
    [myMember, orders]
  );

  const unreadDriverNotifs = useMemo(
    () =>
      firebaseUser
        ? notifications.filter((n) => n.recipientUid === firebaseUser.uid && !n.read)
        : [],
    [notifications, firebaseUser]
  );

  const deliveryOrders = useMemo(() => {
    const base = orders.filter((o) => o.orderType === 'delivery');
    const scoped =
      isRiderOnly && firebaseUser
        ? base.filter((o) => o.deliveryStaffUid === firebaseUser.uid)
        : base;
    return [...scoped].sort((a, b) => b.orderedAt.localeCompare(a.orderedAt));
  }, [orders, isRiderOnly, firebaseUser]);

  const groups = useMemo(() => {
    const unassigned: Order[] = [];
    const active: Order[] = [];
    const completed: Order[] = [];
    const cancelled: Order[] = [];

    for (const o of deliveryOrders) {
      if (o.status === 'cancelled' || o.deliveryStatus === 'cancelled' || o.deliveryStatus === 'failed_delivery') {
        cancelled.push(o);
      } else if (o.status === 'completed' || o.deliveryStatus === 'delivered') {
        completed.push(o);
      } else if (!o.deliveryStaffUid || o.deliveryStatus === 'awaiting_assignment') {
        unassigned.push(o);
      } else {
        active.push(o);
      }
    }
    return { unassigned, active, completed, cancelled };
  }, [deliveryOrders]);

  // Navigate directly to a specific order when clicked from Notification Bell
  useEffect(() => {
    if (!focusedOrderId) return;
    const target = deliveryOrders.find((o) => o.id === focusedOrderId);
    if (target) {
      if (groups.unassigned.some((o) => o.id === target.id)) setTab('unassigned');
      else if (groups.active.some((o) => o.id === target.id)) setTab('active');
      else if (groups.completed.some((o) => o.id === target.id)) setTab('completed');
      else if (groups.cancelled.some((o) => o.id === target.id)) setTab('cancelled');
      setHighlightedOrderId(target.id);
      setFocusedOrderId(null);
      window.setTimeout(() => setHighlightedOrderId(null), 3500);
    }
  }, [focusedOrderId, deliveryOrders, groups, setFocusedOrderId]);

  const visibleOrders = groups[tab];

  const openAddDriver = () => {
    setEditingDriver(null);
    setDrvName('');
    setDrvEmail('');
    setDrvPhone('');
    setDrvVehicle('Bike');
    setDrvRegNo('');
    setDrvZones('');
    setDrvStatus('active');
    setDrvAvailability('available');
    setDriverModalOpen(true);
  };

  const openEditDriver = (driver: RestaurantMember) => {
    setEditingDriver(driver);
    setDrvName(driver.displayName);
    setDrvEmail(driver.email);
    setDrvPhone(driver.phone || '');
    setDrvVehicle(driver.vehicleType || 'Bike');
    setDrvRegNo(driver.vehicleRegNo || '');
    setDrvZones(driver.deliveryZones || '');
    setDrvStatus(driver.status);
    setDrvAvailability(driver.availabilityStatus || 'available');
    setDriverModalOpen(true);
  };

  const handleSaveDriver = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRestaurant || !drvName.trim()) return;
    setDrvSaving(true);
    try {
      if (editingDriver) {
        await updateDriverProfile({
          restaurantId: activeRestaurant.id,
          driverUid: editingDriver.uid,
          displayName: drvName,
          phone: drvPhone,
          vehicleType: drvVehicle,
          vehicleRegNo: drvRegNo,
          deliveryZones: drvZones,
          status: drvStatus,
          availabilityStatus: drvAvailability,
        });
        toast(`Updated ${drvName.trim()}.`, 'success');
      } else {
        if (!drvEmail.trim()) {
          toast('Enter an email address for the driver.', 'error');
          setDrvSaving(false);
          return;
        }
        await inviteRestaurantStaff({
          restaurantId: activeRestaurant.id,
          email: drvEmail,
          displayName: drvName,
          role: 'delivery',
          phone: drvPhone,
          vehicleType: drvVehicle,
          vehicleRegNo: drvRegNo,
          deliveryZones: drvZones,
        });
        toast(`Driver ${drvName.trim()} added. To let them log in, also send an invite from Staff & Roles.`, 'success');
      }
      setDriverModalOpen(false);
    } catch (err) {
      console.error(err);
      toast('Could not save driver details.', 'error');
    } finally {
      setDrvSaving(false);
    }
  };

  const handleSelfAvailabilityToggle = async () => {
    if (!activeRestaurant || !firebaseUser || !myMember) return;
    const next: 'available' | 'offline' =
      myMember.availabilityStatus === 'offline' ? 'available' : 'offline';
    setTogglingSelfAvail(true);
    try {
      await setMyDriverAvailability(activeRestaurant.id, firebaseUser.uid, next);
      toast(
        next === 'available'
          ? 'You are now Available for new deliveries.'
          : 'You are now Offline. New orders will not be assigned to you.',
        'info'
      );
    } catch (err) {
      console.error(err);
      toast('Could not update availability.', 'error');
    } finally {
      setTogglingSelfAvail(false);
    }
  };

  const handleStatusChange = async (order: Order, nextStatus: DeliveryStatus, note?: string, extraMin?: number) => {
    if (!activeRestaurant || !firebaseUser) return;
    setBusyId(`${order.id}_${nextStatus}`);
    try {
      await updateDeliveryStatus({
        restaurantId: activeRestaurant.id,
        order,
        nextDeliveryStatus: nextStatus,
        note,
        delayExtraMinutes: extraMin,
        actorUid: firebaseUser.uid,
        actorName: profile?.displayName || firebaseUser.displayName || 'Driver',
      });
      toast(`Order ${order.orderNumber} marked ${getDeliveryStatusLabel(nextStatus)}.`, 'success');
      setDelayModalOrder(null);
      setDelayNote('');
    } catch (err) {
      console.error(err);
      toast('Could not update delivery status.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleEnableBrowserAlerts = async () => {
    const res = await requestNotificationPermission();
    if (res === 'granted') {
      toast('Browser delivery alerts enabled.', 'success');
    } else if (res === 'denied') {
      toast('Browser alerts are blocked in browser settings. In-app notifications will still appear.', 'info');
    } else {
      toast('Browser notifications are not supported on this device.', 'info');
    }
  };

  return (
    <div className="space-y-5 animate-page-in">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-xl font-extrabold tracking-tight text-[#1B1B2F] sm:text-2xl">
            {isRiderOnly ? 'My Assigned Deliveries' : 'Delivery Dispatch'}
          </h1>
          <p className="mt-0.5 text-xs text-[#5F627A]">
            {isRiderOnly
              ? 'Only orders assigned directly to you are shown here. Updates sync live to customer tracking.'
              : `${deliveryOrders.length} delivery order${deliveryOrders.length === 1 ? '' : 's'} · ${allDrivers.filter((d) => d.status === 'active').length} active driver${allDrivers.filter((d) => d.status === 'active').length === 1 ? '' : 's'}`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isRiderOnly && myMember && myStats && (
            <button
              type="button"
              disabled={togglingSelfAvail}
              onClick={handleSelfAvailabilityToggle}
              className={`btn-press inline-flex min-h-[40px] items-center gap-2 rounded-2xl border px-3.5 text-xs font-bold ${
                myMember.availabilityStatus === 'offline'
                  ? 'border-[#EAE9F4] bg-white text-[#5F627A]'
                  : 'border-[#B0E69E] bg-[#ECF8EC] text-[#166534]'
              }`}
            >
              <span className={`h-2.5 w-2.5 rounded-full ${myMember.availabilityStatus === 'offline' ? 'bg-[#8A8DA4]' : myStats.status === 'busy' ? 'bg-[#E87A2A]' : 'bg-[#1F7A3E]'}`} />
              <span>
                {myMember.availabilityStatus === 'offline'
                  ? 'Status: Offline (Tap to Go Online)'
                  : myStats.status === 'busy'
                  ? `Busy (${myStats.activeCount} active) · Tap to Go Offline`
                  : 'Status: Available'}
              </span>
            </button>
          )}

          {notificationPermission !== 'granted' && notificationPermission !== 'unsupported' && (
            <button
              type="button"
              onClick={handleEnableBrowserAlerts}
              className="btn-press inline-flex min-h-[40px] items-center gap-1.5 rounded-2xl border border-[#DCD8FC] bg-white px-3.5 text-xs font-bold text-[#4E46C6] hover:bg-[#EAE7FD]"
            >
              <Bell className="h-3.5 w-3.5" />
              {notificationPermission === 'denied' ? 'Alerts Blocked in Browser' : 'Enable Alerts'}
            </button>
          )}

          {canDispatch && (
            <button
              type="button"
              onClick={openAddDriver}
              className="btn-press inline-flex min-h-[40px] items-center gap-1.5 rounded-2xl bg-[#7E75E6] px-4 text-xs font-bold text-white hover:bg-[#655BD6]"
            >
              <Plus className="h-4 w-4" /> Add Driver
            </button>
          )}
        </div>
      </div>

      {/* Unread Driver Notifications Banner */}
      {isRiderOnly && unreadDriverNotifs.length > 0 && activeRestaurant && (
        <div className="rounded-3xl border border-[#CFC9FC] bg-[#EAE7FD] p-4 space-y-2">
          <p className="flex items-center gap-1.5 text-xs font-bold text-[#4E46C6]">
            <Bell className="h-4 w-4" /> {unreadDriverNotifs.length} New Assignment Alert{unreadDriverNotifs.length > 1 ? 's' : ''}
          </p>
          <div className="space-y-1.5">
            {unreadDriverNotifs.slice(0, 3).map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={() => {
                  markNotificationRead(activeRestaurant.id, n.id);
                  setFocusedOrderId(n.orderId);
                }}
                className="flex w-full items-center justify-between gap-2 rounded-2xl bg-white px-3.5 py-2.5 text-left text-xs shadow-xs hover:bg-[#FAF9FE]"
              >
                <div className="min-w-0">
                  <p className="font-bold text-[#1B1B2F]">{n.title} · #{n.orderNumber}</p>
                  <p className="truncate text-[11px] text-[#5F627A]">{n.message}</p>
                </div>
                <span className="shrink-0 text-[10px] font-bold text-[#4E46C6]">View →</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Summary Pills */}
      <div className={`grid gap-3 ${isRiderOnly ? 'grid-cols-3' : 'grid-cols-2 sm:grid-cols-4'}`}>
        {[
          { key: 'unassigned' as const, label: 'Awaiting Driver', count: groups.unassigned.length, hide: isRiderOnly },
          { key: 'active' as const, label: 'Active', count: groups.active.length, hide: false },
          { key: 'completed' as const, label: 'Delivered', count: groups.completed.length, hide: false },
          { key: 'cancelled' as const, label: 'Failed / Cancelled', count: groups.cancelled.length, hide: false },
        ]
          .filter((t) => !t.hide)
          .map((item) => {
            const active = tab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setTab(item.key)}
                className={`btn-press rounded-2xl border p-3.5 text-left transition-all ${
                  active
                    ? 'border-[#7E75E6] bg-white shadow-soft'
                    : 'border-[#EAE9F4] bg-white/70 hover:bg-white'
                }`}
              >
                <p className="text-[11px] font-bold text-[#5F627A]">{item.label}</p>
                <p className="mt-1 font-mono text-2xl font-extrabold text-[#1B1B2F] tabular-nums">
                  {item.count}
                </p>
              </button>
            );
          })}
      </div>

      {/* Delivery Team Management Strip (Admin/Manager) */}
      {canDispatch && (
        <div className="rounded-3xl border border-[#EAE9F4] bg-white p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#5F627A]">
              <Bike className="h-3.5 w-3.5 text-[#7E75E6]" /> Delivery Drivers ({allDrivers.length})
            </p>
          </div>
          {allDrivers.length === 0 ? (
            <p className="text-xs text-[#5F627A]">
              No drivers yet. Click <span className="font-bold text-[#4E46C6]">Add Driver</span> or invite one via <span className="font-bold text-[#4E46C6]">Staff &amp; Roles</span> using the <span className="font-bold">Delivery Rider</span> role so they can sign in and receive real-time order alerts.
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {allDrivers.map((r) => {
                const stats = computeDriverAvailability(r, orders);
                const isInactive = r.status !== 'active';
                return (
                  <div key={r.uid} className="flex items-start justify-between gap-2 rounded-2xl border border-[#EAE9F4] bg-[#FAF9FE] p-3 text-xs">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="truncate font-bold text-[#1B1B2F]">{r.displayName}</p>
                        <span className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${getDriverAvailabilityBadgeClass(stats.status, isInactive)}`}>
                          {getDriverAvailabilityLabel(stats.status, isInactive)}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#5F627A]">
                        {r.phone || 'No phone'} {r.vehicleType ? `· ${r.vehicleType}` : ''}
                      </p>
                      <p className="text-[10px] font-semibold text-[#4E46C6]">
                        {stats.activeCount} active · {stats.completedCount} completed
                        {r.deliveryZones ? ` · ${r.deliveryZones}` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => openEditDriver(r)}
                      aria-label={`Edit ${r.displayName}`}
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white text-[#5F627A] border border-[#EAE9F4] hover:text-[#4E46C6]"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Orders List */}
      {visibleOrders.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-3xl border border-[#EAE9F4] bg-white px-6 py-14 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EAE7FD] text-[#655BD6]">
            <Truck className="h-6 w-6" />
          </div>
          <p className="mt-3 font-display text-sm font-bold text-[#1B1B2F]">No {tab} deliveries</p>
          <p className="mt-1 max-w-xs text-xs text-[#5F627A]">
            {isRiderOnly
              ? 'Orders assigned to you will appear here automatically in real time.'
              : 'Delivery orders appear here automatically as customers check out.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {visibleOrders.map((order) => {
            const isBusy = Boolean(busyId?.startsWith(`${order.id}_`));
            const delStatus = order.deliveryStatus || 'awaiting_assignment';
            const amountDue = getOrderAmountDueLabel(order, currency);
            const isHighlighted = highlightedOrderId === order.id;
            return (
              <div
                key={order.id}
                className={`flex flex-col justify-between rounded-3xl border bg-white p-5 shadow-soft space-y-4 transition-all ${
                  isHighlighted ? 'border-[#7E75E6] ring-2 ring-[#7E75E6]/40' : 'border-[#EAE9F4]'
                }`}
              >
                <div className="space-y-3">
                  {/* Top row */}
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-base font-extrabold text-[#1B1B2F]">
                          #{order.orderNumber}
                        </span>
                        <span className={`rounded-lg px-2 py-0.5 text-[10px] font-bold ${getDeliveryStatusBadgeClass(delStatus)}`}>
                          {getDeliveryStatusLabel(delStatus)}
                        </span>
                      </div>
                      <p className="mt-1 inline-flex items-center gap-1 text-[11px] text-[#5F627A]">
                        <Clock className="h-3 w-3" />
                        {formatShortDate(order.orderedAt)} · {formatTime(order.orderedAt)}
                        {order.etaMinMinutes && order.etaMaxMinutes ? ` · ETA ${order.etaMinMinutes}–${order.etaMaxMinutes}m` : ''}
                      </p>
                      {order.deliveryStaffName && !isRiderOnly && (
                        <p className="mt-0.5 text-[11px] font-semibold text-[#4E46C6]">
                          Driver: {order.deliveryStaffName}
                        </p>
                      )}
                    </div>
                    <div className="text-right">
                      <p className="font-mono text-sm font-extrabold text-[#1B1B2F]">
                        {formatCurrency(order.total, currency)}
                      </p>
                      <span className={`mt-0.5 inline-block rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${getPaymentStatusBadgeClass(order.paymentStatus)}`}>
                        {getPaymentMethodLabel(order.paymentMethod)} · {getPaymentStatusLabel(order.paymentStatus)}
                      </span>
                    </div>
                  </div>

                  {/* Driver Collection Instruction Banner */}
                  <div
                    className={`rounded-xl px-3 py-2 text-[11px] font-bold ${
                      amountDue.tone === 'paid'
                        ? 'bg-[#E9F7EC] text-[#166534]'
                        : amountDue.tone === 'pending'
                        ? 'bg-[#E0F2FE] text-[#0369A1]'
                        : 'bg-[#FEF7E0] text-[#9C6500]'
                    }`}
                  >
                    {amountDue.label}
                  </div>

                  {/* Customer & Address */}
                  <div className="rounded-2xl bg-[#F5F4FC] p-3.5 text-xs space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-bold text-[#1B1B2F]">{order.customerName || 'Customer'}</p>
                      {order.customerPhone && (
                        <div className="inline-flex items-center gap-1.5">
                          <a href={`tel:${order.customerPhone}`} className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1.5 text-[11px] font-bold text-[#4E46C6]">
                            <Phone className="h-3 w-3" /> Call
                          </a>
                          <a
                            href={buildWhatsAppLink(
                              order.customerPhone,
                              `Hi ${order.customerName || ''}, I'm updating you about delivery order #${order.orderNumber} from ${activeRestaurant?.name || 'the restaurant'}.`
                            )}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg bg-[#E9F7EC] px-2.5 py-1.5 text-[11px] font-bold text-[#1F7A3E]"
                          >
                            <MessageCircle className="h-3 w-3" /> WA
                          </a>
                        </div>
                      )}
                    </div>
                    {(order.customerAddress || order.deliveryArea) && (
                      <p className="flex items-start gap-1.5 text-[#3F435E]">
                        <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#7E75E6]" />
                        <span>
                          {order.customerAddress}
                          {order.deliveryArea ? ` (${order.deliveryArea})` : ''}
                        </span>
                      </p>
                    )}
                    {order.deliveryInstructions && (
                      <p className="rounded-lg bg-[#FEF7E0] px-2.5 py-1 text-[11px] font-medium text-[#9C6500]">
                        Note: {order.deliveryInstructions}
                      </p>
                    )}
                  </div>

                  {/* Items summary */}
                  <div className="text-xs text-[#5F627A] space-y-1">
                    {order.items.map((item, idx) => (
                      <p key={idx}>
                        <span className="font-mono font-bold text-[#1B1B2F]">{item.qty}×</span>{' '}
                        {item.productName}
                        {item.variantName ? ` (${item.variantName})` : ''}
                        {item.addons?.length ? ` [${item.addons.map((a) => `+${a.name}`).join(', ')}]` : ''}
                      </p>
                    ))}
                  </div>
                </div>

                {/* Controls */}
                <div className="space-y-2 border-t border-[#F2F1FA] pt-3">
                  {canDispatch && order.status !== 'completed' && order.status !== 'cancelled' && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => setAssignModalOrder(order)}
                      className="btn-press inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl border border-[#CFC9FC] bg-[#EAE7FD] px-3 text-xs font-bold text-[#4E46C6] hover:bg-[#DCD8FC]"
                    >
                      <Bike className="h-3.5 w-3.5" />
                      {order.deliveryStaffUid ? `Reassign Driver (${order.deliveryStaffName})` : 'Assign Available Driver'}
                    </button>
                  )}

                  {order.status !== 'completed' && order.status !== 'cancelled' && delStatus !== 'failed_delivery' && (
                    <div className="flex flex-wrap gap-2">
                      {(delStatus === 'assigned' || delStatus === 'awaiting_assignment') && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleStatusChange(order, 'picked_up')}
                          className="btn-press inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#EAE7FD] px-3 text-xs font-bold text-[#4E46C6] hover:bg-[#DCD8FC] disabled:opacity-50"
                        >
                          {busyId === `${order.id}_picked_up` ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <PackageCheck className="h-3.5 w-3.5" />}
                          Picked Up
                        </button>
                      )}
                      {(delStatus === 'assigned' || delStatus === 'picked_up') && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleStatusChange(order, 'out_for_delivery')}
                          className="btn-press inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#7E75E6] px-3 text-xs font-bold text-white hover:bg-[#655BD6] disabled:opacity-50"
                        >
                          {busyId === `${order.id}_out_for_delivery` ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Truck className="h-3.5 w-3.5" />}
                          Out for Delivery
                        </button>
                      )}
                      {(delStatus === 'picked_up' || delStatus === 'out_for_delivery') && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleStatusChange(order, 'delivered')}
                          className="btn-press inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#1F7A3E] px-3 text-xs font-bold text-white hover:bg-[#166534] disabled:opacity-50"
                        >
                          {busyId === `${order.id}_delivered` ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                          Mark Delivered
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => {
                          setDelayModalOrder(order);
                          setDelayMinutes(15);
                          setDelayNote('');
                        }}
                        className="btn-press inline-flex min-h-[40px] items-center justify-center gap-1 rounded-xl border border-[#FEF0C7] bg-[#FEF7E0] px-3 text-xs font-bold text-[#9C6500]"
                      >
                        <AlertTriangle className="h-3.5 w-3.5" /> Delay ETA
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleStatusChange(order, 'failed_delivery', 'Customer unreachable / delivery failed')}
                        className="btn-press inline-flex min-h-[40px] items-center justify-center gap-1 rounded-xl border border-[#F5C6C6] bg-white px-3 text-xs font-bold text-[#B42318] hover:bg-[#FDECEC]"
                      >
                        <XCircle className="h-3.5 w-3.5" /> Failed
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Driver Modal */}
      <Modal
        open={driverModalOpen}
        onClose={() => setDriverModalOpen(false)}
        title={editingDriver ? `Edit Driver · ${editingDriver.displayName}` : 'Add Delivery Driver'}
        subtitle={
          editingDriver
            ? 'Update contact details, vehicle, active status, and availability.'
            : 'For driver sign-in access, send an official invitation from Staff & Roles.'
        }
      >
        <form onSubmit={handleSaveDriver} className="space-y-3.5">
          <label className="block">
            <span className="text-xs font-bold text-[#1B1B2F]">Full Name *</span>
            <input required value={drvName} onChange={(e) => setDrvName(e.target.value)} placeholder="e.g. Bilal Ahmed" className="mt-1 min-h-[40px] w-full rounded-xl border border-[#EAE9F4] px-3 text-sm" />
          </label>
          {!editingDriver && (
            <label className="block">
              <span className="text-xs font-bold text-[#1B1B2F]">Email *</span>
              <input type="email" required value={drvEmail} onChange={(e) => setDrvEmail(e.target.value)} placeholder="driver@restaurant.com" className="mt-1 min-h-[40px] w-full rounded-xl border border-[#EAE9F4] px-3 text-sm" />
            </label>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs font-bold text-[#1B1B2F]">Phone Number *</span>
              <input required value={drvPhone} onChange={(e) => setDrvPhone(e.target.value)} placeholder="0300-1234567" className="mt-1 min-h-[40px] w-full rounded-xl border border-[#EAE9F4] px-3 font-mono text-sm" />
            </label>
            <label className="block">
              <span className="text-xs font-bold text-[#1B1B2F]">Vehicle Type</span>
              <input value={drvVehicle} onChange={(e) => setDrvVehicle(e.target.value)} placeholder="Bike / Scooter / Car" className="mt-1 min-h-[40px] w-full rounded-xl border border-[#EAE9F4] px-3 text-sm" />
            </label>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs font-bold text-[#1B1B2F]">Vehicle Reg #</span>
              <input value={drvRegNo} onChange={(e) => setDrvRegNo(e.target.value)} placeholder="LEA-1234" className="mt-1 min-h-[40px] w-full rounded-xl border border-[#EAE9F4] px-3 text-sm" />
            </label>
            <label className="block">
              <span className="text-xs font-bold text-[#1B1B2F]">Delivery Zones</span>
              <input value={drvZones} onChange={(e) => setDrvZones(e.target.value)} placeholder="Gulberg, Model Town" className="mt-1 min-h-[40px] w-full rounded-xl border border-[#EAE9F4] px-3 text-sm" />
            </label>
          </div>
          {editingDriver && (
            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="text-xs font-bold text-[#1B1B2F]">Account Status</span>
                <select value={drvStatus} onChange={(e) => setDrvStatus(e.target.value as 'active' | 'inactive')} className="mt-1 min-h-[40px] w-full rounded-xl border border-[#EAE9F4] bg-white px-3 text-xs font-semibold">
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
              </label>
              <label className="block">
                <span className="text-xs font-bold text-[#1B1B2F]">Availability</span>
                <select value={drvAvailability} onChange={(e) => setDrvAvailability(e.target.value as DriverAvailability)} className="mt-1 min-h-[40px] w-full rounded-xl border border-[#EAE9F4] bg-white px-3 text-xs font-semibold">
                  <option value="available">Available</option>
                  <option value="busy">Busy</option>
                  <option value="offline">Offline</option>
                </select>
              </label>
            </div>
          )}
          <button type="submit" disabled={drvSaving} className="min-h-[44px] w-full rounded-2xl bg-[#7E75E6] text-xs font-bold text-white hover:bg-[#655BD6] disabled:opacity-60">
            {drvSaving ? 'Saving...' : editingDriver ? 'Save Driver Changes' : 'Add Driver'}
          </button>
        </form>
      </Modal>

      {/* Delay ETA Modal */}
      <Modal
        open={Boolean(delayModalOrder)}
        onClose={() => setDelayModalOrder(null)}
        title={`Update ETA for #${delayModalOrder?.orderNumber || ''}`}
        subtitle="Customer live tracking will display the updated ETA & reason immediately"
      >
        {delayModalOrder && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleStatusChange(
                delayModalOrder,
                delayModalOrder.deliveryStatus || 'out_for_delivery',
                delayNote.trim() || `Delayed by ~${delayMinutes} min due to traffic/kitchen load`,
                delayMinutes
              );
            }}
            className="space-y-4"
          >
            <label className="block">
              <span className="text-xs font-bold text-[#1B1B2F]">Extra Delay (minutes)</span>
              <input
                type="number"
                min={5}
                max={120}
                value={delayMinutes}
                onChange={(e) => setDelayMinutes(Number(e.target.value))}
                className="mt-1 min-h-[42px] w-full rounded-xl border border-[#EAE9F4] px-3 font-mono text-sm"
              />
            </label>
            <label className="block">
              <span className="text-xs font-bold text-[#1B1B2F]">Reason (visible to customer)</span>
              <input
                type="text"
                value={delayNote}
                onChange={(e) => setDelayNote(e.target.value)}
                placeholder="e.g. Heavy traffic on Main Blvd"
                className="mt-1 min-h-[42px] w-full rounded-xl border border-[#EAE9F4] px-3 text-sm"
              />
            </label>
            <button type="submit" className="min-h-[44px] w-full rounded-2xl bg-[#7E75E6] text-xs font-bold text-white">
              Notify Customer &amp; Update ETA
            </button>
          </form>
        )}
      </Modal>

      {activeRestaurant && firebaseUser && (
        <AssignDriverModal
          open={Boolean(assignModalOrder)}
          onClose={() => setAssignModalOrder(null)}
          order={assignModalOrder}
          restaurantId={activeRestaurant.id}
          restaurantName={activeRestaurant.name}
          currency={currency}
          members={members}
          orders={orders}
          actorUid={firebaseUser.uid}
          actorName={profile?.displayName || firebaseUser.displayName || 'Manager'}
          onAssigned={(driverName, isReassign) => {
            toast(
              isReassign
                ? `Reassigned to ${driverName}. Both drivers were notified.`
                : `Assigned to ${driverName}. Driver notified in-app.`,
              'success'
            );
          }}
          onError={(msg) => toast(msg, 'error')}
        />
      )}
    </div>
  );
};
