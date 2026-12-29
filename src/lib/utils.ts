import type { Order, OrderStatus, UserRole } from '../types/restaurant';

export function formatCurrency(amount: number, currency = 'PKR'): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  if (currency === 'PKR') {
    return `Rs ${Math.round(safe).toLocaleString('en-PK')}`;
  }
  return `${currency} ${safe.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  const ts = Date.now().toString(36);
  return `${prefix}-${ts}-${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

export function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export function daysAgoIso(daysAgo: number, hourOffset = 13): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(hourOffset, (daysAgo * 17) % 55, 0, 0);
  return d.toISOString();
}

export function formatShortDate(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
  } catch {
    return iso;
  }
}

export function formatTime(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

export function elapsedMinutes(iso: string): number {
  const ms = Date.now() - new Date(iso).getTime();
  return Math.max(0, Math.floor(ms / 60000));
}

export function getStatusLabel(status: OrderStatus): string {
  const map: Record<OrderStatus, string> = {
    pending: 'Pending',
    confirmed: 'Confirmed',
    preparing: 'Preparing',
    ready: 'Ready',
    out_for_delivery: 'Out for delivery',
    completed: 'Completed',
    cancelled: 'Cancelled',
  };
  return map[status] ?? status;
}

export function getStatusBadgeClass(status: OrderStatus): string {
  switch (status) {
    case 'pending':
      return 'bg-[#FEF7E0] text-[#9C6500]';
    case 'confirmed':
      return 'bg-[#EAE7FD] text-[#4E46C6]';
    case 'preparing':
      return 'bg-[#FFF1E6] text-[#C25713]';
    case 'ready':
      return 'bg-[#E9F7EC] text-[#1F7A3E]';
    case 'out_for_delivery':
      return 'bg-[#FCEEF4] text-[#B83268]';
    case 'completed':
      return 'bg-[#E9F7EC] text-[#166534]';
    case 'cancelled':
      return 'bg-[#FDECEC] text-[#B42318]';
    default:
      return 'bg-slate-100 text-slate-700';
  }
}

export function getRoleLabel(role: UserRole): string {
  const labels: Record<UserRole, string> = {
    super_admin: 'Platform Super Admin',
    owner: 'Restaurant Owner',
    manager: 'Restaurant Manager',
    cashier: 'Cashier',
    kitchen: 'Kitchen Staff',
  };
  return labels[role] ?? role;
}

export function buildWhatsAppLink(phone: string, message: string): string {
  const clean = phone.replace(/[^\d]/g, '');
  const normalized = clean.startsWith('0') ? `92${clean.slice(1)}` : clean;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}

export function formatOrderWhatsAppMessage(order: Order, restaurantName: string, currency = 'PKR'): string {
  const lines = [
    `*${restaurantName}* — Order ${order.orderNumber}`,
    `Type: ${order.orderType.replace('_', ' ')}${order.tableCode ? ` (Table ${order.tableCode})` : ''}`,
    `Status: ${getStatusLabel(order.status)}`,
    '---',
    ...order.items.map(
      (item) =>
        `${item.qty}x ${item.productName}${item.variantName ? ` (${item.variantName})` : ''} — ${formatCurrency(item.lineTotal, currency)}`
    ),
    '---',
    `Subtotal: ${formatCurrency(order.subtotal, currency)}`,
    ...(order.discountAmount ? [`Discount: -${formatCurrency(order.discountAmount, currency)}`] : []),
    `Tax: ${formatCurrency(order.taxAmount, currency)}`,
    `*Total: ${formatCurrency(order.total, currency)}*`,
  ];
  return lines.join('\n');
}

export function exportToCsv(filename: string, headers: string[], rows: (string | number | boolean | null | undefined)[][]) {
  const escape = (val: string | number | boolean | null | undefined) => {
    const str = String(val ?? '');
    if (/[",\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csv = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function calculateOrderTotals(
  items: { unitPrice: number; variantDelta?: number; addons?: { price: number }[]; qty: number }[],
  discountAmount: number,
  taxRate: number
) {
  const subtotal = items.reduce((sum, item) => {
    const addonSum = (item.addons || []).reduce((a, b) => a + b.price, 0);
    const lineUnit = Math.max(0, item.unitPrice + (item.variantDelta || 0) + addonSum);
    return sum + lineUnit * Math.max(0, item.qty);
  }, 0);
  const safeDiscount = Math.min(Math.max(0, discountAmount), subtotal);
  const taxable = Math.max(0, subtotal - safeDiscount);
  const taxAmount = Math.round((taxable * Math.max(0, taxRate)) / 100);
  const total = Math.round(taxable + taxAmount);
  return { subtotal: Math.round(subtotal), discountAmount: Math.round(safeDiscount), taxAmount, total };
}

export function parseTimeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map((n) => parseInt(n, 10));
  if (Number.isNaN(h) || Number.isNaN(m)) return 0;
  return h * 60 + m;
}

export function reservationsOverlap(
  aSlot: string,
  aDurationMin: number,
  bSlot: string,
  bDurationMin: number
): boolean {
  const aStart = parseTimeToMinutes(aSlot);
  const aEnd = aStart + aDurationMin;
  const bStart = parseTimeToMinutes(bSlot);
  const bEnd = bStart + bDurationMin;
  return aStart < bEnd && bStart < aEnd;
}
