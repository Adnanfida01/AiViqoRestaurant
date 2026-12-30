import type {
  DeliverySettings,
  DeliveryStatus,
  DriverAvailability,
  MenuProduct,
  Order,
  OrderStatus,
  OrderType,
  PaymentMethod,
  PaymentStatus,
  RestaurantMember,
  UserRole,
} from '../types/restaurant';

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

export function getDeliveryStatusLabel(status?: DeliveryStatus): string {
  if (!status) return 'Not Assigned';
  const map: Record<DeliveryStatus, string> = {
    awaiting_assignment: 'Awaiting Rider',
    assigned: 'Assigned',
    picked_up: 'Picked Up',
    out_for_delivery: 'Out for Delivery',
    delivered: 'Delivered',
    failed_delivery: 'Failed Delivery',
    cancelled: 'Cancelled',
  };
  return map[status] ?? status;
}

export function getDeliveryStatusBadgeClass(status?: DeliveryStatus): string {
  switch (status) {
    case 'awaiting_assignment':
      return 'bg-[#FEF7E0] text-[#9C6500]';
    case 'assigned':
      return 'bg-[#EAE7FD] text-[#4E46C6]';
    case 'picked_up':
      return 'bg-[#E0F2FE] text-[#0369A1]';
    case 'out_for_delivery':
      return 'bg-[#FCEEF4] text-[#B83268]';
    case 'delivered':
      return 'bg-[#E9F7EC] text-[#166534]';
    case 'failed_delivery':
    case 'cancelled':
      return 'bg-[#FDECEC] text-[#B42318]';
    default:
      return 'bg-slate-100 text-slate-700';
  }
}

export function getOrderDisplayLabel(order: Pick<Order, 'status' | 'orderType' | 'deliveryStatus' | 'deliveryStaffUid' | 'rejectedReason'>): string {
  if (order.status === 'cancelled') {
    return order.rejectedReason ? 'Rejected' : 'Cancelled';
  }
  if (order.status === 'completed') {
    return order.orderType === 'delivery' ? 'Delivered' : 'Completed';
  }
  if (order.orderType === 'delivery') {
    if (order.deliveryStatus === 'out_for_delivery' || order.status === 'out_for_delivery') {
      return 'Out for Delivery';
    }
    if (order.deliveryStatus === 'picked_up') return 'Picked Up';
    if (order.deliveryStatus === 'failed_delivery') return 'Failed Delivery';
    if (order.status === 'ready') {
      return order.deliveryStaffUid ? 'Driver Assigned' : 'Ready for Pickup';
    }
    if (order.status === 'preparing') return 'Preparing';
    if (order.status === 'confirmed') {
      return order.deliveryStaffUid ? 'Driver Assigned' : 'Awaiting Driver';
    }
    return 'New';
  }
  if (order.status === 'pending') return 'New';
  if (order.status === 'confirmed') return 'Accepted';
  if (order.status === 'preparing') return 'Preparing';
  if (order.status === 'ready') return 'Ready for Pickup';
  return getStatusLabel(order.status);
}

export function isActiveDeliveryOrder(order: Order): boolean {
  return (
    order.orderType === 'delivery' &&
    order.status !== 'completed' &&
    order.status !== 'cancelled' &&
    order.deliveryStatus !== 'delivered' &&
    order.deliveryStatus !== 'cancelled' &&
    order.deliveryStatus !== 'failed_delivery'
  );
}

export function computeDriverAvailability(
  member: Pick<RestaurantMember, 'uid' | 'status' | 'availabilityStatus'>,
  orders: Order[]
): { status: DriverAvailability; activeCount: number; completedCount: number } {
  const activeCount = orders.filter(
    (o) => isActiveDeliveryOrder(o) && o.deliveryStaffUid === member.uid
  ).length;
  const completedCount = orders.filter(
    (o) =>
      o.orderType === 'delivery' &&
      o.deliveryStaffUid === member.uid &&
      (o.status === 'completed' || o.deliveryStatus === 'delivered')
  ).length;

  if (member.status !== 'active' || member.availabilityStatus === 'offline') {
    return { status: 'offline', activeCount, completedCount };
  }
  if (activeCount > 0 || member.availabilityStatus === 'busy') {
    return { status: 'busy', activeCount, completedCount };
  }
  return { status: 'available', activeCount, completedCount };
}

export function getDriverAvailabilityLabel(status: DriverAvailability, isInactive = false): string {
  if (isInactive) return 'Inactive';
  switch (status) {
    case 'available':
      return 'Available';
    case 'busy':
      return 'Busy';
    case 'offline':
    default:
      return 'Offline';
  }
}

export function getDriverAvailabilityBadgeClass(status: DriverAvailability, isInactive = false): string {
  if (isInactive) return 'bg-slate-100 text-slate-600';
  switch (status) {
    case 'available':
      return 'bg-[#E9F7EC] text-[#166534]';
    case 'busy':
      return 'bg-[#FEF7E0] text-[#9C6500]';
    case 'offline':
    default:
      return 'bg-[#F2F1FA] text-[#5F627A]';
  }
}

export function getPaymentMethodLabel(method?: PaymentMethod): string {
  if (!method) return 'Not Selected';
  const map: Record<PaymentMethod, string> = {
    cash: 'Cash on Delivery',
    card: 'Debit / Credit Card',
    online: 'Online Payment',
    easypaisa: 'Easypaisa',
    jazzcash: 'JazzCash',
    bank: 'Bank Transfer',
    qr: 'QR Code Payment',
  };
  return map[method] ?? method;
}

export function isManualOnlinePaymentMethod(method?: PaymentMethod): boolean {
  return (
    method === 'easypaisa' ||
    method === 'jazzcash' ||
    method === 'bank' ||
    method === 'qr' ||
    method === 'online'
  );
}

export function getPaymentStatusLabel(status: PaymentStatus): string {
  const map: Record<PaymentStatus, string> = {
    unpaid: 'Unpaid',
    pending_payment: 'Pending Payment',
    payment_submitted: 'Payment Submitted',
    awaiting_verification: 'Awaiting Verification',
    paid: 'Paid',
    rejected: 'Rejected',
    failed: 'Failed',
    refunded: 'Refunded',
  };
  return map[status] ?? status;
}

export function getPaymentStatusBadgeClass(status: PaymentStatus): string {
  switch (status) {
    case 'paid':
      return 'bg-[#E9F7EC] text-[#166534]';
    case 'awaiting_verification':
    case 'payment_submitted':
      return 'bg-[#E0F2FE] text-[#0369A1]';
    case 'rejected':
    case 'failed':
      return 'bg-[#FDECEC] text-[#B42318]';
    case 'refunded':
      return 'bg-[#EAE7FD] text-[#4E46C6]';
    case 'pending_payment':
    case 'unpaid':
    default:
      return 'bg-[#FEF7E0] text-[#9C6500]';
  }
}

export function getOrderAmountDueLabel(order: Pick<Order, 'paymentMethod' | 'paymentStatus' | 'total'>, currency = 'PKR'): {
  label: string;
  tone: 'collect' | 'paid' | 'pending';
} {
  if (order.paymentStatus === 'paid') {
    return { label: 'Paid Online — Do Not Collect', tone: 'paid' };
  }
  if (order.paymentMethod === 'cash' || !order.paymentMethod) {
    return { label: `Collect Cash: ${formatCurrency(order.total, currency)}`, tone: 'collect' };
  }
  if (order.paymentMethod === 'card') {
    return { label: `Collect by Card POS: ${formatCurrency(order.total, currency)}`, tone: 'collect' };
  }
  if (order.paymentStatus === 'rejected') {
    return { label: `Payment Rejected — Collect ${formatCurrency(order.total, currency)} or Confirm`, tone: 'collect' };
  }
  return { label: `Awaiting Verification — Do Not Collect Cash`, tone: 'pending' };
}

export function getRoleLabel(role: UserRole): string {
  const labels: Record<UserRole, string> = {
    super_admin: 'Platform Super Admin',
    owner: 'Restaurant Owner',
    manager: 'Restaurant Manager',
    cashier: 'Cashier',
    kitchen: 'Kitchen Staff',
    waiter: 'Waiter / Server',
    inventory_manager: 'Inventory Manager',
    delivery: 'Delivery Rider',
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
    ...(order.deliveryFee ? [`Delivery Fee: ${formatCurrency(order.deliveryFee, currency)}`] : []),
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

export function calculateDeliveryFee(
  orderType: OrderType,
  subtotalAfterDiscount: number,
  settings?: DeliverySettings
): number {
  if (orderType !== 'delivery') return 0;
  if (!settings || settings.deliveryEnabled === false) return 0;
  const threshold = Math.max(0, Number(settings.freeDeliveryThreshold || 0));
  if (threshold > 0 && subtotalAfterDiscount >= threshold) return 0;
  return Math.max(0, Math.round(Number(settings.fixedFee || 0)));
}

export function calculateOrderEta(
  items: { productId: string; qty: number }[],
  productsCatalog: Pick<MenuProduct, 'id' | 'prepTimeMin'>[],
  orderType: OrderType,
  settings?: DeliverySettings
): { minMinutes: number; maxMinutes: number; label: string } {
  let maxItemPrep = 0;
  let totalItems = 0;
  for (const item of items) {
    const p = productsCatalog.find((x) => x.id === item.productId);
    const prep = Math.max(5, Number(p?.prepTimeMin || 15));
    if (prep > maxItemPrep) maxItemPrep = prep;
    totalItems += Math.max(1, item.qty);
  }
  const basePrep = maxItemPrep > 0 ? maxItemPrep : 15;
  const itemBuffer = totalItems > 4 ? Math.min(15, (totalItems - 4) * 2) : 0;
  const workloadBuffer = Math.max(0, Number(settings?.prepWorkloadBufferMin ?? 5));
  const prepMin = basePrep + workloadBuffer;
  const prepMax = basePrep + workloadBuffer + itemBuffer + 10;

  if (orderType === 'delivery') {
    const delMin = Math.max(10, Number(settings?.deliveryEtaMin ?? 20));
    const delMax = Math.max(delMin + 5, Number(settings?.deliveryEtaMax ?? 35));
    const minMinutes = Math.round(prepMin + delMin);
    const maxMinutes = Math.round(prepMax + delMax);
    return { minMinutes, maxMinutes, label: `${minMinutes}–${maxMinutes} min` };
  }

  return { minMinutes: Math.round(prepMin), maxMinutes: Math.round(prepMax), label: `${Math.round(prepMin)}–${Math.round(prepMax)} min` };
}

export function calculateOrderTotals(
  items: { unitPrice: number; variantDelta?: number; addons?: { price: number }[]; qty: number }[],
  discountAmount: number,
  taxRate: number,
  deliveryFee = 0
) {
  const subtotal = items.reduce((sum, item) => {
    const addonSum = (item.addons || []).reduce((a, b) => a + b.price, 0);
    const lineUnit = Math.max(0, item.unitPrice + (item.variantDelta || 0) + addonSum);
    return sum + lineUnit * Math.max(0, item.qty);
  }, 0);
  const safeDiscount = Math.min(Math.max(0, discountAmount), subtotal);
  const taxable = Math.max(0, subtotal - safeDiscount);
  const taxAmount = Math.round((taxable * Math.max(0, taxRate)) / 100);
  const safeDeliveryFee = Math.max(0, Math.round(deliveryFee));
  const total = Math.round(taxable + taxAmount + safeDeliveryFee);
  return {
    subtotal: Math.round(subtotal),
    discountAmount: Math.round(safeDiscount),
    taxAmount,
    deliveryFee: safeDeliveryFee,
    total,
  };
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
