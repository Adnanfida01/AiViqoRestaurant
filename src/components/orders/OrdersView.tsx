import React, { useMemo, useState } from 'react';
import { MessageCircle, Search } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { updateOrderStatus } from '../../lib/restaurantService';
import {
  buildWhatsAppLink,
  formatCurrency,
  formatOrderWhatsAppMessage,
  formatShortDate,
  formatTime,
  getStatusBadgeClass,
  getStatusLabel,
} from '../../lib/utils';
import {
  ALLOWED_ORDER_TRANSITIONS,
  type Order,
  type OrderStatus,
  type PaymentMethod,
} from '../../types/restaurant';
import { Modal } from '../ui/Modal';

export const OrdersView: React.FC = () => {
  const {
    activeRestaurant,
    orders,
    products,
    ingredients,
    firebaseUser,
    profile,
    activeRole,
    toast,
  } = useApp();

  const [statusFilter, setStatusFilter] = useState<'all' | OrderStatus>('all');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<Order | null>(null);
  const [busy, setBusy] = useState(false);

  const currency = activeRestaurant?.currency || 'PKR';
  const canManagePayment = ['super_admin', 'owner', 'manager', 'cashier'].includes(activeRole);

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
    paymentMethod?: PaymentMethod
  ) => {
    if (!activeRestaurant || !firebaseUser) return;
    setBusy(true);
    try {
      await updateOrderStatus({
        restaurantId: activeRestaurant.id,
        order,
        nextStatus,
        paymentStatus: markPaid ? 'paid' : undefined,
        paymentMethod,
        actorUid: firebaseUser.uid,
        actorName: profile?.displayName || firebaseUser.displayName || 'Staff',
        products,
        ingredients,
        earnPer100: activeRestaurant.loyaltyEarnPer100 ?? 5,
      });
      toast(`Order ${order.orderNumber} updated to ${getStatusLabel(nextStatus)}.`, 'success');
    } catch (err) {
      console.error(err);
      toast('Could not update order status.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-[#1A1A2E]">
            Order Management
          </h1>
          <p className="text-xs text-[#5D6078]">
            Enforced status workflow · Cancelled orders trigger auditable inventory reversals
          </p>
        </div>
        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5D6078]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Order #, guest, table..."
            className="min-h-[40px] w-full rounded-2xl border border-[#E7E7F2] bg-white pl-10 pr-4 text-xs"
          />
        </div>
      </div>

      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {(
          ['all', 'pending', 'confirmed', 'preparing', 'ready', 'out_for_delivery', 'completed', 'cancelled'] as const
        ).map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setStatusFilter(st)}
            className={`shrink-0 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              statusFilter === st
                ? 'bg-[#EAE7FD] text-[#4E46C6]'
                : 'border border-[#E7E7F2] bg-white text-[#5D6078] hover:text-[#1A1A2E]'
            }`}
          >
            {st === 'all' ? 'All' : getStatusLabel(st)}
          </button>
        ))}
      </div>

      <div className="overflow-hidden rounded-3xl border border-[#E7E7F2] bg-white">
        {filtered.length === 0 ? (
          <div className="p-12 text-center text-sm text-[#5D6078]">No matching orders found.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F6F6FB] text-xs font-semibold text-[#5D6078]">
                <tr>
                  <th className="px-6 py-3">Order</th>
                  <th className="px-4 py-3">Source</th>
                  <th className="px-4 py-3">Guest / Table</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Payment</th>
                  <th className="px-4 py-3">Created</th>
                  <th className="px-6 py-3 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFEFF7]">
                {filtered.map((o) => (
                  <tr
                    key={o.id}
                    onClick={() => setSelected(o)}
                    className="cursor-pointer transition-colors hover:bg-[#F6F6FB]"
                  >
                    <td className="px-6 py-3.5 font-mono font-semibold text-[#1A1A2E] tabular-nums">
                      {o.orderNumber}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-[#5D6078]">
                      {o.source === 'qr_menu' ? 'QR Menu' : 'POS'} · {o.orderType.replace('_', ' ')}
                    </td>
                    <td className="px-4 py-3.5 text-[#1A1A2E]">
                      {o.customerName || 'Walk-in'}
                      {o.tableCode && <span className="ml-1 text-xs text-[#5D6078]">({o.tableCode})</span>}
                    </td>
                    <td className="px-4 py-3.5">
                      <span className={`inline-block rounded-lg px-2.5 py-1 text-xs font-semibold ${getStatusBadgeClass(o.status)}`}>
                        {getStatusLabel(o.status)}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-xs font-medium capitalize text-[#5D6078]">
                      {o.paymentStatus}
                      {o.paymentMethod ? ` · ${o.paymentMethod}` : ''}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-[#5D6078] tabular-nums">
                      {formatShortDate(o.orderedAt)} · {formatTime(o.orderedAt)}
                    </td>
                    <td className="px-6 py-3.5 text-right font-mono font-bold text-[#1A1A2E] tabular-nums">
                      {formatCurrency(o.total, currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal
        open={Boolean(liveSelected)}
        onClose={() => setSelected(null)}
        title={`Order ${liveSelected?.orderNumber || ''}`}
        subtitle={`${liveSelected?.orderType.replace('_', ' ')} · ${liveSelected?.source === 'qr_menu' ? 'Digital QR Menu' : 'Point of Sale'}`}
      >
        {liveSelected && activeRestaurant && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#F6F6FB] p-4">
              <div>
                <p className="text-sm font-bold text-[#1A1A2E]">
                  {liveSelected.customerName || 'Walk-in Guest'}
                  {liveSelected.tableCode ? ` · Table ${liveSelected.tableCode}` : ''}
                </p>
                <p className="text-xs text-[#5D6078]">
                  {liveSelected.customerPhone || 'No phone provided'}
                  {liveSelected.customerAddress ? ` · ${liveSelected.customerAddress}` : ''}
                </p>
              </div>
              <span className={`rounded-lg px-3 py-1 text-xs font-semibold ${getStatusBadgeClass(liveSelected.status)}`}>
                {getStatusLabel(liveSelected.status)}
              </span>
            </div>

            <div className="divide-y divide-[#EFEFF7]">
              {liveSelected.items.map((item, idx) => (
                <div key={idx} className="flex items-start justify-between py-2.5 text-xs">
                  <div>
                    <p className="font-bold text-[#1A1A2E]">
                      {item.qty}x {item.productName}
                    </p>
                    {item.variantName && <p className="text-[#5D6078]">{item.variantName}</p>}
                    {item.addons?.length ? (
                      <p className="text-[#5D6078]">{item.addons.map((a) => `+${a.name}`).join(', ')}</p>
                    ) : null}
                    {item.notes && <p className="italic text-[#C25713]">{item.notes}</p>}
                  </div>
                  <span className="font-mono font-semibold tabular-nums text-[#1A1A2E]">
                    {formatCurrency(item.lineTotal, currency)}
                  </span>
                </div>
              ))}
            </div>

            <div className="rounded-2xl bg-[#FAFAFD] p-3.5 text-xs space-y-1">
              <div className="flex justify-between text-[#5D6078]">
                <span>Subtotal</span>
                <span className="font-mono tabular-nums">{formatCurrency(liveSelected.subtotal, currency)}</span>
              </div>
              {(liveSelected.discountAmount || 0) > 0 && (
                <div className="flex justify-between text-[#1F7A3E]">
                  <span>Discount</span>
                  <span className="font-mono tabular-nums">-{formatCurrency(liveSelected.discountAmount || 0, currency)}</span>
                </div>
              )}
              <div className="flex justify-between text-[#5D6078]">
                <span>Tax ({liveSelected.taxRate ?? 0}%)</span>
                <span className="font-mono tabular-nums">{formatCurrency(liveSelected.taxAmount, currency)}</span>
              </div>
              <div className="flex justify-between border-t border-[#E7E7F2] pt-2 text-sm font-bold text-[#1A1A2E]">
                <span>Total ({liveSelected.paymentStatus})</span>
                <span className="font-mono tabular-nums">{formatCurrency(liveSelected.total, currency)}</span>
              </div>
            </div>

            {/* Allowed Status Transitions */}
            {ALLOWED_ORDER_TRANSITIONS[liveSelected.status].length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-bold text-[#1A1A2E]">Advance Order</p>
                <div className="flex flex-wrap gap-2">
                  {ALLOWED_ORDER_TRANSITIONS[liveSelected.status].map((nextSt) => (
                    <button
                      key={nextSt}
                      type="button"
                      disabled={busy}
                      onClick={() => transition(liveSelected, nextSt)}
                      className={`min-h-[40px] rounded-xl px-4 text-xs font-bold transition-colors disabled:opacity-50 ${
                        nextSt === 'cancelled'
                          ? 'border border-[#F5C6C6] bg-[#FDECEC] text-[#B42318] hover:bg-[#FADADA]'
                          : 'bg-[#6E64E6] text-white hover:bg-[#5A50D4]'
                      }`}
                    >
                      Mark {getStatusLabel(nextSt)}
                    </button>
                  ))}
                  {canManagePayment && liveSelected.paymentStatus !== 'paid' && liveSelected.status !== 'cancelled' && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => transition(liveSelected, liveSelected.status, true, liveSelected.paymentMethod || 'cash')}
                      className="min-h-[40px] rounded-xl bg-[#1F7A3E] px-4 text-xs font-bold text-white hover:bg-[#166534]"
                    >
                      Record Paid
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Activity History */}
            {liveSelected.history && liveSelected.history.length > 0 && (
              <div className="space-y-1.5 border-t border-[#EFEFF7] pt-3">
                <p className="text-xs font-bold text-[#1A1A2E]">Activity History</p>
                {liveSelected.history.map((h, i) => (
                  <p key={i} className="text-xs text-[#5D6078]">
                    <span className="font-semibold text-[#1A1A2E]">{getStatusLabel(h.status)}</span>
                    {' · '}
                    {h.actor}
                    {' · '}
                    {formatTime(h.at)}
                    {h.note ? ` — ${h.note}` : ''}
                  </p>
                ))}
              </div>
            )}

            {liveSelected.customerPhone && (
              <a
                href={buildWhatsAppLink(
                  liveSelected.customerPhone,
                  formatOrderWhatsAppMessage(liveSelected, activeRestaurant.name, currency)
                )}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl bg-[#E9F7EC] text-xs font-bold text-[#1F7A3E] hover:bg-[#D5F0DC]"
              >
                <MessageCircle className="h-4 w-4" />
                Contact Customer on WhatsApp
              </a>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
};
