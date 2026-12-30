import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bike,
  Check,
  CheckCircle2,
  ChefHat,
  Clock,
  Copy,
  Flame,
  MessageCircle,
  Phone,
  ReceiptText,
  Truck,
  XCircle,
} from 'lucide-react';
import { buildOrderTrackingUrl } from '../../lib/appUrl';
import { subscribeOrderTracking } from '../../lib/restaurantService';
import {
  buildWhatsAppLink,
  formatCurrency,
  formatShortDate,
  formatTime,
  getPaymentMethodLabel,
  getPaymentStatusBadgeClass,
  getPaymentStatusLabel,
  getStatusBadgeClass,
  getStatusLabel,
} from '../../lib/utils';
import type { OrderStatus, OrderTrackingDoc } from '../../types/restaurant';

interface OrderTrackingPanelProps {
  token: string;
  onStatusUpdate?: (token: string, status: OrderStatus) => void;
  onBackToMenu?: () => void;
}

const STANDARD_STAGES: {
  key: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { key: 'pending', label: 'Received', icon: ReceiptText },
  { key: 'confirmed', label: 'Confirmed', icon: CheckCircle2 },
  { key: 'preparing', label: 'Preparing', icon: Flame },
  { key: 'ready', label: 'Ready', icon: ChefHat },
  { key: 'completed', label: 'Completed', icon: Check },
];

const DELIVERY_STAGES: {
  key: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { key: 'pending', label: 'Received', icon: ReceiptText },
  { key: 'confirmed', label: 'Confirmed', icon: CheckCircle2 },
  { key: 'preparing', label: 'Preparing', icon: Flame },
  { key: 'ready', label: 'Ready', icon: ChefHat },
  { key: 'assigned', label: 'Assigned', icon: Bike },
  { key: 'out_for_delivery', label: 'On Way', icon: Truck },
  { key: 'delivered', label: 'Delivered', icon: Check },
];

function standardStageIndex(status: OrderStatus): number {
  switch (status) {
    case 'pending':
      return 0;
    case 'confirmed':
      return 1;
    case 'preparing':
      return 2;
    case 'ready':
    case 'out_for_delivery':
      return 3;
    case 'completed':
      return 4;
    default:
      return -1;
  }
}

function deliveryStageIndex(tracking: OrderTrackingDoc): number {
  if (tracking.deliveryStatus === 'delivered' || tracking.status === 'completed') return 6;
  if (
    tracking.deliveryStatus === 'out_for_delivery' ||
    tracking.deliveryStatus === 'picked_up' ||
    tracking.status === 'out_for_delivery'
  ) {
    return 5;
  }
  if (tracking.deliveryStatus === 'assigned' && (tracking.status === 'ready' || tracking.status === 'confirmed' || tracking.status === 'preparing')) {
    return tracking.status === 'ready' ? 4 : tracking.status === 'preparing' ? 2 : 1;
  }
  if (tracking.status === 'ready') return 3;
  if (tracking.status === 'preparing') return 2;
  if (tracking.status === 'confirmed') return 1;
  if (tracking.status === 'pending') return 0;
  return -1;
}

export const OrderTrackingPanel: React.FC<OrderTrackingPanelProps> = ({
  token,
  onStatusUpdate,
  onBackToMenu,
}) => {
  const [tracking, setTracking] = useState<OrderTrackingDoc | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setLoading(true);
    setError(false);
    const unsub = subscribeOrderTracking(
      token,
      (data) => {
        setTracking(data);
        setLoading(false);
        if (data && onStatusUpdate) {
          onStatusUpdate(token, data.status);
        }
      },
      () => {
        setError(true);
        setLoading(false);
      }
    );
    return () => unsub();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const handleCopyLink = async () => {
    if (!tracking) return;
    const url = buildOrderTrackingUrl(tracking.restaurantSlug, tracking.token);
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      setCopied(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4 py-4" aria-busy="true" aria-label="Loading live order tracking">
        <div className="skeleton-shimmer h-20 w-full rounded-2xl" />
        <div className="skeleton-shimmer h-16 w-full rounded-2xl" />
        <div className="skeleton-shimmer h-36 w-full rounded-2xl" />
      </div>
    );
  }

  if (error || !tracking) {
    return (
      <div className="flex flex-col items-center justify-center rounded-3xl bg-[#F5F4FC] px-5 py-10 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FDECEC] text-[#B42318]">
          <XCircle className="h-6 w-6" />
        </div>
        <h3 className="mt-3 font-display text-base font-bold text-[#1B1B2F]">
          Tracking link unavailable
        </h3>
        <p className="mt-1 max-w-xs text-xs text-[#5F627A]">
          This order link may be invalid or no longer available. Check your order history or contact the restaurant.
        </p>
        {onBackToMenu && (
          <button
            type="button"
            onClick={onBackToMenu}
            className="btn-press mt-4 min-h-[42px] rounded-xl bg-[#7E75E6] px-5 text-xs font-bold text-white"
          >
            Back to Menu
          </button>
        )}
      </div>
    );
  }

  const isDelivery = tracking.orderType === 'delivery';
  const stages = isDelivery ? DELIVERY_STAGES : STANDARD_STAGES;
  const currentIdx = isDelivery ? deliveryStageIndex(tracking) : standardStageIndex(tracking.status);
  const isCancelled = tracking.status === 'cancelled' || tracking.deliveryStatus === 'cancelled';
  const isFailedDelivery = tracking.deliveryStatus === 'failed_delivery';

  const statusMessage = isCancelled
    ? 'This order was cancelled by the restaurant.'
    : isFailedDelivery
    ? 'Delivery attempt could not be completed. Please contact the restaurant.'
    : isDelivery && tracking.deliveryStatus === 'out_for_delivery'
    ? 'Your rider is on the way to your address.'
    : isDelivery && tracking.deliveryStatus === 'picked_up'
    ? 'Your order has been picked up by the rider.'
    : isDelivery && tracking.deliveryStatus === 'assigned' && tracking.status === 'ready'
    ? `Ready! ${tracking.deliveryStaffName || 'Your rider'} is picking up your order.`
    : tracking.status === 'pending'
    ? 'Your order has been received and is awaiting confirmation.'
    : tracking.status === 'confirmed'
    ? 'Confirmed! Our kitchen is queuing your dishes now.'
    : tracking.status === 'preparing'
    ? 'Freshly cooking in the kitchen right now.'
    : tracking.status === 'ready'
    ? tracking.orderType === 'dine_in'
      ? 'Ready to be served at your table.'
      : isDelivery
      ? 'Ready and waiting for a rider to be assigned.'
      : 'Ready for pickup at the counter!'
    : tracking.status === 'out_for_delivery'
    ? 'Your order is on the way to you.'
    : isDelivery
    ? 'Order delivered. Enjoy your meal!'
    : 'Order completed. Enjoy your meal!';

  return (
    <div className="space-y-4 animate-page-in">
      {/* Top Status Card */}
      <div
        className={`rounded-3xl p-4 sm:p-5 ${
          isCancelled || isFailedDelivery
            ? 'bg-[#FDECEC]'
            : tracking.status === 'completed'
            ? 'bg-[#ECF8EC]'
            : 'bg-[#EAE7FD]'
        }`}
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#5F627A]">
              Live Order Status
            </p>
            <h3 className="mt-0.5 font-mono text-xl font-extrabold text-[#1B1B2F] tabular-nums">
              #{tracking.orderNumber}
            </h3>
            <p className="mt-0.5 text-xs font-medium text-[#5F627A]">
              {tracking.restaurantName} · {tracking.orderType.replace('_', ' ')}
              {tracking.tableCode ? ` · Table ${tracking.tableCode}` : ''}
            </p>
          </div>
          <span
            key={`${tracking.status}-${tracking.deliveryStatus || ''}`}
            className={`animate-status-pop inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold ${getStatusBadgeClass(tracking.status)}`}
          >
            {(tracking.status === 'out_for_delivery' || tracking.deliveryStatus === 'out_for_delivery') && (
              <Truck className="h-3.5 w-3.5" />
            )}
            {isFailedDelivery ? 'Failed Delivery' : getStatusLabel(tracking.status)}
          </span>
        </div>

        <p className="mt-3 text-xs font-semibold text-[#1B1B2F]">{statusMessage}</p>

        {/* ETA Info */}
        {!isCancelled && tracking.status !== 'completed' && tracking.etaMinMinutes && tracking.etaMaxMinutes && (
          <div className="mt-3 flex flex-wrap gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-xl bg-white/90 px-3 py-1.5 text-[11px] font-bold text-[#1B1B2F]">
              <Clock className="h-3.5 w-3.5 text-[#7E75E6]" />
              ETA: {tracking.etaMinMinutes}–{tracking.etaMaxMinutes} min
            </span>
          </div>
        )}

        {tracking.delayedReason && (
          <div className="mt-2.5 flex items-center gap-2 rounded-xl bg-[#FEF7E0] px-3 py-2 text-[11px] font-semibold text-[#9C6500]">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            <span>{tracking.delayedReason}</span>
          </div>
        )}

        {/* Dynamic Visual Stepper */}
        {!isCancelled && !isFailedDelivery && (
          <div className="mt-4 pt-2 overflow-x-auto no-scrollbar">
            <div className={`relative flex items-start justify-between ${isDelivery ? 'min-w-[360px]' : ''}`}>
              <div
                className="absolute left-4 right-4 top-4 h-1 rounded-full bg-white/80"
                aria-hidden="true"
              />
              <div
                className="absolute left-4 top-4 h-1 rounded-full bg-[#7E75E6] transition-all duration-500 ease-out"
                style={{
                  width: `calc(${Math.max(0, currentIdx) / (stages.length - 1)} * (100% - 2rem))`,
                }}
                aria-hidden="true"
              />
              {stages.map((stage, idx) => {
                const Icon = stage.icon;
                const done = idx <= currentIdx;
                const active = idx === currentIdx;
                return (
                  <div key={stage.key} className={`relative z-10 flex flex-col items-center text-center ${isDelivery ? 'w-12' : 'w-14 sm:w-16'}`}>
                    <div
                      className={`flex h-8 w-8 items-center justify-center rounded-full border-2 transition-all duration-300 ${
                        active
                          ? 'scale-110 border-[#7E75E6] bg-[#7E75E6] text-white shadow-soft'
                          : done
                          ? 'border-[#7E75E6] bg-white text-[#7E75E6]'
                          : 'border-white bg-white/80 text-[#8A8DA4]'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                    </div>
                    <span
                      className={`mt-1.5 text-[9px] sm:text-[10px] font-bold leading-tight ${
                        done ? 'text-[#1B1B2F]' : 'text-[#5F627A]'
                      }`}
                    >
                      {stage.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Assigned Delivery Driver Card (visible ONLY after assignment while delivery is active) */}
      {isDelivery &&
        tracking.deliveryStaffName &&
        !isCancelled &&
        tracking.status !== 'completed' &&
        tracking.deliveryStatus !== 'delivered' && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#CFC9FC] bg-[#EAE7FD]/60 px-4 py-3.5">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-white text-[#4E46C6] shadow-xs">
                <Bike className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#5F627A]">
                  Assigned Delivery Driver
                </p>
                <p className="truncate text-sm font-extrabold text-[#1B1B2F]">
                  {tracking.deliveryStaffName}
                </p>
                {tracking.deliveryStaffPhone && (
                  <p className="font-mono text-xs font-semibold text-[#4E46C6] tabular-nums">
                    {tracking.deliveryStaffPhone}
                  </p>
                )}
              </div>
            </div>
            {tracking.deliveryStaffPhone && (
              <a
                href={`tel:${tracking.deliveryStaffPhone}`}
                className="btn-press inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-[#4E46C6] px-4 text-xs font-bold text-white shadow-xs hover:bg-[#3F37AE]"
              >
                <Phone className="h-3.5 w-3.5" />
                <span>Call Driver</span>
              </a>
            )}
          </div>
        )}

      {/* Payment Meta */}
      <div className="rounded-2xl border border-[#EAE9F4] bg-white px-4 py-3 text-xs space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="text-[#5F627A]">Payment: </span>
            <span className="font-bold text-[#1B1B2F]">{getPaymentMethodLabel(tracking.paymentMethod)}</span>
            {tracking.paymentReference && (
              <span className="ml-1.5 font-mono text-[10px] text-[#5F627A]">Ref: {tracking.paymentReference}</span>
            )}
          </div>
          <span className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${getPaymentStatusBadgeClass(tracking.paymentStatus)}`}>
            {getPaymentStatusLabel(tracking.paymentStatus)}
          </span>
        </div>
        {tracking.paymentReceiptUploaded && (tracking.paymentStatus === 'awaiting_verification' || tracking.paymentStatus === 'payment_submitted') && (
          <p className="text-[11px] font-medium text-[#0369A1]">
            Receipt received. Waiting for restaurant staff to verify your payment.
          </p>
        )}
        {tracking.paymentStatus === 'rejected' && tracking.paymentRejectReason && (
          <p className="rounded-lg bg-[#FDECEC] px-2.5 py-1.5 text-[11px] font-semibold text-[#B42318]">
            Payment note: {tracking.paymentRejectReason}
          </p>
        )}
        {isCancelled && tracking.rejectedReason && (
          <p className="rounded-lg bg-[#FDECEC] px-2.5 py-1.5 text-[11px] font-semibold text-[#B42318]">
            Reason: {tracking.rejectedReason}
          </p>
        )}
      </div>

      {/* Order Summary Items */}
      <div className="rounded-2xl border border-[#EAE9F4] bg-white p-4">
        <div className="flex items-center justify-between border-b border-[#F2F1FA] pb-2.5">
          <p className="text-xs font-bold uppercase tracking-wider text-[#5F627A]">Order Items</p>
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#5F627A] tabular-nums">
            <Clock className="h-3 w-3" />
            {formatShortDate(tracking.orderedAt)} · {formatTime(tracking.orderedAt)}
          </span>
        </div>

        <div className="divide-y divide-[#F2F1FA]">
          {tracking.items.map((item, idx) => (
            <div key={idx} className="flex items-start justify-between gap-3 py-2.5 text-xs">
              <div className="min-w-0">
                <p className="font-bold text-[#1B1B2F]">
                  {item.qty}× {item.productName}
                </p>
                {item.variantName && <p className="text-[#5F627A]">{item.variantName}</p>}
                {item.addons?.length ? (
                  <p className="text-[#655BD6]">{item.addons.map((a) => `+${a.name}`).join(', ')}</p>
                ) : null}
              </div>
              <span className="shrink-0 font-mono font-semibold tabular-nums text-[#1B1B2F]">
                {formatCurrency(item.lineTotal, tracking.currency)}
              </span>
            </div>
          ))}
        </div>

        <div className="mt-2 space-y-1 border-t border-[#EAE9F4] pt-2.5 text-xs">
          <div className="flex justify-between text-[#5F627A]">
            <span>Subtotal</span>
            <span className="font-mono tabular-nums">
              {formatCurrency(tracking.subtotal, tracking.currency)}
            </span>
          </div>
          {(tracking.discountAmount || 0) > 0 && (
            <div className="flex justify-between text-[#1F7A3E]">
              <span>Discount</span>
              <span className="font-mono tabular-nums">
                -{formatCurrency(tracking.discountAmount || 0, tracking.currency)}
              </span>
            </div>
          )}
          <div className="flex justify-between text-[#5F627A]">
            <span>Tax ({tracking.taxRate ?? 0}%)</span>
            <span className="font-mono tabular-nums">
              {formatCurrency(tracking.taxAmount, tracking.currency)}
            </span>
          </div>
          {isDelivery && (
            <div className="flex justify-between text-[#5F627A]">
              <span>Delivery Fee</span>
              <span className={`font-mono font-bold tabular-nums ${(tracking.deliveryFee || 0) === 0 ? 'text-[#1F7A3E]' : ''}`}>
                {(tracking.deliveryFee || 0) === 0 ? 'FREE' : formatCurrency(tracking.deliveryFee || 0, tracking.currency)}
              </span>
            </div>
          )}
          <div className="flex items-center justify-between border-t border-[#EAE9F4] pt-2 text-sm font-extrabold text-[#1B1B2F]">
            <span>Total</span>
            <span className="font-mono tabular-nums">
              {formatCurrency(tracking.total, tracking.currency)}
            </span>
          </div>
        </div>
      </div>

      {/* Status History */}
      {tracking.history && tracking.history.length > 0 && (
        <div className="rounded-2xl border border-[#EAE9F4] bg-white p-4">
          <p className="mb-2.5 text-xs font-bold uppercase tracking-wider text-[#5F627A]">
            Updates
          </p>
          <ol className="space-y-2">
            {[...tracking.history].reverse().map((h, i) => (
              <li key={i} className="flex items-start gap-2.5 text-xs">
                <span
                  className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                    h.status === 'cancelled'
                      ? 'bg-[#B42318]'
                      : h.status === 'completed'
                      ? 'bg-[#1F7A3E]'
                      : 'bg-[#7E75E6]'
                  }`}
                />
                <div className="min-w-0 flex-1">
                  <span className="font-bold text-[#1B1B2F]">{getStatusLabel(h.status)}</span>
                  <span className="text-[#5F627A]"> · {formatTime(h.at)}</span>
                  {h.note && <p className="text-[11px] text-[#5F627A]">{h.note}</p>}
                </div>
              </li>
            ))}
          </ol>
        </div>
      )}

      {/* Actions */}
      <div className="flex flex-col gap-2 sm:flex-row">
        <button
          type="button"
          onClick={handleCopyLink}
          className="btn-press inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-2xl border border-[#EAE9F4] bg-[#F5F4FC] px-4 text-xs font-bold text-[#4E46C6] hover:bg-[#EAE7FD]"
        >
          {copied ? <Check className="h-4 w-4 text-[#1F7A3E]" /> : <Copy className="h-4 w-4" />}
          <span>{copied ? 'Link Copied!' : 'Copy Tracking Link'}</span>
        </button>
        {tracking.restaurantPhone && (
          <>
            <a
              href={`tel:${tracking.restaurantPhone}`}
              className="btn-press inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-2xl border border-[#EAE9F4] bg-white px-4 text-xs font-bold text-[#1B1B2F] hover:bg-[#F5F4FC]"
            >
              <Phone className="h-4 w-4 text-[#4E46C6]" />
              <span>Call Restaurant</span>
            </a>
            <a
              href={buildWhatsAppLink(
                tracking.restaurantPhone,
                `Hi ${tracking.restaurantName}, checking on my order #${tracking.orderNumber} (${formatCurrency(tracking.total, tracking.currency)}).`
              )}
              target="_blank"
              rel="noreferrer"
              className="btn-press inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[#1F7A3E] px-4 text-xs font-bold text-white hover:bg-[#166534]"
            >
              <MessageCircle className="h-4 w-4" />
              <span>WhatsApp</span>
            </a>
          </>
        )}
      </div>
    </div>
  );
};
