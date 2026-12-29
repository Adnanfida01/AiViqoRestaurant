import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, ChefHat, Clock, Flame } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { updateOrderStatus } from '../../lib/restaurantService';
import { elapsedMinutes, formatTime } from '../../lib/utils';
import type { Order, OrderStatus } from '../../types/restaurant';

export const KitchenView: React.FC = () => {
  const { activeRestaurant, orders, products, ingredients, firebaseUser, profile, toast } = useApp();
  const [tick, setTick] = useState(0);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 30000);
    return () => clearInterval(id);
  }, []);

  const lanes = useMemo(() => {
    const sorted = [...orders].sort((a, b) => a.orderedAt.localeCompare(b.orderedAt));
    return {
      incoming: sorted.filter((o) => o.status === 'pending' || o.status === 'confirmed'),
      preparing: sorted.filter((o) => o.status === 'preparing'),
      ready: sorted.filter((o) => o.status === 'ready'),
    };
  }, [orders, tick]);

  const advance = async (order: Order, nextStatus: OrderStatus) => {
    if (!activeRestaurant || !firebaseUser) return;
    setBusyId(order.id);
    try {
      await updateOrderStatus({
        restaurantId: activeRestaurant.id,
        order,
        nextStatus,
        actorUid: firebaseUser.uid,
        actorName: profile?.displayName || firebaseUser.displayName || 'Kitchen Staff',
        products,
        ingredients,
        earnPer100: activeRestaurant.loyaltyEarnPer100 ?? 5,
      });
      toast(`${order.orderNumber} moved to ${nextStatus}.`, 'success');
    } catch (err) {
      console.error(err);
      toast('Could not update ticket status.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const renderTicket = (o: Order, laneColor: string, ctaLabel: string, nextStatus: OrderStatus) => {
    const mins = elapsedMinutes(o.orderedAt);
    const late = mins >= 18;
    return (
      <div
        key={o.id}
        className={`flex flex-col rounded-3xl border bg-white p-5 ${
          late ? 'border-[#EC5D8F]' : 'border-[#E7E7F2]'
        }`}
      >
        <div className="flex items-start justify-between gap-2 pb-3 border-b border-[#EFEFF7]">
          <div>
            <p className="font-mono text-xl font-extrabold text-[#1A1A2E] tabular-nums">
              {o.orderNumber}
            </p>
            <p className="mt-0.5 text-xs font-semibold text-[#5D6078]">
              {o.orderType.replace('_', ' ').toUpperCase()}
              {o.tableCode ? ` · ${o.tableCode}` : ''}
              {o.source === 'qr_menu' ? ' · QR' : ''}
            </p>
          </div>
          <div className="text-right">
            <span
              className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1 font-mono text-xs font-bold tabular-nums ${
                late ? 'bg-[#FDECEC] text-[#B42318]' : laneColor
              }`}
            >
              <Clock className="h-3.5 w-3.5" />
              {mins}m
            </span>
            <p className="mt-1 text-[11px] text-[#5D6078] tabular-nums">{formatTime(o.orderedAt)}</p>
          </div>
        </div>

        <ul className="my-4 space-y-2.5 flex-1">
          {o.items.map((item, idx) => (
            <li key={idx} className="flex items-start gap-2.5">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-[#F6F6FB] font-mono text-sm font-extrabold text-[#1A1A2E] tabular-nums">
                {item.qty}
              </span>
              <div className="min-w-0">
                <p className="text-base font-bold leading-tight text-[#1A1A2E]">{item.productName}</p>
                {item.variantName && <p className="text-xs font-medium text-[#5D6078]">{item.variantName}</p>}
                {item.addons?.length ? (
                  <p className="text-xs text-[#6E64E6]">{item.addons.map((a) => `+${a.name}`).join(', ')}</p>
                ) : null}
                {item.notes && (
                  <p className="mt-0.5 rounded-lg bg-[#FEF7E0] px-2 py-0.5 text-xs font-semibold text-[#9C6500]">
                    {item.notes}
                  </p>
                )}
              </div>
            </li>
          ))}
        </ul>

        {o.notes && (
          <div className="mb-4 rounded-2xl bg-[#FFF1E6] px-3 py-2 text-xs font-semibold text-[#C25713]">
            Note: {o.notes}
          </div>
        )}

        <button
          type="button"
          disabled={busyId === o.id}
          onClick={() => advance(o, nextStatus)}
          className="min-h-[48px] w-full rounded-2xl bg-[#1A1A2E] text-sm font-bold text-white transition-colors hover:bg-[#6E64E6] disabled:opacity-50"
        >
          {busyId === o.id ? 'Updating...' : ctaLabel}
        </button>
      </div>
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-[#1A1A2E]">
            Kitchen Display System
          </h1>
          <p className="text-xs text-[#5D6078]">
            Live ticket queue · Optimized for kitchen tablets and wall displays
          </p>
        </div>
        <div className="flex items-center gap-4 text-xs font-semibold">
          <span className="text-[#9C6500] tabular-nums">{lanes.incoming.length} Incoming</span>
          <span className="text-[#C25713] tabular-nums">{lanes.preparing.length} Preparing</span>
          <span className="text-[#1F7A3E] tabular-nums">{lanes.ready.length} Ready</span>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {/* Incoming Lane */}
        <section className="space-y-3 rounded-3xl bg-[#FEF7E0]/60 p-4">
          <div className="flex items-center justify-between px-1">
            <div className="flex items-center gap-2 text-sm font-extrabold text-[#9C6500]">
              <ChefHat className="h-4 w-4" />
              New &amp; Confirmed
            </div>
            <span className="font-mono text-sm font-bold text-[#9C6500] tabular-nums">
              {lanes.incoming.length}
            </span>
          </div>
          {lanes.incoming.length === 0 ? (
            <div className="rounded-2xl bg-white/70 p-8 text-center text-xs text-[#5D6078]">
              No incoming orders right now.
            </div>
          ) : (
            lanes.incoming.map((o) =>
              renderTicket(o, 'bg-[#FEF7E0] text-[#9C6500]', 'Start Preparing', 'preparing')
            )
          )}
        </section>

        {/* Preparing Lane */}
        <section className="space-y-3 rounded-3xl bg-[#FFF1E6]/80 p-4">
          <div className="flex items-center justify-between px-1">
            <div className="flex items-center gap-2 text-sm font-extrabold text-[#C25713]">
              <Flame className="h-4 w-4" />
              In Preparation
            </div>
            <span className="font-mono text-sm font-bold text-[#C25713] tabular-nums">
              {lanes.preparing.length}
            </span>
          </div>
          {lanes.preparing.length === 0 ? (
            <div className="rounded-2xl bg-white/70 p-8 text-center text-xs text-[#5D6078]">
              Kitchen line is clear.
            </div>
          ) : (
            lanes.preparing.map((o) =>
              renderTicket(o, 'bg-[#FFF1E6] text-[#C25713]', 'Mark Ready', 'ready')
            )
          )}
        </section>

        {/* Ready Lane */}
        <section className="space-y-3 rounded-3xl bg-[#E9F7EC]/80 p-4">
          <div className="flex items-center justify-between px-1">
            <div className="flex items-center gap-2 text-sm font-extrabold text-[#1F7A3E]">
              <CheckCircle2 className="h-4 w-4" />
              Ready for Pickup
            </div>
            <span className="font-mono text-sm font-bold text-[#1F7A3E] tabular-nums">
              {lanes.ready.length}
            </span>
          </div>
          {lanes.ready.length === 0 ? (
            <div className="rounded-2xl bg-white/70 p-8 text-center text-xs text-[#5D6078]">
              Nothing waiting at the pass.
            </div>
          ) : (
            lanes.ready.map((o) =>
              renderTicket(
                o,
                'bg-[#E9F7EC] text-[#1F7A3E]',
                o.orderType === 'delivery' ? 'Out for Delivery' : 'Complete Handover',
                o.orderType === 'delivery' ? 'out_for_delivery' : 'completed'
              )
            )
          )}
        </section>
      </div>
    </div>
  );
};
