import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bike,
  CheckCircle2,
  Clock,
  Loader2,
  MapPin,
  MessageCircle,
  PackageCheck,
  Phone,
  Truck,
  XCircle,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { assignDeliveryStaff, updateDeliveryStatus } from '../../lib/restaurantService';
import {
  buildWhatsAppLink,
  formatCurrency,
  formatShortDate,
  formatTime,
  getDeliveryStatusBadgeClass,
  getDeliveryStatusLabel,
  getPaymentMethodLabel,
  getPaymentStatusBadgeClass,
  getPaymentStatusLabel,
} from '../../lib/utils';
import type { DeliveryStatus, Order } from '../../types/restaurant';
import { Modal } from '../ui/Modal';

export const DeliveryView: React.FC = () => {
  const {
    activeRestaurant,
    orders,
    members,
    firebaseUser,
    profile,
    activeRole,
    toast,
  } = useApp();

  const currency = activeRestaurant?.currency || 'PKR';
  const isRiderOnly = activeRole === 'delivery';
  const canDispatch = ['super_admin', 'owner', 'manager'].includes(activeRole);

  const [tab, setTab] = useState<'unassigned' | 'active' | 'completed' | 'cancelled'>(
    isRiderOnly ? 'active' : 'unassigned'
  );
  const [busyId, setBusyId] = useState<string | null>(null);
  const [delayModalOrder, setDelayModalOrder] = useState<Order | null>(null);
  const [delayMinutes, setDelayMinutes] = useState(15);
  const [delayNote, setDelayNote] = useState('');

  const riders = useMemo(
    () => members.filter((m) => m.role === 'delivery' && m.status === 'active'),
    [members]
  );

  const deliveryOrders = useMemo(() => {
    const base = orders.filter((o) => o.orderType === 'delivery');
    const scoped = isRiderOnly && firebaseUser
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

  const visibleOrders = groups[tab];

  const handleAssign = async (order: Order, riderUid: string) => {
    if (!activeRestaurant || !firebaseUser) return;
    const rider = riders.find((r) => r.uid === riderUid);
    if (!rider) return;
    setBusyId(`${order.id}_assign`);
    try {
      await assignDeliveryStaff({
        restaurantId: activeRestaurant.id,
        order,
        staffMember: rider,
        actorUid: firebaseUser.uid,
        actorName: profile?.displayName || firebaseUser.displayName || 'Manager',
      });
      toast(`Assigned ${order.orderNumber} to ${rider.displayName}.`, 'success');
    } catch (err) {
      console.error(err);
      toast('Could not assign delivery rider.', 'error');
    } finally {
      setBusyId(null);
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
        actorName: profile?.displayName || firebaseUser.displayName || 'Rider',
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
              : `${deliveryOrders.length} delivery order${deliveryOrders.length === 1 ? '' : 's'} · ${riders.length} active rider${riders.length === 1 ? '' : 's'}`}
          </p>
        </div>
      </div>

      {/* Summary Pills */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { key: 'unassigned' as const, label: 'Unassigned', count: groups.unassigned.length, tone: 'bg-[#FEF7E0] text-[#9C6500]', hide: isRiderOnly },
          { key: 'active' as const, label: 'Active', count: groups.active.length, tone: 'bg-[#EAE7FD] text-[#4E46C6]', hide: false },
          { key: 'completed' as const, label: 'Delivered', count: groups.completed.length, tone: 'bg-[#E9F7EC] text-[#1F7A3E]', hide: false },
          { key: 'cancelled' as const, label: 'Failed / Cancelled', count: groups.cancelled.length, tone: 'bg-[#FDECEC] text-[#B42318]', hide: false },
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

      {/* Active Riders Strip (Admin/Manager) */}
      {canDispatch && (
        <div className="rounded-3xl border border-[#EAE9F4] bg-white p-4">
          <p className="mb-2.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#5F627A]">
            <Bike className="h-3.5 w-3.5 text-[#7E75E6]" /> Active Delivery Team
          </p>
          {riders.length === 0 ? (
            <p className="text-xs text-[#5F627A]">
              No active delivery riders yet. Invite one from <span className="font-bold text-[#4E46C6]">Staff &amp; Roles</span> using the <span className="font-bold">Delivery Rider</span> role.
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {riders.map((r) => {
                const activeLoad = groups.active.filter((o) => o.deliveryStaffUid === r.uid).length;
                return (
                  <div key={r.uid} className="rounded-2xl border border-[#EAE9F4] bg-[#FAF9FE] px-3 py-2 text-xs">
                    <p className="font-bold text-[#1B1B2F]">{r.displayName}</p>
                    <p className="text-[10px] text-[#5F627A]">
                      {r.vehicleType || 'Rider'} · {activeLoad} active
                      {r.deliveryZones ? ` · ${r.deliveryZones}` : ''}
                    </p>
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
            Delivery orders appear here automatically as customers check out.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {visibleOrders.map((order) => {
            const isBusy = Boolean(busyId?.startsWith(`${order.id}_`));
            const delStatus = order.deliveryStatus || 'awaiting_assignment';
            return (
              <div key={order.id} className="flex flex-col justify-between rounded-3xl border border-[#EAE9F4] bg-white p-5 shadow-soft space-y-4">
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

                  {/* Customer & Address */}
                  <div className="rounded-2xl bg-[#F5F4FC] p-3.5 text-xs space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-bold text-[#1B1B2F]">{order.customerName || 'Customer'}</p>
                      {order.customerPhone && (
                        <div className="inline-flex items-center gap-1.5">
                          <a href={`tel:${order.customerPhone}`} className="inline-flex items-center gap-1 rounded-lg bg-white px-2 py-1 text-[11px] font-bold text-[#4E46C6]">
                            <Phone className="h-3 w-3" /> Call
                          </a>
                          <a
                            href={buildWhatsAppLink(
                              order.customerPhone,
                              `Hi ${order.customerName || ''}, I'm updating you about delivery order #${order.orderNumber} from ${activeRestaurant?.name || 'the restaurant'}.`
                            )}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg bg-[#E9F7EC] px-2 py-1 text-[11px] font-bold text-[#1F7A3E]"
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
                  {canDispatch && riders.length > 0 && order.status !== 'completed' && order.status !== 'cancelled' && (
                    <div className="flex items-center gap-2">
                      <select
                        disabled={isBusy}
                        value={order.deliveryStaffUid || ''}
                        onChange={(e) => {
                          if (e.target.value) handleAssign(order, e.target.value);
                        }}
                        className="min-h-[38px] flex-1 rounded-xl border border-[#EAE9F4] bg-[#FAF9FE] px-3 text-xs font-semibold text-[#1B1B2F]"
                      >
                        <option value="">Assign / Reassign rider...</option>
                        {riders.map((r) => (
                          <option key={r.uid} value={r.uid}>
                            {r.displayName} {r.vehicleType ? `(${r.vehicleType})` : ''}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {order.status !== 'completed' && order.status !== 'cancelled' && delStatus !== 'failed_delivery' && (
                    <div className="flex flex-wrap gap-2">
                      {(delStatus === 'assigned' || delStatus === 'awaiting_assignment') && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleStatusChange(order, 'picked_up')}
                          className="btn-press inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#EAE7FD] px-3 text-xs font-bold text-[#4E46C6] hover:bg-[#DCD8FC] disabled:opacity-50"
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
                          className="btn-press inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#7E75E6] px-3 text-xs font-bold text-white hover:bg-[#655BD6] disabled:opacity-50"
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
                          className="btn-press inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#1F7A3E] px-3 text-xs font-bold text-white hover:bg-[#166534] disabled:opacity-50"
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
                        className="btn-press inline-flex min-h-[38px] items-center justify-center gap-1 rounded-xl border border-[#FEF0C7] bg-[#FEF7E0] px-3 text-xs font-bold text-[#9C6500]"
                      >
                        <AlertTriangle className="h-3.5 w-3.5" /> Delay ETA
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleStatusChange(order, 'failed_delivery', 'Customer unreachable / delivery failed')}
                        className="btn-press inline-flex min-h-[38px] items-center justify-center gap-1 rounded-xl border border-[#F5C6C6] bg-white px-3 text-xs font-bold text-[#B42318] hover:bg-[#FDECEC]"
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
    </div>
  );
};
