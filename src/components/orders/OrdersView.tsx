import React, { useEffect, useMemo, useState } from 'react';
import {
  Bike,
  CheckCircle2,
  ChefHat,
  Clock,
  Copy,
  CreditCard,
  Flame,
  Image as ImageIcon,
  Loader2,
  MessageCircle,
  Search,
  ShieldCheck,
  ShoppingBag,
  Truck,
  XCircle,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { buildOrderTrackingUrl } from '../../lib/appUrl';
import {
  getOrderReceipt,
  rejectOrderPayment,
  updateOrderStatus,
  verifyOrderPayment,
} from '../../lib/restaurantService';
import {
  buildWhatsAppLink,
  formatCurrency,
  formatOrderWhatsAppMessage,
  formatShortDate,
  formatTime,
  getDeliveryStatusBadgeClass,
  getDeliveryStatusLabel,
  getOrderDisplayLabel,
  getPaymentMethodLabel,
  getPaymentStatusBadgeClass,
  getPaymentStatusLabel,
  getStatusBadgeClass,
  getStatusLabel,
  isManualOnlinePaymentMethod,
} from '../../lib/utils';
import {
  ALLOWED_ORDER_TRANSITIONS,
  type Order,
  type OrderReceiptDoc,
  type OrderStatus,
  type PaymentMethod,
} from '../../types/restaurant';
import { AssignDriverModal } from '../delivery/AssignDriverModal';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { Modal } from '../ui/Modal';
import { OrdersSkeleton } from '../ui/Skeleton';

function getActionMeta(status: OrderStatus): {
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  className: string;
} {
  switch (status) {
    case 'confirmed':
      return {
        label: 'Confirm Order',
        icon: CheckCircle2,
        className: 'bg-[#7E75E6] text-white hover:bg-[#655BD6]',
      };
    case 'preparing':
      return {
        label: 'Start Preparing',
        icon: Flame,
        className: 'bg-[#7E75E6] text-white hover:bg-[#655BD6]',
      };
    case 'ready':
      return {
        label: 'Mark Ready',
        icon: ChefHat,
        className: 'bg-[#7E75E6] text-white hover:bg-[#655BD6]',
      };
    case 'out_for_delivery':
      return {
        label: 'Out for Delivery',
        icon: Truck,
        className: 'bg-[#7E75E6] text-white hover:bg-[#655BD6]',
      };
    case 'completed':
      return {
        label: 'Complete Order',
        icon: CheckCircle2,
        className: 'bg-[#1F7A3E] text-white hover:bg-[#166534]',
      };
    case 'cancelled':
      return {
        label: 'Cancel Order',
        icon: XCircle,
        className:
          'border border-[#F5C6C6] bg-white text-[#B42318] hover:bg-[#FDECEC]',
      };
    default:
      return {
        label: getStatusLabel(status),
        icon: Clock,
        className: 'bg-[#F5F4FC] text-[#1B1B2F] hover:bg-[#EAE7FD]',
      };
  }
}

export const OrdersView: React.FC = () => {
  const {
    activeRestaurant,
    orders,
    products,
    ingredients,
    members,
    firebaseUser,
    profile,
    activeRole,
    dataLoading,
    focusedOrderId,
    setFocusedOrderId,
    toast,
  } = useApp();

  const [statusFilter, setStatusFilter] = useState<'all' | OrderStatus>('all');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<Order | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<Order | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [assignModalOrder, setAssignModalOrder] = useState<Order | null>(null);
  const [receiptDoc, setReceiptDoc] = useState<OrderReceiptDoc | null>(null);
  const [receiptLoading, setReceiptLoading] = useState(false);
  const [paymentRejectOpen, setPaymentRejectOpen] = useState(false);
  const [paymentRejectReason, setPaymentRejectReason] = useState('');

  const currency = activeRestaurant?.currency || 'PKR';
  const canManagePayment = ['super_admin', 'owner', 'manager', 'cashier'].includes(activeRole);
  const canAssignDelivery = ['super_admin', 'owner', 'manager'].includes(activeRole);

  // Focus specific order when navigated from header notification bell
  useEffect(() => {
    if (!focusedOrderId) return;
    const match = orders.find((o) => o.id === focusedOrderId);
    if (match) {
      setSelected(match);
      setFocusedOrderId(null);
    }
  }, [focusedOrderId, orders, setFocusedOrderId]);

  // Load protected payment receipt on demand when owner/manager/cashier opens an order with a receipt
  useEffect(() => {
    let active = true;
    setReceiptDoc(null);
    setPaymentRejectOpen(false);
    setPaymentRejectReason('');
    if (!activeRestaurant || !selected || !canManagePayment || !selected.paymentReceiptUploaded) {
      setReceiptLoading(false);
      return;
    }
    setReceiptLoading(true);
    getOrderReceipt(activeRestaurant.id, selected.id)
      .then((res) => {
        if (active) setReceiptDoc(res);
      })
      .finally(() => {
        if (active) setReceiptLoading(false);
      });
    return () => {
      active = false;
    };
  }, [activeRestaurant, selected, canManagePayment]);

  const statusCounts = useMemo(() => {
    const counts: Record<string, number> = { all: orders.length };
    for (const o of orders) {
      counts[o.status] = (counts[o.status] || 0) + 1;
    }
    return counts;
  }, [orders]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...orders]
      .filter((o) => (statusFilter === 'all' ? true : o.status === statusFilter))
      .filter(
        (o) =>
          !q ||
          o.orderNumber.toLowerCase().includes(q) ||
          (o.customerName || '').toLowerCase().includes(q) ||
          (o.tableCode || '').toLowerCase().includes(q)
      )
      .sort((a, b) => b.orderedAt.localeCompare(a.orderedAt));
  }, [orders, statusFilter, search]);

  const liveSelected = selected ? orders.find((o) => o.id === selected.id) || selected : null;

  const transition = async (
    order: Order,
    nextStatus: OrderStatus,
    markPaid = false,
    paymentMethod?: PaymentMethod,
    reason?: string
  ) => {
    if (!activeRestaurant || !firebaseUser) return;
    if (nextStatus !== order.status && !ALLOWED_ORDER_TRANSITIONS[order.status].includes(nextStatus)) {
      toast(`Cannot change status from ${getStatusLabel(order.status)} to ${getStatusLabel(nextStatus)}.`, 'error');
      return;
    }
    const key = `${order.id}_${markPaid ? 'paid' : nextStatus}`;
    setBusyKey(key);
    try {
      await updateOrderStatus({
        restaurantId: activeRestaurant.id,
        order,
        nextStatus,
        paymentStatus: markPaid ? 'paid' : undefined,
        paymentMethod,
        rejectedReason: reason,
        actorUid: firebaseUser.uid,
        actorName: profile?.displayName || firebaseUser.displayName || 'Staff',
        products,
        ingredients,
        earnPer100: activeRestaurant.loyaltyEarnPer100 ?? 5,
      });
      toast(
        markPaid && nextStatus === order.status
          ? `Payment recorded for ${order.orderNumber}.`
          : `Order ${order.orderNumber} updated to ${getStatusLabel(nextStatus)}.`,
        'success'
      );
      if (nextStatus === 'cancelled') {
        setCancelTarget(null);
        setRejectReason('');
      }
    } catch (err) {
      console.error(err);
      toast('Could not update order status. Please retry.', 'error');
    } finally {
      setBusyKey(null);
    }
  };

  const handleVerifyPayment = async (order: Order) => {
    if (!activeRestaurant || !firebaseUser) return;
    setBusyKey(`${order.id}_verify`);
    try {
      await verifyOrderPayment({
        restaurantId: activeRestaurant.id,
        order,
        actorUid: firebaseUser.uid,
        actorName: profile?.displayName || firebaseUser.displayName || 'Staff',
        products,
        ingredients,
        earnPer100: activeRestaurant.loyaltyEarnPer100 ?? 5,
      });
      toast(`Payment verified and marked Paid for #${order.orderNumber}.`, 'success');
    } catch (err) {
      console.error(err);
      toast('Could not verify payment right now.', 'error');
    } finally {
      setBusyKey(null);
    }
  };

  const handleRejectPayment = async (order: Order) => {
    if (!activeRestaurant || !firebaseUser) return;
    setBusyKey(`${order.id}_payreject`);
    try {
      await rejectOrderPayment({
        restaurantId: activeRestaurant.id,
        order,
        reason: paymentRejectReason,
        actorUid: firebaseUser.uid,
        actorName: profile?.displayName || firebaseUser.displayName || 'Staff',
      });
      toast(`Payment marked Rejected for #${order.orderNumber}.`, 'info');
      setPaymentRejectOpen(false);
      setPaymentRejectReason('');
    } catch (err) {
      console.error(err);
      toast('Could not reject payment right now.', 'error');
    } finally {
      setBusyKey(null);
    }
  };

  const copyTrackingLink = async (order: Order) => {
    if (!activeRestaurant || !order.trackingToken) return;
    const url = buildOrderTrackingUrl(activeRestaurant.slug, order.trackingToken);
    try {
      await navigator.clipboard.writeText(url);
      toast('Live tracking link copied.', 'success');
    } catch {
      toast('Unable to copy link in this browser.', 'error');
    }
  };

  const getPrimaryNext = (order: Order): OrderStatus | null => {
    const allowed = ALLOWED_ORDER_TRANSITIONS[order.status].filter((s) => s !== 'cancelled');
    if (allowed.length === 0) return null;
    if (order.status === 'ready' && order.orderType !== 'delivery') return 'completed';
    return allowed[0];
  };

  if (dataLoading && orders.length === 0) {
    return <OrdersSkeleton />;
  }

  return (
    <div className="space-y-4 sm:space-y-5 animate-page-in">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-xl font-extrabold tracking-tight text-[#1B1B2F] sm:text-2xl">
            Order Management
          </h1>
          <p className="mt-0.5 text-xs text-[#5F627A]">
            {orders.length} total order{orders.length === 1 ? '' : 's'} · Track status, payments &amp; kitchen handoffs
          </p>
        </div>
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5F627A]" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search order #, guest, table..."
            className="min-h-[42px] w-full rounded-2xl border border-[#EAE9F4] bg-white pl-10 pr-4 text-sm text-[#1B1B2F] placeholder:text-[#8A8DA4] focus:border-[#7E75E6] focus:outline-none sm:text-xs"
          />
        </div>
      </div>

      {/* Horizontal Filter Strip */}
      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
        {(
          ['all', 'pending', 'confirmed', 'preparing', 'ready', 'out_for_delivery', 'completed', 'cancelled'] as const
        ).map((st) => {
          const active = statusFilter === st;
          const count = statusCounts[st] || 0;
          return (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`btn-press inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold whitespace-nowrap ${
                active
                  ? 'bg-[#7E75E6] text-white shadow-soft'
                  : 'border border-[#EAE9F4] bg-white text-[#5F627A] hover:border-[#CCC6FC] hover:text-[#1B1B2F]'
              }`}
            >
              <span>{st === 'all' ? 'All' : getStatusLabel(st)}</span>
              {count > 0 && (
                <span
                  className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums ${
                    active ? 'bg-white/20 text-white' : 'bg-[#F5F4FC] text-[#5F627A]'
                  }`}
                >
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Empty State */}
      {filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-3xl border border-[#EAE9F4] bg-white px-6 py-14 text-center shadow-soft">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#EAE7FD] text-[#655BD6]">
            <ShoppingBag className="h-6 w-6" />
          </div>
          <p className="mt-4 font-display text-base font-bold text-[#1B1B2F]">No matching orders</p>
          <p className="mt-1 max-w-xs text-xs text-[#5F627A]">
            {search || statusFilter !== 'all'
              ? 'Try clearing your search or switching to a different status tab.'
              : 'New POS and QR menu orders will appear here in real time.'}
          </p>
          {(search || statusFilter !== 'all') && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setStatusFilter('all');
              }}
              className="btn-press mt-4 min-h-[40px] rounded-xl bg-[#EAE7FD] px-4 text-xs font-bold text-[#4E46C6] hover:bg-[#DCD8FC]"
            >
              Clear filters
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Mobile & Small Tablet Card Layout */}
          <div className="space-y-3 md:hidden">
            {filtered.map((o) => {
              const primaryNext = getPrimaryNext(o);
              const meta = primaryNext ? getActionMeta(primaryNext) : null;
              const Icon = meta?.icon;
              const isRowBusy = busyKey?.startsWith(`${o.id}_`);

              return (
                <div
                  key={o.id}
                  onClick={() => setSelected(o)}
                  className="cursor-pointer rounded-3xl border border-[#EAE9F4] bg-white p-4 shadow-soft transition-colors active:bg-[#FAFAFD]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-base font-extrabold text-[#1B1B2F] tabular-nums">
                          {o.orderNumber}
                        </span>
                        <span
                          key={`${o.id}-${o.status}-${o.deliveryStatus || ''}`}
                          className={`animate-status-pop inline-flex items-center rounded-lg px-2 py-0.5 text-[11px] font-bold ${getStatusBadgeClass(o.status)}`}
                        >
                          {getOrderDisplayLabel(o)}
                        </span>
                      </div>
                      <p className="mt-1 truncate text-xs font-medium text-[#5F627A]">
                        {o.customerName || 'Walk-in'}
                        {o.tableCode ? ` · ${o.tableCode}` : ''}
                        {' · '}
                        {o.source === 'qr_menu' ? 'QR' : 'POS'} {o.orderType.replace('_', ' ')}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="font-mono text-sm font-extrabold text-[#1B1B2F] tabular-nums">
                        {formatCurrency(o.total, currency)}
                      </p>
                      <span className={`mt-0.5 inline-block rounded px-1.5 py-0.5 text-[10px] font-bold ${getPaymentStatusBadgeClass(o.paymentStatus)}`}>
                        {getPaymentStatusLabel(o.paymentStatus)}
                      </span>
                    </div>
                  </div>

                  <div className="mt-3 flex items-center justify-between gap-2 border-t border-[#F2F1FA] pt-3 text-[11px] text-[#5F627A]">
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Clock className="h-3.5 w-3.5" />
                      {formatShortDate(o.orderedAt)} · {formatTime(o.orderedAt)}
                    </span>
                    <span className="font-semibold">
                      {o.items.reduce((s, i) => s + i.qty, 0)} item{o.items.reduce((s, i) => s + i.qty, 0) === 1 ? '' : 's'}
                    </span>
                  </div>

                  {primaryNext && meta && Icon && (
                    <div
                      className="mt-3 flex items-center gap-2"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        disabled={Boolean(isRowBusy)}
                        onClick={() => transition(o, primaryNext)}
                        className={`btn-press inline-flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-xl px-3.5 text-xs font-bold disabled:opacity-60 ${meta.className}`}
                      >
                        {isRowBusy && busyKey === `${o.id}_${primaryNext}` ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Icon className="h-4 w-4" />
                        )}
                        {meta.label}
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelected(o)}
                        className="btn-press inline-flex min-h-[42px] items-center justify-center rounded-xl border border-[#EAE9F4] bg-[#F5F4FC] px-3.5 text-xs font-semibold text-[#1B1B2F]"
                      >
                        Details
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Desktop Table Layout */}
          <div className="hidden overflow-hidden rounded-3xl border border-[#EAE9F4] bg-white shadow-soft md:block">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#F5F4FC] text-xs font-semibold text-[#5F627A]">
                  <tr>
                    <th className="px-5 py-3.5">Order</th>
                    <th className="px-4 py-3.5">Channel</th>
                    <th className="px-4 py-3.5">Guest / Table</th>
                    <th className="px-4 py-3.5">Status</th>
                    <th className="px-4 py-3.5">Payment</th>
                    <th className="px-4 py-3.5">Time</th>
                    <th className="px-4 py-3.5 text-right">Total</th>
                    <th className="px-5 py-3.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F2F1FA]">
                  {filtered.map((o) => {
                    const primaryNext = getPrimaryNext(o);
                    const meta = primaryNext ? getActionMeta(primaryNext) : null;
                    const Icon = meta?.icon;
                    const isRowBusy = busyKey === `${o.id}_${primaryNext}`;

                    return (
                      <tr
                        key={o.id}
                        onClick={() => setSelected(o)}
                        className="cursor-pointer transition-colors hover:bg-[#FAF9FE]"
                      >
                        <td className="px-5 py-3.5 font-mono font-bold text-[#1B1B2F] tabular-nums whitespace-nowrap">
                          {o.orderNumber}
                        </td>
                        <td className="px-4 py-3.5 text-xs text-[#5F627A] whitespace-nowrap">
                          <span className="font-semibold text-[#1B1B2F]">
                            {o.source === 'qr_menu' ? 'QR Menu' : 'POS'}
                          </span>
                          {' · '}
                          <span className="capitalize">{o.orderType.replace('_', ' ')}</span>
                        </td>
                        <td className="px-4 py-3.5 text-xs text-[#1B1B2F]">
                          <span className="font-medium">{o.customerName || 'Walk-in'}</span>
                          {o.tableCode && (
                            <span className="ml-1.5 rounded-md bg-[#EAE7FD] px-1.5 py-0.5 text-[10px] font-bold text-[#4E46C6]">
                              {o.tableCode}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <span
                            key={`${o.id}-${o.status}-${o.deliveryStatus || ''}`}
                            className={`animate-status-pop inline-flex items-center rounded-lg px-2.5 py-1 text-xs font-semibold ${getStatusBadgeClass(o.status)}`}
                          >
                            {getOrderDisplayLabel(o)}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-xs text-[#5F627A] whitespace-nowrap">
                          <span className={`inline-block rounded-md px-1.5 py-0.5 text-[10px] font-bold ${getPaymentStatusBadgeClass(o.paymentStatus)}`}>
                            {getPaymentStatusLabel(o.paymentStatus)}
                          </span>
                          {o.paymentMethod ? ` · ${getPaymentMethodLabel(o.paymentMethod)}` : ''}
                        </td>
                        <td className="px-4 py-3.5 text-xs text-[#5F627A] tabular-nums whitespace-nowrap">
                          {formatShortDate(o.orderedAt)} · {formatTime(o.orderedAt)}
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono font-bold text-[#1B1B2F] tabular-nums whitespace-nowrap">
                          {formatCurrency(o.total, currency)}
                        </td>
                        <td
                          className="px-5 py-3.5 text-right whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {primaryNext && meta && Icon ? (
                            <button
                              type="button"
                              disabled={Boolean(isRowBusy)}
                              onClick={() => transition(o, primaryNext)}
                              className={`btn-press inline-flex h-9 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-bold disabled:opacity-60 ${meta.className}`}
                            >
                              {isRowBusy ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Icon className="h-3.5 w-3.5" />
                              )}
                              <span>{meta.label}</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setSelected(o)}
                              className="inline-flex h-9 items-center rounded-xl bg-[#F5F4FC] px-3 text-xs font-semibold text-[#5F627A] hover:bg-[#EAE7FD] hover:text-[#4E46C6]"
                            >
                              View
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* Order Detail Modal */}
      <Modal
        open={Boolean(liveSelected)}
        onClose={() => setSelected(null)}
        title={`Order ${liveSelected?.orderNumber || ''}`}
        subtitle={`${liveSelected?.orderType.replace('_', ' ')} · ${liveSelected?.source === 'qr_menu' ? 'Digital QR Menu' : 'Point of Sale'}`}
      >
        {liveSelected && activeRestaurant && (
          <div className="space-y-5">
            {/* Guest Info + Status */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#F5F4FC] p-4">
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-[#1B1B2F]">
                  {liveSelected.customerName || 'Walk-in Guest'}
                  {liveSelected.tableCode ? ` · Table ${liveSelected.tableCode}` : ''}
                </p>
                <p className="mt-0.5 text-xs text-[#5F627A]">
                  {liveSelected.customerPhone || 'No phone provided'}
                  {liveSelected.customerAddress ? ` · ${liveSelected.customerAddress}` : ''}
                  {liveSelected.deliveryArea ? ` (${liveSelected.deliveryArea})` : ''}
                </p>
                {liveSelected.deliveryInstructions && (
                  <p className="mt-1 rounded-lg bg-[#FEF7E0] px-2.5 py-1 text-[11px] font-medium text-[#9C6500]">
                    Delivery note: {liveSelected.deliveryInstructions}
                  </p>
                )}
                <p className="mt-1 text-[11px] font-medium text-[#5F627A] tabular-nums">
                  {formatShortDate(liveSelected.orderedAt)} · {formatTime(liveSelected.orderedAt)}
                  {liveSelected.etaMinMinutes && liveSelected.etaMaxMinutes
                    ? ` · ETA ${liveSelected.etaMinMinutes}–${liveSelected.etaMaxMinutes} min`
                    : ''}
                </p>
              </div>
              <span
                key={`modal-${liveSelected.id}-${liveSelected.status}-${liveSelected.deliveryStatus || ''}`}
                className={`animate-status-pop rounded-xl px-3 py-1.5 text-xs font-bold ${getStatusBadgeClass(liveSelected.status)}`}
              >
                {getOrderDisplayLabel(liveSelected)}
              </span>
            </div>

            {liveSelected.orderType === 'delivery' && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#EAE9F4] bg-[#FAF9FE] px-4 py-3 text-xs">
                <div className="space-y-0.5">
                  <div>
                    <span className="text-[#5F627A]">Delivery Status: </span>
                    <span className={`ml-1 rounded-md px-2 py-0.5 text-[10px] font-bold ${getDeliveryStatusBadgeClass(liveSelected.deliveryStatus)}`}>
                      {getDeliveryStatusLabel(liveSelected.deliveryStatus)}
                    </span>
                  </div>
                  <p className="text-[11px] font-semibold text-[#1B1B2F]">
                    {liveSelected.deliveryStaffName
                      ? `Driver: ${liveSelected.deliveryStaffName}${liveSelected.deliveryStaffPhone ? ` · ${liveSelected.deliveryStaffPhone}` : ''}`
                      : 'No driver assigned yet — order stays Awaiting Driver'}
                  </p>
                </div>
                {canAssignDelivery && liveSelected.status !== 'completed' && liveSelected.status !== 'cancelled' && (
                  <button
                    type="button"
                    onClick={() => setAssignModalOrder(liveSelected)}
                    className="btn-press inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-[#7E75E6] px-3 text-xs font-bold text-white hover:bg-[#655BD6]"
                  >
                    <Bike className="h-3.5 w-3.5" />
                    {liveSelected.deliveryStaffUid ? 'Reassign Driver' : 'Assign Driver'}
                  </button>
                )}
              </div>
            )}

            {/* Payment Receipt Verification Panel (manual online payments) */}
            {canManagePayment &&
              (isManualOnlinePaymentMethod(liveSelected.paymentMethod) || liveSelected.paymentReceiptUploaded) && (
                <div className="rounded-2xl border border-[#DCD8FC] bg-[#F5F4FC] p-4 space-y-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="flex items-center gap-1.5 font-bold text-[#4E46C6]">
                      <ShieldCheck className="h-4 w-4" /> Manual Online Payment Review
                    </p>
                    <span className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${getPaymentStatusBadgeClass(liveSelected.paymentStatus)}`}>
                      {getPaymentStatusLabel(liveSelected.paymentStatus)}
                    </span>
                  </div>

                  {liveSelected.paymentReference && (
                    <p className="text-[#5F627A]">
                      Transaction Ref: <span className="font-mono font-bold text-[#1B1B2F]">{liveSelected.paymentReference}</span>
                    </p>
                  )}

                  {liveSelected.paymentVerifiedByName && (
                    <p className="text-[11px] text-[#5F627A]">
                      Reviewed by <strong className="text-[#1B1B2F]">{liveSelected.paymentVerifiedByName}</strong>
                      {liveSelected.paymentVerifiedAt ? ` · ${formatShortDate(liveSelected.paymentVerifiedAt)} ${formatTime(liveSelected.paymentVerifiedAt)}` : ''}
                    </p>
                  )}

                  {liveSelected.paymentRejectReason && (
                    <p className="rounded-xl bg-[#FDECEC] px-3 py-2 text-[11px] font-semibold text-[#B42318]">
                      Rejection reason: {liveSelected.paymentRejectReason}
                    </p>
                  )}

                  {receiptLoading ? (
                    <div className="flex items-center gap-2 text-[#5F627A]">
                      <Loader2 className="h-4 w-4 animate-spin" /> Loading uploaded receipt...
                    </div>
                  ) : receiptDoc ? (
                    <div className="space-y-1.5">
                      <p className="flex items-center gap-1 text-[11px] font-semibold text-[#1B1B2F]">
                        <ImageIcon className="h-3.5 w-3.5" /> Customer Payment Screenshot
                      </p>
                      <img
                        src={receiptDoc.dataUrl}
                        alt={`Receipt for #${liveSelected.orderNumber}`}
                        className="max-h-72 w-full rounded-xl border border-[#EAE9F4] bg-white object-contain"
                      />
                    </div>
                  ) : (
                    <p className="text-[11px] text-[#5F627A]">
                      No receipt screenshot attached by customer.
                    </p>
                  )}

                  {liveSelected.paymentStatus !== 'paid' && liveSelected.status !== 'cancelled' && (
                    <div className="space-y-2 pt-1">
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={Boolean(busyKey)}
                          onClick={() => handleVerifyPayment(liveSelected)}
                          className="btn-press inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#1F7A3E] px-3 text-xs font-bold text-white hover:bg-[#166534] disabled:opacity-50"
                        >
                          {busyKey === `${liveSelected.id}_verify` ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                          Verify Payment (Mark Paid)
                        </button>
                        <button
                          type="button"
                          disabled={Boolean(busyKey)}
                          onClick={() => setPaymentRejectOpen((v) => !v)}
                          className="btn-press inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-[#F5C6C6] bg-white px-3 text-xs font-bold text-[#B42318] hover:bg-[#FDECEC]"
                        >
                          <XCircle className="h-3.5 w-3.5" /> Reject Payment
                        </button>
                      </div>
                      {paymentRejectOpen && (
                        <div className="flex flex-col gap-2 sm:flex-row">
                          <input
                            type="text"
                            value={paymentRejectReason}
                            onChange={(e) => setPaymentRejectReason(e.target.value)}
                            placeholder="Reason (e.g. amount mismatch / unreadable receipt)"
                            className="min-h-[36px] flex-1 rounded-xl border border-[#F5C6C6] bg-white px-3 text-xs"
                          />
                          <button
                            type="button"
                            disabled={Boolean(busyKey)}
                            onClick={() => handleRejectPayment(liveSelected)}
                            className="min-h-[36px] rounded-xl bg-[#B42318] px-3 text-xs font-bold text-white"
                          >
                            Confirm Reject
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

            {/* Line Items */}
            <div className="divide-y divide-[#F2F1FA] rounded-2xl border border-[#EAE9F4] px-4">
              {liveSelected.items.map((item, idx) => (
                <div key={idx} className="flex items-start justify-between gap-3 py-3 text-xs">
                  <div className="min-w-0">
                    <p className="font-bold text-[#1B1B2F]">
                      <span className="mr-1.5 inline-flex h-5 min-w-[20px] items-center justify-center rounded-md bg-[#EAE7FD] px-1 font-mono text-[11px] text-[#4E46C6]">
                        {item.qty}
                      </span>
                      {item.productName}
                    </p>
                    {item.variantName && (
                      <p className="mt-0.5 pl-6 text-[#5F627A]">{item.variantName}</p>
                    )}
                    {item.addons?.length ? (
                      <p className="mt-0.5 pl-6 text-[#655BD6]">
                        {item.addons.map((a) => `+${a.name}`).join(', ')}
                      </p>
                    ) : null}
                    {item.notes && (
                      <p className="mt-1 ml-6 inline-block rounded-md bg-[#FEF7E0] px-2 py-0.5 font-medium text-[#9C6500]">
                        {item.notes}
                      </p>
                    )}
                  </div>
                  <span className="shrink-0 font-mono font-bold tabular-nums text-[#1B1B2F]">
                    {formatCurrency(item.lineTotal, currency)}
                  </span>
                </div>
              ))}
            </div>

            {liveSelected.notes && (
              <div className="rounded-2xl bg-[#FEF0E3] px-4 py-3 text-xs font-medium text-[#C25713]">
                <strong>Order note:</strong> {liveSelected.notes}
              </div>
            )}

            {/* Totals */}
            <div className="space-y-1.5 rounded-2xl bg-[#FAFAFD] p-4 text-xs">
              <div className="flex justify-between text-[#5F627A]">
                <span>Subtotal</span>
                <span className="font-mono tabular-nums">
                  {formatCurrency(liveSelected.subtotal, currency)}
                </span>
              </div>
              {(liveSelected.discountAmount || 0) > 0 && (
                <div className="flex justify-between text-[#1F7A3E]">
                  <span>Discount</span>
                  <span className="font-mono tabular-nums">
                    -{formatCurrency(liveSelected.discountAmount || 0, currency)}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-[#5F627A]">
                <span>Tax ({liveSelected.taxRate ?? 0}%)</span>
                <span className="font-mono tabular-nums">
                  {formatCurrency(liveSelected.taxAmount, currency)}
                </span>
              </div>
              {liveSelected.orderType === 'delivery' && (
                <div className="flex justify-between text-[#5F627A]">
                  <span>Delivery Fee</span>
                  <span className="font-mono font-bold tabular-nums">
                    {(liveSelected.deliveryFee || 0) === 0 ? 'FREE' : formatCurrency(liveSelected.deliveryFee || 0, currency)}
                  </span>
                </div>
              )}
              <div className="flex flex-wrap items-center justify-between gap-2 text-[#5F627A] pt-1">
                <span>Payment: <strong className="text-[#1B1B2F]">{getPaymentMethodLabel(liveSelected.paymentMethod)}</strong></span>
                {liveSelected.paymentReference && (
                  <span className="font-mono text-[10px] bg-white border border-[#EAE9F4] rounded px-1.5 py-0.5">
                    Ref: {liveSelected.paymentReference}
                  </span>
                )}
              </div>
              <div className="flex items-center justify-between border-t border-[#EAE9F4] pt-2.5 text-sm font-extrabold text-[#1B1B2F]">
                <span>
                  Total{' '}
                  <span
                    className={`ml-1 rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase ${getPaymentStatusBadgeClass(liveSelected.paymentStatus)}`}
                  >
                    {getPaymentStatusLabel(liveSelected.paymentStatus)}
                  </span>
                </span>
                <span className="font-mono tabular-nums">
                  {formatCurrency(liveSelected.total, currency)}
                </span>
              </div>
            </div>

            {/* Redesigned Order Workflow Actions */}
            {(ALLOWED_ORDER_TRANSITIONS[liveSelected.status].length > 0 ||
              (canManagePayment &&
                liveSelected.paymentStatus !== 'paid' &&
                liveSelected.status !== 'cancelled')) && (
              <div className="space-y-3 border-t border-[#EAE9F4] pt-4">
                <p className="text-xs font-bold uppercase tracking-wider text-[#5F627A]">
                  Order Actions
                </p>

                {/* Primary progression buttons */}
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {ALLOWED_ORDER_TRANSITIONS[liveSelected.status]
                    .filter((st) => st !== 'cancelled')
                    .map((nextSt) => {
                      const meta = getActionMeta(nextSt);
                      const Icon = meta.icon;
                      const isThisBusy = busyKey === `${liveSelected.id}_${nextSt}`;
                      return (
                        <button
                          key={nextSt}
                          type="button"
                          disabled={Boolean(busyKey)}
                          onClick={() => transition(liveSelected, nextSt)}
                          className={`btn-press inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl px-4 text-xs font-bold disabled:opacity-60 ${meta.className}`}
                        >
                          {isThisBusy ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Icon className="h-4 w-4" />
                          )}
                          <span>{meta.label}</span>
                        </button>
                      );
                    })}

                  {canManagePayment &&
                    liveSelected.paymentStatus !== 'paid' &&
                    !isManualOnlinePaymentMethod(liveSelected.paymentMethod) &&
                    liveSelected.status !== 'cancelled' && (
                      <button
                        type="button"
                        disabled={Boolean(busyKey)}
                        onClick={() =>
                          transition(
                            liveSelected,
                            liveSelected.status,
                            true,
                            liveSelected.paymentMethod || 'cash'
                          )
                        }
                        className="btn-press inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl border border-[#B0E69E] bg-[#ECF8EC] px-4 text-xs font-bold text-[#1F7A3E] hover:bg-[#D5F0DC] disabled:opacity-60"
                      >
                        {busyKey === `${liveSelected.id}_paid` ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <CreditCard className="h-4 w-4" />
                        )}
                        <span>Mark Paid</span>
                      </button>
                    )}
                </div>

                {/* Destructive Cancel Button (isolated with confirmation dialog) */}
                {ALLOWED_ORDER_TRANSITIONS[liveSelected.status].includes('cancelled') && (
                  <button
                    type="button"
                    disabled={Boolean(busyKey)}
                    onClick={() => setCancelTarget(liveSelected)}
                    className="btn-press inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-2xl border border-[#F5C6C6] bg-white px-4 text-xs font-bold text-[#B42318] hover:bg-[#FDECEC] disabled:opacity-60"
                  >
                    <XCircle className="h-4 w-4" />
                    <span>Cancel Order</span>
                  </button>
                )}
              </div>
            )}

            {/* Utility Actions: Copy Tracking Link & WhatsApp */}
            <div className="flex flex-col gap-2 sm:flex-row">
              {liveSelected.trackingToken && (
                <button
                  type="button"
                  onClick={() => copyTrackingLink(liveSelected)}
                  className="btn-press inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-2xl border border-[#EAE9F4] bg-[#F5F4FC] px-4 text-xs font-bold text-[#4E46C6] hover:bg-[#EAE7FD]"
                >
                  <Copy className="h-4 w-4" />
                  <span>Copy Tracking Link</span>
                </button>
              )}
              {liveSelected.customerPhone && (
                <a
                  href={buildWhatsAppLink(
                    liveSelected.customerPhone,
                    formatOrderWhatsAppMessage(liveSelected, activeRestaurant.name, currency)
                  )}
                  target="_blank"
                  rel="noreferrer"
                  className="btn-press inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[#E9F7EC] px-4 text-xs font-bold text-[#1F7A3E] hover:bg-[#D5F0DC]"
                >
                  <MessageCircle className="h-4 w-4" />
                  <span>WhatsApp Customer</span>
                </a>
              )}
            </div>

            {/* Activity Timeline */}
            {liveSelected.history && liveSelected.history.length > 0 && (
              <div className="space-y-2 border-t border-[#EAE9F4] pt-4">
                <p className="text-xs font-bold uppercase tracking-wider text-[#5F627A]">
                  Status Timeline
                </p>
                <ol className="space-y-2">
                  {[...liveSelected.history].reverse().map((h, i) => (
                    <li key={i} className="flex items-start gap-2.5 text-xs">
                      <span
                        className={`mt-1 h-2 w-2 shrink-0 rounded-full ${
                          h.status === 'cancelled'
                            ? 'bg-[#B42318]'
                            : h.status === 'completed'
                            ? 'bg-[#1F7A3E]'
                            : 'bg-[#7E75E6]'
                        }`}
                      />
                      <div className="min-w-0 flex-1 text-[#5F627A]">
                        <span className="font-bold text-[#1B1B2F]">
                          {getStatusLabel(h.status)}
                        </span>
                        {' · '}
                        <span>{h.actor}</span>
                        {' · '}
                        <span className="tabular-nums">{formatTime(h.at)}</span>
                        {h.note ? <p className="mt-0.5 text-[11px]">{h.note}</p> : null}
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Cancel / Reject Order Confirmation Dialog */}
      <ConfirmDialog
        open={Boolean(cancelTarget)}
        onClose={() => {
          setCancelTarget(null);
          setRejectReason('');
        }}
        onConfirm={() => {
          if (cancelTarget) transition(cancelTarget, 'cancelled', false, undefined, rejectReason.trim() || undefined);
        }}
        title={`${cancelTarget?.status === 'pending' ? 'Reject' : 'Cancel'} order ${cancelTarget?.orderNumber || ''}?`}
        description={
          cancelTarget?.inventoryDeducted
            ? 'This action cannot be undone. Because inventory was already deducted for this order, cancelling it will create an automatic stock reversal in your ledger.'
            : 'This action cannot be undone. The customer and kitchen will see this update immediately.'
        }
        confirmLabel={cancelTarget?.status === 'pending' ? 'Yes, Reject Order' : 'Yes, Cancel Order'}
        cancelLabel="Keep Order"
        tone="danger"
        busy={Boolean(cancelTarget && busyKey === `${cancelTarget.id}_cancelled`)}
      >
        <div className="space-y-1.5">
          <label className="block text-xs font-semibold text-[#5F627A]">
            Reason for customer (optional)
          </label>
          <input
            type="text"
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            maxLength={240}
            placeholder={
              cancelTarget?.status === 'pending'
                ? 'e.g. Outside delivery zone or item sold out'
                : 'e.g. Customer requested cancellation'
            }
            className="min-h-[40px] w-full rounded-xl border border-[#EAE9F4] bg-white px-3 text-xs text-[#1B1B2F] placeholder:text-[#8A8DA4] focus:border-[#7E75E6] focus:outline-none"
          />
        </div>
      </ConfirmDialog>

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
