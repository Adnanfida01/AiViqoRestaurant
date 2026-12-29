import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, ChefHat, Clock, Flame, Loader2 } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { updateOrderStatus } from '../../lib/restaurantService';
import { elapsedMinutes, formatTime } from '../../lib/utils';
import type { Order, OrderStatus } from '../../types/restaurant';
import { OrdersSkeleton } from '../ui/Skeleton';

type LaneKey = 'incoming' | 'preparing' | 'ready';

export const KitchenView: React.FC = () => {
  const { activeRestaurant, orders, products, ingredients, firebaseUser, profile, dataLoading, toast } = useApp();
  const [tick, setTick] = useState(0);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [mobileLane, setMobileLane] = useState<LaneKey>('incoming');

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
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
      toast(`${order.orderNumber} moved to ${nextStatus.replace('_', ' ')}.`, 'success');
    } catch (err) {
      console.error(err);
      toast('Could not update ticket status.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  if (dataLoading && orders.length === 0) {
    return <OrdersSkeleton />;
  }

  const renderTicket = (
    o: Order,
    laneColor: string,
    ctaLabel: string,
    ctaClass: string,
    nextStatus: OrderStatus
  ) => {
    const mins = elapsedMinutes(o.orderedAt);
    const late = mins >= 18;
    const isBusy = busyId === o.id;
    return (
      <div
        key={o.id}
        className={`flex flex-col rounded-3xl border bg-white p-4 shadow-soft transition-colors sm:p-5 ${
          late ? 'border-[#EC5D8F] ring-1 ring-[#EC5D8F]/30' : 'border-[#EAE9F4]'
        }`}
      >
        <div className="flex items-start justify-between gap-2 border-b border-[#F2F1FA] pb-3">
          <div className="min-w-0">
            <p className="font-mono text-lg font-extrabold text-[#1B1B2F] tabular-nums sm:text-xl">
              {o.orderNumber}
            </p>
            <p className="mt-0.5 truncate text-[11px] font-semibold uppercase tracking-wide text-[#5F627A]">
              {o.orderType.replace('_', ' ')}
              {o.tableCode ? ` · ${o.tableCode}` : ''}
              {o.source === 'qr_menu' ? ' · QR' : ''}
            </p>
          </div>
          <div className="shrink-0 text-right">
            <span
              className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1 font-mono text-xs font-bold tabular-nums ${
                late ? 'bg-[#FDECEC] text-[#B42318]' : laneColor
              }`}
            >
              <Clock className="h-3.5 w-3.5" />
              {mins}m
            </span>
            <p className="mt-1 text-[11px] text-[#5F627A] tabular-nums">{formatTime(o.orderedAt)}</p>
          </div>
        </div>

        <ul className="my-4 flex-1 space-y-2.5">
          {o.items.map((item, idx) => (
            <li key={idx} className="flex items-start gap-2.5">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-[#F5F4FC] font-mono text-sm font-extrabold text-[#1B1B2F] tabular-nums">
                {item.qty}
              </span>
              <div className="min-w-0">
                <p className="text-sm font-bold leading-tight text-[#1B1B2F] sm:text-base">
                  {item.productName}
                </p>
                {item.variantName && (
                  <p className="text-xs font-medium text-[#5F627A]">{item.variantName}</p>
                )}
                {item.addons?.length ? (
                  <p className="text-xs text-[#655BD6]">
                    {item.addons.map((a) => `+${a.name}`).join(', ')}
                  </p>
                ) : null}
                {item.notes && (
                  <p className="mt-1 inline-block rounded-lg bg-[#FEF7E0] px-2 py-0.5 text-xs font-semibold text-[#9C6500]">
                    {item.notes}
                  </p>
                )}
              </div>
            </li>
          ))}
        </ul>

        {o.notes && (
          <div className="mb-3.5 rounded-2xl bg-[#FEF0E3] px-3 py-2 text-xs font-semibold text-[#C25713]">
            Note: {o.notes}
          </div>
        )}

        <button
          type="button"
          disabled={isBusy}
          onClick={() => advance(o, nextStatus)}
          className={`btn-press inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl text-sm font-bold text-white disabled:opacity-60 ${ctaClass}`}
        >
          {isBusy && <Loader2 className="h-4 w-4 animate-spin" />}
          {isBusy ? 'Updating...' : ctaLabel}
        </button>
      </div>
    );
  };

  const laneMeta: {
    key: LaneKey;
    label: string;
    shortLabel: string;
    count: number;
    icon: React.ComponentType<{ className?: string }>;
    activeBg: string;
    textColor: string;
  }[] = [
    {
      key: 'incoming',
      label: 'New & Confirmed',
      shortLabel: 'New',
      count: lanes.incoming.length,
      icon: ChefHat,
      activeBg: 'bg-[#FEF7E0] text-[#9C6500] border-[#F6E19C]',
      textColor: 'text-[#9C6500]',
    },
    {
      key: 'preparing',
      label: 'In Preparation',
      shortLabel: 'Preparing',
      count: lanes.preparing.length,
      icon: Flame,
      activeBg: 'bg-[#FEF0E3] text-[#C25713] border-[#FAD7B7]',
      textColor: 'text-[#C25713]',
    },
    {
      key: 'ready',
      label: 'Ready for Pickup',
      shortLabel: 'Ready',
      count: lanes.ready.length,
      icon: CheckCircle2,
      activeBg: 'bg-[#ECF8EC] text-[#1F7A3E] border-[#BFE7BE]',
      textColor: 'text-[#1F7A3E]',
    },
  ];

  return (
    <div className="space-y-4 sm:space-y-5 animate-page-in">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-xl font-extrabold tracking-tight text-[#1B1B2F] sm:text-2xl">
            Kitchen Display System
          </h1>
          <p className="text-xs text-[#5F627A]">
            Live ticket queue · Optimized for phones, tablets &amp; wall screens
          </p>
        </div>
        <div className="hidden items-center gap-4 text-xs font-bold lg:flex">
          <span className="text-[#9C6500] tabular-nums">{lanes.incoming.length} Incoming</span>
          <span className="text-[#C25713] tabular-nums">{lanes.preparing.length} Preparing</span>
          <span className="text-[#1F7A3E] tabular-nums">{lanes.ready.length} Ready</span>
        </div>
      </div>

      {/* Mobile Lane Switcher */}
      <div className="grid grid-cols-3 gap-2 lg:hidden">
        {laneMeta.map((l) => {
          const active = mobileLane === l.key;
          return (
            <button
              key={l.key}
              type="button"
              onClick={() => setMobileLane(l.key)}
              className={`btn-press flex min-h-[44px] flex-col items-center justify-center rounded-2xl border px-2 py-1.5 text-center ${
                active ? l.activeBg : 'border-[#EAE9F4] bg-white text-[#5F627A]'
              }`}
            >
              <span className="font-mono text-sm font-extrabold leading-none tabular-nums">
                {l.count}
              </span>
              <span className="mt-0.5 text-[11px] font-bold">{l.shortLabel}</span>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3 lg:gap-5">
        {/* Incoming Lane */}
        <section
          className={`space-y-3 rounded-3xl bg-[#FEF7E0]/75 p-3.5 sm:p-4 ${
            mobileLane === 'incoming' ? 'block' : 'hidden lg:block'
          }`}
        >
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
            <div className="rounded-2xl bg-white/75 p-8 text-center text-xs font-medium text-[#5F627A]">
              No incoming orders right now.
            </div>
          ) : (
            lanes.incoming.map((o) =>
              renderTicket(
                o,
                'bg-[#FEF7E0] text-[#9C6500]',
                'Start Preparing',
                'bg-[#1B1B2F] hover:bg-[#7E75E6]',
                'preparing'
              )
            )
          )}
        </section>

        {/* Preparing Lane */}
        <section
          className={`space-y-3 rounded-3xl bg-[#FEF0E3]/80 p-3.5 sm:p-4 ${
            mobileLane === 'preparing' ? 'block' : 'hidden lg:block'
          }`}
        >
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
            <div className="rounded-2xl bg-white/75 p-8 text-center text-xs font-medium text-[#5F627A]">
              Kitchen line is clear.
            </div>
          ) : (
            lanes.preparing.map((o) =>
              renderTicket(
                o,
                'bg-[#FEF0E3] text-[#C25713]',
                'Mark Ready',
                'bg-[#E87A2A] hover:bg-[#CC661E]',
                'ready'
              )
            )
          )}
        </section>

        {/* Ready Lane */}
        <section
          className={`space-y-3 rounded-3xl bg-[#ECF8EC]/85 p-3.5 sm:p-4 ${
            mobileLane === 'ready' ? 'block' : 'hidden lg:block'
          }`}
        >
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
            <div className="rounded-2xl bg-white/75 p-8 text-center text-xs font-medium text-[#5F627A]">
              Nothing waiting at the pass.
            </div>
          ) : (
            lanes.ready.map((o) =>
              renderTicket(
                o,
                'bg-[#ECF8EC] text-[#1F7A3E]',
                o.orderType === 'delivery' ? 'Out for Delivery' : 'Complete Handover',
                'bg-[#1F7A3E] hover:bg-[#166534]',
                o.orderType === 'delivery' ? 'out_for_delivery' : 'completed'
              )
            )
          )}
        </section>
      </div>
    </div>
  );
};
