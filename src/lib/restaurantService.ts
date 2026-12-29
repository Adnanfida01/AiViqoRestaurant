import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  calculateOrderTotals,
  makeId,
  reservationsOverlap,
} from './utils';
import type {
  DiningTable,
  Expense,
  Ingredient,
  MenuCategory,
  MenuProduct,
  Order,
  OrderHistoryEvent,
  OrderItemSnapshot,
  OrderStatus,
  OrderTrackingDoc,
  OrderType,
  PaymentMethod,
  PaymentStatus,
  PublicMenu,
  Reservation,
  ReservationStatus,
  Restaurant,
  StockMovementType,
  SubscriptionPlan,
  TenantRole,
} from '../types/restaurant';

export function generateTrackingToken(): string {
  const bytes = new Uint8Array(24);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function getOrderTracking(token: string): Promise<OrderTrackingDoc | null> {
  if (!/^[a-f0-9]{32,96}$/.test(token)) return null;
  try {
    const snap = await getDoc(doc(db, 'order_tracking', token));
    return snap.exists() ? (snap.data() as OrderTrackingDoc) : null;
  } catch {
    return null;
  }
}

export function subscribeOrderTracking(
  token: string,
  onData: (docData: OrderTrackingDoc | null) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!/^[a-f0-9]{32,96}$/.test(token)) {
    onData(null);
    return () => {};
  }
  return onSnapshot(
    doc(db, 'order_tracking', token),
    (snap) => {
      onData(snap.exists() ? (snap.data() as OrderTrackingDoc) : null);
    },
    (err) => {
      if (onError) onError(err);
    }
  );
}

export async function logAudit(
  restaurantId: string,
  actorUid: string,
  actorName: string,
  action: string,
  entityType: string,
  summary: string,
  entityId?: string
) {
  const id = makeId('log');
  try {
    await setDoc(doc(db, 'restaurants', restaurantId, 'auditLogs', id), {
      id,
      restaurantId,
      actorUid,
      actorName,
      action,
      entityType,
      ...(entityId ? { entityId } : {}),
      summary: summary.slice(0, 290),
      createdAt: serverTimestamp(),
    });
  } catch (e) {
    console.warn('Audit log skipped:', e);
  }
}

export async function syncPublicMenu(restaurantId: string): Promise<void> {
  const rRef = doc(db, 'restaurants', restaurantId);
  try {
    const rSnap = await getDoc(rRef);
    if (!rSnap.exists()) return;
    const r = rSnap.data() as Restaurant;
    const [catSnap, prodSnap, tblSnap] = await Promise.all([
      getDocs(query(collection(db, 'restaurants', restaurantId, 'categories'), where('restaurantId', '==', restaurantId), limit(40))),
      getDocs(query(collection(db, 'restaurants', restaurantId, 'products'), where('restaurantId', '==', restaurantId), limit(150))),
      getDocs(query(collection(db, 'restaurants', restaurantId, 'tables'), where('restaurantId', '==', restaurantId), limit(80))),
    ]);
    const categories = catSnap.docs
      .map((d) => d.data() as MenuCategory)
      .filter((c) => c.active)
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map(({ id, name, nameUr, sortOrder, active, imageUrl }) => ({
        id,
        name,
        ...(nameUr ? { nameUr } : {}),
        sortOrder,
        active,
        ...(imageUrl ? { imageUrl } : {}),
      }));
    const products = prodSnap.docs
      .map((d) => d.data() as MenuProduct)
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((p) => ({
        id: p.id,
        categoryId: p.categoryId,
        name: p.name,
        ...(p.nameUr ? { nameUr: p.nameUr } : {}),
        ...(p.description ? { description: p.description } : {}),
        price: p.price,
        ...(p.imageUrl ? { imageUrl: p.imageUrl } : {}),
        available: p.available,
        ...(p.prepTimeMin !== undefined ? { prepTimeMin: p.prepTimeMin } : {}),
        ...(p.servings !== undefined ? { servings: p.servings } : {}),
        ...(p.calories !== undefined ? { calories: p.calories } : {}),
        ...(p.proteinG !== undefined ? { proteinG: p.proteinG } : {}),
        ...(p.carbsG !== undefined ? { carbsG: p.carbsG } : {}),
        ...(p.fatG !== undefined ? { fatG: p.fatG } : {}),
        variants: p.variants || [],
        addons: p.addons || [],
        sortOrder: p.sortOrder,
      }));
    const tables = tblSnap.docs.map((d) => {
      const t = d.data() as DiningTable;
      return { id: t.id, code: t.code, label: t.label, qrSlug: t.qrSlug, capacity: t.capacity };
    });

    const payload: PublicMenu = {
      slug: r.slug,
      restaurantId: r.id,
      name: r.name,
      ...(r.coverUrl ? { coverUrl: r.coverUrl } : {}),
      ...(r.address ? { address: r.address } : {}),
      ...(r.phone ? { phone: r.phone } : {}),
      currency: r.currency,
      taxRate: r.taxRate ?? 0,
      ...(r.operatingHours ? { operatingHours: r.operatingHours } : {}),
      onlineOrderingEnabled: r.onlineOrderingEnabled ?? true,
      categories,
      products,
      tables,
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'public_menus', r.slug), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `public_menus`);
  }
}

export async function createRestaurantOrder(params: {
  restaurant: Restaurant;
  source: 'pos' | 'qr_menu';
  orderType: OrderType;
  tableId?: string;
  tableCode?: string;
  customerId?: string;
  customerName?: string;
  customerPhone?: string;
  customerAddress?: string;
  items: OrderItemSnapshot[];
  discountAmount?: number;
  discountReason?: string;
  paymentMethod?: PaymentMethod;
  paymentStatus?: PaymentStatus;
  notes?: string;
  loyaltyPointsToRedeem?: number;
  actorUid?: string;
  actorName: string;
  productsCatalog: MenuProduct[];
  ingredientsCatalog?: Ingredient[];
}): Promise<Order> {
  const rid = params.restaurant.id;
  const orderId = makeId('ord');
  const shortNum = Math.floor(1000 + Math.random() * 9000);
  const prefix = params.restaurant.name
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .toUpperCase()
    .slice(0, 2) || 'AV';
  const orderNumber = `${prefix}-${shortNum}`;
  const taxRate = params.restaurant.taxRate ?? 0;

  // Recalculate prices from catalog snapshot to avoid trusting client-manipulated totals
  const verifiedItems: OrderItemSnapshot[] = params.items.map((item) => {
    const prod = params.productsCatalog.find((p) => p.id === item.productId);
    const unitPrice = prod ? prod.price : item.unitPrice;
    const variantObj = prod?.variants?.find((v) => v.name === item.variantName);
    const variantDelta = variantObj ? variantObj.priceDelta : item.variantDelta || 0;
    const verifiedAddons = (item.addons || []).map((a) => {
      const catAddon = prod?.addons?.find((ca) => ca.name === a.name);
      return { name: a.name, price: catAddon ? catAddon.price : a.price };
    });
    const addonTotal = verifiedAddons.reduce((s, a) => s + a.price, 0);
    const lineTotal = Math.round(Math.max(0, unitPrice + variantDelta + addonTotal) * Math.max(1, item.qty));
    return {
      productId: item.productId,
      productName: prod ? prod.name : item.productName,
      ...(prod?.nameUr ? { productNameUr: prod.nameUr } : {}),
      unitPrice,
      qty: Math.max(1, Math.round(item.qty)),
      ...(item.variantName ? { variantName: item.variantName, variantDelta } : {}),
      ...(verifiedAddons.length ? { addons: verifiedAddons } : {}),
      lineTotal,
      ...(item.notes ? { notes: item.notes.slice(0, 120) } : {}),
    };
  });

  const redeemPts = Math.max(0, Math.round(params.loyaltyPointsToRedeem || 0));
  const redeemValue = redeemPts * (params.restaurant.loyaltyRedeemValue ?? 2);
  const totalDiscount = Math.max(0, Math.round((params.discountAmount || 0) + redeemValue));
  const math = calculateOrderTotals(verifiedItems, totalDiscount, taxRate);

  const orderedAt = new Date().toISOString();
  const isPaid = params.source === 'pos' && params.paymentStatus === 'paid';
  const initialStatus: OrderStatus = params.source === 'qr_menu' ? 'pending' : isPaid ? 'confirmed' : 'pending';
  const history: OrderHistoryEvent[] = [
    {
      status: initialStatus,
      at: orderedAt,
      actor: params.actorName,
      note: params.source === 'qr_menu' ? 'Submitted via QR digital menu' : 'Created at POS',
    },
  ];

  const orderDoc: Record<string, unknown> = {
    id: orderId,
    orderNumber,
    restaurantId: rid,
    source: params.source,
    orderType: params.orderType,
    items: verifiedItems,
    subtotal: math.subtotal,
    discountAmount: math.discountAmount,
    taxRate,
    taxAmount: math.taxAmount,
    total: math.total,
    paymentStatus: params.source === 'qr_menu' ? 'unpaid' : params.paymentStatus || 'unpaid',
    status: initialStatus,
    inventoryDeducted: false,
    loyaltyPointsAwarded: false,
    loyaltyPointsRedeemed: redeemPts,
    orderedAt,
    history,
    isDemo: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const trackingToken = params.source === 'qr_menu' ? generateTrackingToken() : undefined;
  if (trackingToken) orderDoc.trackingToken = trackingToken;
  if (params.tableId) orderDoc.tableId = params.tableId;
  if (params.tableCode) orderDoc.tableCode = params.tableCode;
  if (params.customerId) orderDoc.customerId = params.customerId;
  if (params.customerName) orderDoc.customerName = params.customerName.slice(0, 120);
  if (params.customerPhone) orderDoc.customerPhone = params.customerPhone.slice(0, 40);
  if (params.customerAddress) orderDoc.customerAddress = params.customerAddress.slice(0, 290);
  if (params.discountReason) orderDoc.discountReason = params.discountReason.slice(0, 120);
  if (params.paymentMethod) orderDoc.paymentMethod = params.paymentMethod;
  if (params.notes) orderDoc.notes = params.notes.slice(0, 390);
  if (params.actorUid) orderDoc.createdByUid = params.actorUid;

  try {
    if (trackingToken) {
      // Atomic batch creates both the internal order and the zero-PII public tracking doc
      const trackingDoc: Record<string, unknown> = {
        token: trackingToken,
        restaurantId: rid,
        restaurantName: params.restaurant.name.slice(0, 120),
        restaurantSlug: params.restaurant.slug.slice(0, 120),
        currency: params.restaurant.currency,
        orderId,
        orderNumber,
        orderType: params.orderType,
        items: verifiedItems,
        subtotal: math.subtotal,
        discountAmount: math.discountAmount,
        taxRate,
        taxAmount: math.taxAmount,
        total: math.total,
        paymentStatus: 'unpaid',
        status: 'pending',
        orderedAt,
        history,
        updatedAt: serverTimestamp(),
      };
      if (params.restaurant.phone) trackingDoc.restaurantPhone = params.restaurant.phone.slice(0, 40);
      if (params.tableCode) trackingDoc.tableCode = params.tableCode.slice(0, 30);
      if (params.paymentMethod) trackingDoc.paymentMethod = params.paymentMethod;
      if (params.notes) trackingDoc.notes = params.notes.slice(0, 390);

      const batch = writeBatch(db);
      batch.set(doc(db, 'restaurants', rid, 'orders', orderId), orderDoc);
      batch.set(doc(db, 'order_tracking', trackingToken), trackingDoc);
      await batch.commit();
    } else {
      await setDoc(doc(db, 'restaurants', rid, 'orders', orderId), orderDoc);
    }

    // If POS paid order, atomically deduct inventory and update customer loyalty
    if (params.source === 'pos' && isPaid && params.actorUid) {
      await deductInventoryForOrder(rid, orderId, orderNumber, verifiedItems, params.productsCatalog, params.ingredientsCatalog || [], params.actorUid);
      if (params.customerId) {
        await applyCustomerOrderLoyalty(
          rid,
          params.customerId,
          orderId,
          orderNumber,
          math.total,
          params.restaurant.loyaltyEarnPer100 ?? 5,
          redeemPts,
          params.actorUid
        );
      }
      await logAudit(rid, params.actorUid, params.actorName, 'order_created', 'order', `POS Order ${orderNumber} (${params.restaurant.currency} ${math.total})`, orderId);
    }

    return orderDoc as unknown as Order;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `restaurants/${rid}/orders/${orderId}`);
  }
}

export async function deductInventoryForOrder(
  restaurantId: string,
  orderId: string,
  orderNumber: string,
  items: OrderItemSnapshot[],
  products: MenuProduct[],
  ingredients: Ingredient[],
  actorUid: string
): Promise<void> {
  // Build required deduction map
  const needs = new Map<string, number>();
  for (const item of items) {
    const prod = products.find((p) => p.id === item.productId);
    if (!prod?.recipe?.length) continue;
    for (const r of prod.recipe) {
      needs.set(r.ingredientId, (needs.get(r.ingredientId) || 0) + r.qty * item.qty);
    }
  }
  if (needs.size === 0) return;

  const batch = writeBatch(db);
  for (const [ingId, qtyToDeduct] of needs.entries()) {
    const ing = ingredients.find((i) => i.id === ingId);
    if (!ing) continue;
    const newStock = Math.max(0, Number((ing.currentStock - qtyToDeduct).toFixed(3)));
    batch.update(doc(db, 'restaurants', restaurantId, 'ingredients', ingId), {
      currentStock: newStock,
      updatedAt: serverTimestamp(),
    });
    const mvId = makeId('mv');
    batch.set(doc(db, 'restaurants', restaurantId, 'stockMovements', mvId), {
      id: mvId,
      restaurantId,
      ingredientId: ingId,
      ingredientName: ing.name,
      type: 'order_deduction',
      qtyChange: -Number(qtyToDeduct.toFixed(3)),
      unit: ing.unit,
      balanceAfter: newStock,
      referenceOrderId: orderId,
      note: `Auto-deducted for ${orderNumber}`,
      createdByUid: actorUid,
      createdAt: serverTimestamp(),
    });
  }
  batch.update(doc(db, 'restaurants', restaurantId, 'orders', orderId), {
    inventoryDeducted: true,
    updatedAt: serverTimestamp(),
  });
  await batch.commit();
}

export async function reverseInventoryForOrder(
  restaurantId: string,
  order: Order,
  products: MenuProduct[],
  ingredients: Ingredient[],
  actorUid: string
): Promise<void> {
  if (!order.inventoryDeducted) return;
  const needs = new Map<string, number>();
  for (const item of order.items) {
    const prod = products.find((p) => p.id === item.productId);
    if (!prod?.recipe?.length) continue;
    for (const r of prod.recipe) {
      needs.set(r.ingredientId, (needs.get(r.ingredientId) || 0) + r.qty * item.qty);
    }
  }
  const batch = writeBatch(db);
  for (const [ingId, qtyToRestore] of needs.entries()) {
    const ing = ingredients.find((i) => i.id === ingId);
    if (!ing) continue;
    const newStock = Number((ing.currentStock + qtyToRestore).toFixed(3));
    batch.update(doc(db, 'restaurants', restaurantId, 'ingredients', ingId), {
      currentStock: newStock,
      updatedAt: serverTimestamp(),
    });
    const mvId = makeId('mv');
    batch.set(doc(db, 'restaurants', restaurantId, 'stockMovements', mvId), {
      id: mvId,
      restaurantId,
      ingredientId: ingId,
      ingredientName: ing.name,
      type: 'reversal',
      qtyChange: Number(qtyToRestore.toFixed(3)),
      unit: ing.unit,
      balanceAfter: newStock,
      referenceOrderId: order.id,
      note: `Reversal for cancelled ${order.orderNumber}`,
      createdByUid: actorUid,
      createdAt: serverTimestamp(),
    });
  }
  batch.update(doc(db, 'restaurants', restaurantId, 'orders', order.id), {
    inventoryDeducted: false,
    updatedAt: serverTimestamp(),
  });
  await batch.commit();
}

export async function applyCustomerOrderLoyalty(
  restaurantId: string,
  customerId: string,
  orderId: string,
  orderNumber: string,
  orderTotal: number,
  earnPer100: number,
  redeemPts: number,
  actorUid: string
): Promise<void> {
  const cRef = doc(db, 'restaurants', restaurantId, 'customers', customerId);
  const cSnap = await getDoc(cRef);
  if (!cSnap.exists()) return;
  const cust = cSnap.data();
  const currentPts = Number(cust.loyaltyPoints || 0);
  const safeRedeem = Math.min(currentPts, Math.max(0, redeemPts));
  const earned = Math.floor((orderTotal / 100) * earnPer100);
  const finalPts = Math.max(0, currentPts - safeRedeem + earned);

  const batch = writeBatch(db);
  batch.update(cRef, {
    totalSpent: Number(cust.totalSpent || 0) + orderTotal,
    ordersCount: Number(cust.ordersCount || 0) + 1,
    loyaltyPoints: finalPts,
    lastOrderAt: new Date().toISOString(),
    updatedAt: serverTimestamp(),
  });

  if (safeRedeem > 0) {
    const rId = makeId('ltx');
    batch.set(doc(db, 'restaurants', restaurantId, 'loyaltyTransactions', rId), {
      id: rId,
      restaurantId,
      customerId,
      customerName: cust.name,
      orderId,
      type: 'redeem',
      points: -safeRedeem,
      balanceAfter: currentPts - safeRedeem,
      note: `Redeemed on ${orderNumber}`,
      createdByUid: actorUid,
      createdAt: serverTimestamp(),
    });
  }
  if (earned > 0) {
    const eId = makeId('ltx');
    batch.set(doc(db, 'restaurants', restaurantId, 'loyaltyTransactions', eId), {
      id: eId,
      restaurantId,
      customerId,
      customerName: cust.name,
      orderId,
      type: 'earn',
      points: earned,
      balanceAfter: finalPts,
      note: `Earned on ${orderNumber}`,
      createdByUid: actorUid,
      createdAt: serverTimestamp(),
    });
  }
  batch.update(doc(db, 'restaurants', restaurantId, 'orders', orderId), {
    loyaltyPointsAwarded: true,
    updatedAt: serverTimestamp(),
  });
  await batch.commit();
}

export async function updateOrderStatus(params: {
  restaurantId: string;
  order: Order;
  nextStatus: OrderStatus;
  paymentStatus?: PaymentStatus;
  paymentMethod?: PaymentMethod;
  actorUid: string;
  actorName: string;
  note?: string;
  products: MenuProduct[];
  ingredients: Ingredient[];
  earnPer100: number;
}) {
  const { restaurantId, order, nextStatus, actorUid, actorName } = params;
  const newHistory = [
    ...(order.history || []).slice(-18),
    { status: nextStatus, at: new Date().toISOString(), actor: actorName, ...(params.note ? { note: params.note } : {}) },
  ];
  const updateData: Record<string, unknown> = {
    status: nextStatus,
    history: newHistory,
    updatedAt: serverTimestamp(),
  };
  if (params.paymentStatus) updateData.paymentStatus = params.paymentStatus;
  if (params.paymentMethod) updateData.paymentMethod = params.paymentMethod;

  try {
    const orderRef = doc(db, 'restaurants', restaurantId, 'orders', order.id);
    if (order.trackingToken && /^[a-f0-9]{32,96}$/.test(order.trackingToken)) {
      const trackingRef = doc(db, 'order_tracking', order.trackingToken);
      const batch = writeBatch(db);
      batch.update(orderRef, updateData);
      const trackingUpdate: Record<string, unknown> = {
        status: nextStatus,
        history: newHistory,
        updatedAt: serverTimestamp(),
      };
      if (params.paymentStatus) trackingUpdate.paymentStatus = params.paymentStatus;
      if (params.paymentMethod) trackingUpdate.paymentMethod = params.paymentMethod;
      batch.update(trackingRef, trackingUpdate);
      try {
        await batch.commit();
      } catch {
        // Fallback if legacy tracking doc does not exist
        await updateDoc(orderRef, updateData);
      }
    } else {
      await updateDoc(orderRef, updateData);
    }

    const becamePaid = params.paymentStatus === 'paid' && order.paymentStatus !== 'paid';
    if ((becamePaid || nextStatus === 'completed') && !order.inventoryDeducted && nextStatus !== 'cancelled') {
      await deductInventoryForOrder(restaurantId, order.id, order.orderNumber, order.items, params.products, params.ingredients, actorUid);
    }
    if ((becamePaid || nextStatus === 'completed') && !order.loyaltyPointsAwarded && order.customerId && nextStatus !== 'cancelled') {
      await applyCustomerOrderLoyalty(
        restaurantId,
        order.customerId,
        order.id,
        order.orderNumber,
        order.total,
        params.earnPer100,
        0,
        actorUid
      );
    }
    if (nextStatus === 'cancelled' && order.inventoryDeducted) {
      await reverseInventoryForOrder(restaurantId, order, params.products, params.ingredients, actorUid);
    }
    await logAudit(restaurantId, actorUid, actorName, 'order_status', 'order', `${order.orderNumber} -> ${nextStatus}`, order.id);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `restaurants/${restaurantId}/orders/${order.id}`);
  }
}

export async function recordStockMovement(params: {
  restaurantId: string;
  ingredient: Ingredient;
  type: StockMovementType;
  qtyChange: number;
  note: string;
  actorUid: string;
}) {
  const { restaurantId, ingredient, type, qtyChange, note, actorUid } = params;
  const newBalance = Math.max(0, Number((ingredient.currentStock + qtyChange).toFixed(3)));
  const mvId = makeId('mv');
  const batch = writeBatch(db);
  batch.update(doc(db, 'restaurants', restaurantId, 'ingredients', ingredient.id), {
    currentStock: newBalance,
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'restaurants', restaurantId, 'stockMovements', mvId), {
    id: mvId,
    restaurantId,
    ingredientId: ingredient.id,
    ingredientName: ingredient.name,
    type,
    qtyChange: Number(qtyChange.toFixed(3)),
    unit: ingredient.unit,
    balanceAfter: newBalance,
    note: note.slice(0, 220),
    createdByUid: actorUid,
    createdAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `restaurants/${restaurantId}/stockMovements`);
  }
}

export async function saveReservationSafe(params: {
  restaurantId: string;
  existingReservations: Reservation[];
  table: DiningTable;
  customerName: string;
  customerPhone: string;
  date: string;
  timeSlot: string;
  durationMin: number;
  partySize: number;
  specialRequests?: string;
  status?: ReservationStatus;
  actorUid: string;
  editId?: string;
}): Promise<void> {
  const conflict = params.existingReservations.find(
    (r) =>
      r.id !== params.editId &&
      r.tableId === params.table.id &&
      r.date === params.date &&
      r.status !== 'cancelled' &&
      r.status !== 'no_show' &&
      r.status !== 'completed' &&
      reservationsOverlap(r.timeSlot, r.durationMin || 90, params.timeSlot, params.durationMin)
  );
  if (conflict) {
    throw new Error(
      `Table ${params.table.code} is already booked from ${conflict.timeSlot} for ${conflict.customerName}. Choose a different table or time slot.`
    );
  }
  const id = params.editId || makeId('res');
  const ref = doc(db, 'restaurants', params.restaurantId, 'reservations', id);
  try {
    if (params.editId) {
      await updateDoc(ref, {
        tableId: params.table.id,
        tableCode: params.table.code,
        customerName: params.customerName.trim(),
        customerPhone: params.customerPhone.trim(),
        date: params.date,
        timeSlot: params.timeSlot,
        durationMin: params.durationMin,
        partySize: params.partySize,
        specialRequests: (params.specialRequests || '').trim(),
        status: params.status || 'pending',
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        id,
        restaurantId: params.restaurantId,
        tableId: params.table.id,
        tableCode: params.table.code,
        customerName: params.customerName.trim(),
        customerPhone: params.customerPhone.trim(),
        date: params.date,
        timeSlot: params.timeSlot,
        durationMin: params.durationMin,
        partySize: params.partySize,
        specialRequests: (params.specialRequests || '').trim(),
        status: params.status || 'confirmed',
        createdByUid: params.actorUid,
        isDemo: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, params.editId ? OperationType.UPDATE : OperationType.CREATE, ref.path);
  }
}

export async function createNewRestaurantTenant(params: {
  name: string;
  slug: string;
  currency: string;
  phone: string;
  address: string;
  ownerUid: string;
  ownerEmail: string;
  ownerName: string;
  subscriptionPlan: SubscriptionPlan;
}): Promise<string> {
  const id = makeId('rest');
  const cleanSlug = params.slug
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-|-$/g, '') || id;
  const batch = writeBatch(db);
  batch.set(doc(db, 'restaurants', id), {
    id,
    name: params.name.trim(),
    slug: cleanSlug,
    address: params.address.trim(),
    phone: params.phone.trim(),
    currency: params.currency || 'PKR',
    timezone: 'Asia/Karachi',
    taxRate: 16,
    serviceChargeRate: 0,
    onlineOrderingEnabled: true,
    reservationsEnabled: true,
    operatingHours: '12:00 PM – 11:00 PM',
    secondaryLanguage: 'Urdu',
    subscriptionPlan: params.subscriptionPlan,
    status: 'active',
    isDemo: false,
    ownerUid: params.ownerUid,
    loyaltyEarnPer100: 5,
    loyaltyRedeemValue: 2,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'restaurants', id, 'members', params.ownerUid), {
    uid: params.ownerUid,
    email: params.ownerEmail,
    displayName: params.ownerName,
    role: 'owner',
    status: 'active',
    restaurantId: id,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `restaurants/${id}`);
  }
}

export async function deleteSubdoc(restaurantId: string, subcollection: string, docId: string) {
  try {
    await deleteDoc(doc(db, 'restaurants', restaurantId, subcollection, docId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `restaurants/${restaurantId}/${subcollection}/${docId}`);
  }
}

export async function inviteRestaurantStaff(params: {
  restaurantId: string;
  email: string;
  displayName: string;
  role: TenantRole;
}) {
  const uid = makeId('staff');
  try {
    await setDoc(doc(db, 'restaurants', params.restaurantId, 'members', uid), {
      uid,
      email: params.email.trim().toLowerCase(),
      displayName: params.displayName.trim(),
      role: params.role,
      status: 'active',
      restaurantId: params.restaurantId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `restaurants/${params.restaurantId}/members/${uid}`);
  }
}

export async function saveExpenseRecord(params: {
  restaurantId: string;
  editId?: string;
  category: Expense['category'];
  amount: number;
  expenseDate: string;
  description: string;
  receiptRef?: string;
  actorUid: string;
  actorName: string;
}) {
  const id = params.editId || makeId('exp');
  const ref = doc(db, 'restaurants', params.restaurantId, 'expenses', id);
  try {
    if (params.editId) {
      await updateDoc(ref, {
        category: params.category,
        amount: params.amount,
        expenseDate: params.expenseDate,
        description: params.description.trim(),
        receiptRef: (params.receiptRef || '').trim(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        id,
        restaurantId: params.restaurantId,
        category: params.category,
        amount: params.amount,
        expenseDate: params.expenseDate,
        description: params.description.trim(),
        receiptRef: (params.receiptRef || '').trim(),
        createdByUid: params.actorUid,
        createdByName: params.actorName,
        isDemo: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, params.editId ? OperationType.UPDATE : OperationType.CREATE, ref.path);
  }
}

export async function getPublicMenuBySlug(slug: string): Promise<PublicMenu | null> {
  try {
    const snap = await getDoc(doc(db, 'public_menus', slug));
    return snap.exists() ? (snap.data() as PublicMenu) : null;
  } catch {
    return null;
  }
}

export async function queryAllSuperAdminRestaurants(): Promise<Restaurant[]> {
  try {
    const snap = await getDocs(query(collection(db, 'restaurants'), limit(50)));
    return snap.docs.map((d) => d.data() as Restaurant);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'restaurants');
  }
}
