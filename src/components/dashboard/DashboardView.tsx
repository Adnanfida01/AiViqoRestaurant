import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowRight,
  Flame,
  MoreVertical,
  PackageOpen,
  RotateCcw,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  Utensils,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  formatCurrency,
  formatShortDate,
  formatTime,
  getStatusBadgeClass,
  getStatusLabel,
} from '../../lib/utils';
import type { AppSection, MenuProduct } from '../../types/restaurant';
import { FoodImage } from '../ui/FoodImage';
import { DishDetailModal } from '../menu/DishDetailModal';

type RangeKey = 'today' | 'yesterday' | '7d' | '30d' | 'custom';

interface DashboardViewProps {
  onNavigate: (section: AppSection) => void;
  selectedDateIso: string;
}

export const DashboardView: React.FC<DashboardViewProps> = ({ onNavigate, selectedDateIso }) => {
  const {
    activeRestaurant,
    orders,
    products,
    ingredients,
    dataLoading,
    seeding,
    resetDemoData,
    isSuperAdmin,
    language,
  } = useApp();

  const [range, setRange] = useState<RangeKey>('7d');
  const [customStart, setCustomStart] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 14);
    return d.toISOString().slice(0, 10);
  });
  const [customEnd, setCustomEnd] = useState(() => new Date().toISOString().slice(0, 10));
  const [showFilters, setShowFilters] = useState(false);
  const [inspectDish, setInspectDish] = useState<MenuProduct | null>(null);

  const currency = activeRestaurant?.currency || 'PKR';

  const filteredOrders = useMemo(() => {
    const anchor = new Date(`${selectedDateIso}T23:59:59`);
    const startOfAnchorDay = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate()).getTime();
    return orders.filter((o) => {
      const ts = new Date(o.orderedAt).getTime();
      if (range === 'today') return ts >= startOfAnchorDay && ts <= startOfAnchorDay + 86399999;
      if (range === 'yesterday') {
        return ts >= startOfAnchorDay - 86400000 && ts < startOfAnchorDay;
      }
      if (range === '7d') return ts >= startOfAnchorDay - 6 * 86400000 && ts <= anchor.getTime();
      if (range === '30d') return ts >= startOfAnchorDay - 29 * 86400000 && ts <= anchor.getTime();
      const cs = new Date(`${customStart}T00:00:00`).getTime();
      const ce = new Date(`${customEnd}T23:59:59`).getTime();
      return ts >= cs && ts <= ce;
    });
  }, [orders, range, customStart, customEnd, selectedDateIso]);

  const metrics = useMemo(() => {
    const active = filteredOrders.filter((o) => o.status !== 'cancelled');
    const paidOrCompleted = active.filter((o) => o.paymentStatus === 'paid' || o.status === 'completed');
    const totalSales = paidOrCompleted.reduce((s, o) => s + o.total, 0);
    const totalOrders = active.length;
    const avgOrder = paidOrCompleted.length > 0 ? totalSales / paidOrCompleted.length : 0;
    const pendingCount = active.filter((o) => ['pending', 'confirmed', 'preparing', 'ready'].includes(o.status)).length;
    const completedCount = active.filter((o) => o.status === 'completed').length;
    const dineIn = active.filter((o) => o.orderType === 'dine_in').length;
    const takeaway = active.filter((o) => o.orderType === 'takeaway').length;
    const delivery = active.filter((o) => o.orderType === 'delivery').length;
    const lowStock = ingredients.filter((i) => i.currentStock <= i.lowStockThreshold);

    const salesTarget = range === 'today' || range === 'yesterday' ? 25000 : range === '7d' ? 60000 : 200000;
    const progressPct = Math.min(100, Math.round((totalSales / Math.max(1, salesTarget)) * 100));
    const remaining = Math.max(0, salesTarget - totalSales);

    return {
      totalSales,
      salesTarget,
      remaining,
      progressPct,
      totalOrders,
      avgOrder,
      pendingCount,
      completedCount,
      dineIn,
      takeaway,
      delivery,
      lowStock,
    };
  }, [filteredOrders, ingredients, range]);

  const salesSeries = useMemo(() => {
    const map = new Map<string, number>();
    filteredOrders
      .filter((o) => o.status !== 'cancelled')
      .forEach((o) => {
        const key = o.orderedAt.slice(0, 10);
        map.set(key, (map.get(key) || 0) + o.total);
      });
    return Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, sales]) => ({
        date: formatShortDate(date),
        sales: Math.round(sales),
      }));
  }, [filteredOrders]);

  const popularProducts = useMemo(() => {
    const counts = new Map<string, { qty: number; revenue: number }>();
    filteredOrders
      .filter((o) => o.status !== 'cancelled')
      .forEach((o) => {
        o.items.forEach((item) => {
          const prev = counts.get(item.productId) || { qty: 0, revenue: 0 };
          counts.set(item.productId, { qty: prev.qty + item.qty, revenue: prev.revenue + item.lineTotal });
        });
      });
    const ranked = Array.from(counts.entries())
      .map(([pid, stat]) => ({
        product: products.find((p) => p.id === pid),
        ...stat,
      }))
      .filter((x): x is { product: MenuProduct; qty: number; revenue: number } => Boolean(x.product))
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 3);

    // Fallback to active catalog if empty date range so tile grid remains informative
    if (ranked.length === 0) {
      return products.slice(0, 3).map((product) => ({ product, qty: 0, revenue: product.price }));
    }
    return ranked;
  }, [filteredOrders, products]);

  const recentOrders = useMemo(
    () =>
      [...filteredOrders]
        .sort((a, b) => b.orderedAt.localeCompare(a.orderedAt))
        .slice(0, 6),
    [filteredOrders]
  );

  // Curved thick white arc geometry mirroring Left reference screen
  const arcRadius = 56;
  const arcCircumference = 2 * Math.PI * arcRadius;
  const arcSpan = arcCircumference * 0.68;
  const arcDash = Math.max(10, (metrics.progressPct / 100) * arcSpan);
  const channelTotal = Math.max(1, metrics.dineIn + metrics.takeaway + metrics.delivery);

  if (dataLoading) {
    return (
      <div className="space-y-6">
        <div className="h-44 animate-pulse rounded-[28px] bg-[#7E75E6]/40" />
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-40 animate-pulse rounded-[22px] bg-white" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* === 1. LAVENDER HEADER ZONE + #7E75E6 CURVED-GAUGE HERO CARD (mirrors Left Reference Screen) === */}
      <section className="rounded-[30px] bg-[#7E75E6] p-6 text-white shadow-dock sm:p-7">
        <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-12">
          {/* Left Curved White Arc */}
          <div className="flex items-center gap-5 lg:col-span-6">
            <div className="relative flex h-36 w-36 shrink-0 items-center justify-center">
              <svg viewBox="0 0 140 140" className="h-full w-full -rotate-[215deg]">
                <circle
                  cx="70"
                  cy="70"
                  r={arcRadius}
                  fill="none"
                  stroke="rgba(255,255,255,0.26)"
                  strokeWidth="12"
                  strokeDasharray={`${arcSpan} ${arcCircumference}`}
                  strokeLinecap="round"
                />
                <circle
                  cx="70"
                  cy="70"
                  r={arcRadius}
                  fill="none"
                  stroke="#FFFFFF"
                  strokeWidth="12"
                  strokeDasharray={`${arcDash} ${arcCircumference}`}
                  strokeLinecap="round"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="font-mono text-2xl font-extrabold tracking-tight tabular-nums">
                  {metrics.totalOrders}
                </span>
                <span className="mt-0.5 inline-flex items-center gap-1 text-[10px] font-semibold text-[#FDEED4]">
                  <Flame className="h-3 w-3 text-[#F9C66B]" />
                  {metrics.progressPct}% goal
                </span>
              </div>
            </div>

            <div className="min-w-0">
              <p className="text-xs font-medium text-white/80">
                Paid Sales ({range === '7d' ? 'Last 7 days' : range === '30d' ? 'Last 30 days' : range})
                {language === 'ur' && ' · فروخت'}
              </p>
              <p className="mt-1 font-mono text-3xl font-extrabold tracking-tight tabular-nums sm:text-4xl">
                {formatCurrency(metrics.totalSales, currency)}
              </p>
              <p className="mt-1.5 inline-flex items-center gap-1.5 text-xs text-white/85 tabular-nums">
                <Flame className="h-3.5 w-3.5 text-[#F9C66B]" />
                {formatCurrency(metrics.remaining, currency)} left to target
              </p>
            </div>
          </div>

          {/* Right 3 Pastel Progress Bars matching Proteins / Carbs / Fat */}
          <div className="space-y-3.5 lg:col-span-6">
            {[
              { label: 'Dine-in', value: metrics.dineIn, color: '#F7A9C4' },
              { label: 'Takeaway', value: metrics.takeaway, color: '#B4E9A4' },
              { label: 'Delivery', value: metrics.delivery, color: '#F8B878' },
            ].map((bar) => (
              <div key={bar.label} className="grid grid-cols-12 items-center gap-3 text-xs">
                <span className="col-span-3 font-medium text-white/90">{bar.label}</span>
                <div className="col-span-6 h-2 overflow-hidden rounded-full bg-white/25">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${Math.max(4, Math.round((bar.value / channelTotal) * 100))}%`,
                      backgroundColor: bar.color,
                    }}
                  />
                </div>
                <span className="col-span-3 text-right font-mono font-bold tabular-nums text-white">
                  {bar.value}
                  <span className="font-normal text-white/70">/{metrics.totalOrders}</span>
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* === 2. WHITE ROUNDED CONTENT SHEET (mirrors "My Journal" white sheet rising below violet hero) === */}
      <div className="rounded-[32px] bg-white p-5 shadow-soft sm:p-7 space-y-7">
        {/* Sheet Header + Filter Button */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-xl font-extrabold text-[#1B1B2F] sm:text-2xl">
              Restaurant Journal
              {language === 'ur' && <span className="ml-2 text-base font-semibold text-[#7E75E6]">· روزنامچہ</span>}
            </h1>
            <p className="text-xs text-[#5F627A]">
              {activeRestaurant?.name} · {metrics.completedCount} completed · {metrics.pendingCount} in queue
              {activeRestaurant?.isDemo ? ' · Sample data active' : ''}
            </p>
          </div>

          <div className="flex items-center gap-2">
            {isSuperAdmin && activeRestaurant?.isDemo && (
              <button
                type="button"
                onClick={resetDemoData}
                disabled={seeding}
                className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[#F5F4FC] px-3.5 text-xs font-bold text-[#1B1B2F] hover:bg-[#DCD8FC] disabled:opacity-60"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                {seeding ? 'Resetting...' : 'Reset Demo'}
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowFilters((s) => !s)}
              aria-label="Toggle date filters"
              className={`flex h-10 w-10 items-center justify-center rounded-full transition-colors ${
                showFilters ? 'bg-[#DCD8FC] text-[#4E46C6]' : 'bg-[#F5F4FC] text-[#1B1B2F] hover:bg-[#EAE7FD]'
              }`}
            >
              <SlidersHorizontal className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Interactive Range Pills */}
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              ['today', 'Today'],
              ['yesterday', 'Yesterday'],
              ['7d', 'Last 7 days'],
              ['30d', 'Last 30 days'],
              ['custom', 'Custom range'],
            ] as [RangeKey, string][]
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setRange(k)}
              className={`rounded-full px-4 py-1.5 text-xs font-bold transition-colors whitespace-nowrap ${
                range === k
                  ? 'bg-[#7E75E6] text-white'
                  : 'bg-[#F5F4FC] text-[#5F627A] hover:bg-[#EAE7FD] hover:text-[#1B1B2F]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {range === 'custom' && (
          <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-[#F5F4FC] px-4 py-3 text-xs">
            <label className="flex items-center gap-2 font-semibold text-[#5F627A]">
              From
              <input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="rounded-xl border border-[#EAE9F4] bg-white px-2.5 py-1.5 text-[#1B1B2F]"
              />
            </label>
            <label className="flex items-center gap-2 font-semibold text-[#5F627A]">
              To
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="rounded-xl border border-[#EAE9F4] bg-white px-2.5 py-1.5 text-[#1B1B2F]"
              />
            </label>
          </div>
        )}

        {/* === 2x2 / 4-col Photo Overlay Tiles + Iconic Tangerine Botanical Card === */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {popularProducts.map(({ product, qty, revenue }, idx) => (
            <button
              key={product.id}
              type="button"
              onClick={() => setInspectDish(product)}
              className="group relative aspect-[4/3] overflow-hidden rounded-[24px] bg-[#ECEBFF] text-center shadow-soft transition-transform hover:-translate-y-0.5"
            >
              <FoodImage
                src={product.imageUrl}
                alt={product.name}
                className="h-full w-full transition-transform duration-300 group-hover:scale-105"
                fallbackLabel={product.name}
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/30 to-black/15" />

              {/* Top-left tiny pastel circular badge matching sun/meal icon in reference */}
              <span
                className={`absolute left-3 top-3 flex h-8 w-8 items-center justify-center rounded-full text-[#1B1B2F] ${
                  idx === 0 ? 'bg-[#F8DF7B]' : idx === 1 ? 'bg-[#C8F3B9]' : 'bg-[#DCD8FC]'
                }`}
              >
                <Utensils className="h-3.5 w-3.5" />
              </span>

              {/* Center dish title + pure white price/kcal pill */}
              <div className="absolute inset-x-3 top-1/2 -translate-y-1/2 flex flex-col items-center">
                <p className="font-display text-base font-extrabold leading-tight text-white drop-shadow-xs line-clamp-2">
                  {product.name}
                </p>
                <span className="mt-2.5 inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 text-xs font-extrabold text-[#1B1B2F] shadow-sm tabular-nums">
                  <Flame className="h-3.5 w-3.5 text-[#E87A2A]" />
                  {qty > 0 ? formatCurrency(revenue, currency) : formatCurrency(product.price, currency)}
                </span>
              </div>

              {/* Bottom-left translucent green count pill & bottom-right 3-dot icon */}
              <span className="absolute bottom-3 left-3 inline-flex items-center gap-1 rounded-full bg-[#3A6332]/80 px-2.5 py-0.5 font-mono text-[11px] font-bold text-white backdrop-blur-xs tabular-nums">
                × {qty || 0}
              </span>
              <span className="absolute bottom-3 right-3 flex h-7 w-7 items-center justify-center rounded-full bg-white/25 text-white backdrop-blur-xs">
                <MoreVertical className="h-3.5 w-3.5" />
              </span>
            </button>
          ))}

          {/* Signature Solid Warm Tangerine Botanical Card matching "Olive Garden" tile */}
          <button
            type="button"
            onClick={() => onNavigate('pos')}
            className="group relative aspect-[4/3] overflow-hidden rounded-[24px] bg-[#E87A2A] p-4 text-center shadow-soft transition-transform hover:-translate-y-0.5"
          >
            <svg
              viewBox="0 0 220 165"
              className="pointer-events-none absolute inset-0 h-full w-full opacity-25"
              aria-hidden="true"
            >
              <path d="M-12 45 C35 12, 72 36, 58 88 C22 94, -8 76, -12 45Z" fill="#B74E0B" />
              <path d="M165 -14 C215 18, 228 65, 185 98 C144 76, 138 22, 165 -14Z" fill="#B74E0B" />
              <path d="M115 170 C138 118, 192 112, 222 152 C192 182, 138 188, 115 170Z" fill="#B74E0B" />
              <circle cx="34" cy="142" r="26" fill="#F2944A" />
            </svg>
            <span className="absolute left-3 top-3 flex h-8 w-8 items-center justify-center rounded-full bg-[#F8DF7B] text-[#1B1B2F]">
              <Sparkles className="h-3.5 w-3.5" />
            </span>
            <div className="relative flex h-full flex-col items-center justify-center">
              <p className="font-display text-lg font-extrabold text-white">Avg Ticket</p>
              <span className="mt-2.5 inline-flex items-center gap-1 rounded-full bg-white px-3.5 py-1 text-xs font-extrabold text-[#1B1B2F] shadow-sm tabular-nums">
                <Flame className="h-3.5 w-3.5 text-[#E87A2A]" />
                {formatCurrency(metrics.avgOrder, currency)}
              </span>
            </div>
            <span className="absolute bottom-3 left-3 inline-flex items-center gap-1 rounded-full bg-[#8D410E]/75 px-2.5 py-0.5 font-mono text-[11px] font-bold text-white tabular-nums">
              {metrics.totalOrders} orders
            </span>
            <span className="absolute bottom-3 right-3 flex h-7 w-7 items-center justify-center rounded-full bg-white/25 text-white">
              <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </button>
        </div>

        {/* === 3 Pastel Ring Summary Cards (directly echoing middle screen Protein / Carbs / Fat rings) === */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          {[
            {
              label: 'Dine-in Share',
              sub: `${metrics.dineIn} orders`,
              pct: Math.round((metrics.dineIn / channelTotal) * 100),
              bg: 'bg-[#FAEBF2]',
              stroke: '#E86B9D',
              text: 'text-[#B83268]',
              action: () => onNavigate('orders'),
            },
            {
              label: 'Takeaway Share',
              sub: `${metrics.takeaway} orders`,
              pct: Math.round((metrics.takeaway / channelTotal) * 100),
              bg: 'bg-[#ECF8EC]',
              stroke: '#68D258',
              text: 'text-[#1F7A3E]',
              action: () => onNavigate('orders'),
            },
            {
              label: 'Delivery Share',
              sub: `${metrics.delivery} orders`,
              pct: Math.round((metrics.delivery / channelTotal) * 100),
              bg: 'bg-[#FEF0E3]',
              stroke: '#F08A2E',
              text: 'text-[#C25713]',
              action: () => onNavigate('orders'),
            },
          ].map((card) => (
            <button
              key={card.label}
              type="button"
              onClick={card.action}
              className={`flex items-center gap-4 rounded-[26px] ${card.bg} p-5 text-left transition-transform hover:-translate-y-0.5`}
            >
              <div className="relative h-16 w-16 shrink-0">
                <svg viewBox="0 0 60 60" className="h-full w-full -rotate-90">
                  <circle cx="30" cy="30" r="24" fill="none" stroke="#FFFFFF" strokeWidth="5.5" />
                  <circle
                    cx="30"
                    cy="30"
                    r="24"
                    fill="none"
                    stroke={card.stroke}
                    strokeWidth="5.5"
                    strokeDasharray={`${(card.pct / 100) * 150.8} 150.8`}
                    strokeLinecap="round"
                  />
                </svg>
                <span className="absolute inset-0 flex items-center justify-center font-mono text-xs font-extrabold text-[#1B1B2F] tabular-nums">
                  {card.pct}%
                </span>
              </div>
              <div>
                <p className="font-display text-sm font-extrabold text-[#1B1B2F]">{card.label}</p>
                <p className={`mt-0.5 text-xs font-semibold ${card.text} tabular-nums`}>{card.sub}</p>
              </div>
            </button>
          ))}
        </div>

        {/* === Sales Trend Chart & Low Stock Watch === */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="rounded-[24px] bg-[#F5F4FC] p-5 lg:col-span-8">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="font-display text-base font-extrabold text-[#1B1B2F]">Daily Sales Trend</h2>
                <p className="text-xs text-[#5F627A]">Live order totals from Firestore ({currency})</p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('reports')}
                className="text-xs font-bold text-[#7E75E6] hover:underline"
              >
                Full Report
              </button>
            </div>
            {salesSeries.length === 0 ? (
              <div className="flex h-52 flex-col items-center justify-center text-sm text-[#5F627A]">
                <ShoppingBag className="mb-2 h-6 w-6 opacity-40" />
                No sales recorded for this range.
              </div>
            ) : (
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={salesSeries} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                    <defs>
                      <linearGradient id="refSalesFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#7E75E6" stopOpacity={0.3} />
                        <stop offset="95%" stopColor="#7E75E6" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E3E1F5" vertical={false} />
                    <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#5F627A' }} axisLine={false} tickLine={false} />
                    <YAxis
                      tick={{ fontSize: 11, fill: '#5F627A' }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) => `${Math.round(v / 1000)}k`}
                    />
                    <Tooltip
                      formatter={(val: unknown) => [formatCurrency(Number(val), currency), 'Sales']}
                      contentStyle={{ borderRadius: '16px', border: 'none', boxShadow: '0 8px 24px rgba(84,72,184,0.14)', fontSize: '12px' }}
                    />
                    <Area type="monotone" dataKey="sales" stroke="#7E75E6" strokeWidth={3} fill="url(#refSalesFill)" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          <div className="rounded-[24px] bg-[#FEF0E3]/65 p-5 lg:col-span-4 flex flex-col justify-between">
            <div>
              <div className="mb-3 flex items-center justify-between">
                <h2 className="font-display text-base font-extrabold text-[#1B1B2F]">Low Stock</h2>
                <PackageOpen className="h-4 w-4 text-[#E87A2A]" />
              </div>
              {metrics.lowStock.length === 0 ? (
                <div className="rounded-2xl bg-[#ECF8EC] p-4 text-center text-xs font-bold text-[#1F7A3E]">
                  All ingredients are well stocked.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {metrics.lowStock.slice(0, 4).map((ing) => (
                    <div key={ing.id} className="flex items-center justify-between rounded-2xl bg-white px-3.5 py-2.5">
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-[#1B1B2F]">{ing.name}</p>
                        <p className="text-[11px] text-[#5F627A]">Min {ing.lowStockThreshold} {ing.unit}</p>
                      </div>
                      <span className="font-mono text-xs font-extrabold text-[#B42318] tabular-nums shrink-0">
                        {ing.currentStock} {ing.unit}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => onNavigate('inventory')}
              className="mt-4 min-h-[40px] w-full rounded-full bg-white text-xs font-bold text-[#1B1B2F] hover:bg-[#FDEED4]"
            >
              Manage Inventory
            </button>
          </div>
        </div>

        {/* === Recent Transactions Table === */}
        <div>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-display text-base font-extrabold text-[#1B1B2F]">Recent Orders</h2>
            <button
              type="button"
              onClick={() => onNavigate('orders')}
              className="text-xs font-bold text-[#7E75E6] hover:underline"
            >
              See all
            </button>
          </div>
          {recentOrders.length === 0 ? (
            <div className="rounded-2xl bg-[#F5F4FC] px-6 py-10 text-center text-sm text-[#5F627A]">
              No orders in this date range. Tap the pink + button to ring up an order.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-[24px] bg-[#F5F4FC] p-2">
              <table className="w-full text-left text-sm">
                <thead className="text-[11px] font-bold text-[#5F627A]">
                  <tr>
                    <th className="px-4 py-2.5">Order</th>
                    <th className="px-4 py-2.5">Guest / Table</th>
                    <th className="px-4 py-2.5">Channel</th>
                    <th className="px-4 py-2.5">Status</th>
                    <th className="px-4 py-2.5">Time</th>
                    <th className="px-4 py-2.5 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EAE9F4]">
                  {recentOrders.map((o) => (
                    <tr key={o.id} className="hover:bg-white/75 transition-colors">
                      <td className="px-4 py-3 font-mono text-xs font-extrabold text-[#1B1B2F] tabular-nums">
                        {o.orderNumber}
                      </td>
                      <td className="px-4 py-3 text-xs font-semibold text-[#1B1B2F]">
                        {o.customerName || 'Walk-in'}
                        {o.tableCode && <span className="ml-1 text-[#5F627A]">· {o.tableCode}</span>}
                      </td>
                      <td className="px-4 py-3 text-xs capitalize text-[#5F627A]">
                        {o.orderType.replace('_', ' ')}
                      </td>
                      <td className="px-4 py-3">
                        <span className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold ${getStatusBadgeClass(o.status)}`}>
                          {getStatusLabel(o.status)}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs text-[#5F627A] tabular-nums">
                        {formatShortDate(o.orderedAt)} · {formatTime(o.orderedAt)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs font-extrabold text-[#1B1B2F] tabular-nums">
                        {formatCurrency(o.total, currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Reference-matched Dish Detail Modal */}
      <DishDetailModal
        product={inspectDish}
        currency={currency}
        onClose={() => setInspectDish(null)}
        primaryActionLabel="Ring Up in POS"
        onPrimaryAction={() => {
          setInspectDish(null);
          onNavigate('pos');
        }}
      />
    </div>
  );
};
