import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  calculateDeliveryFee,
  calculateOrderEta,
  calculateOrderTotals,
  isManualOnlinePaymentMethod,
  makeId,
  reservationsOverlap,
} from './utils';
import type {
  AppNotification,
  DeliveryStatus,
  DiningTable,
  DriverAvailability,
  Expense,
  Ingredient,
  InvitableRole,
  MenuCategory,
  MenuProduct,
  Order,
  OrderHistoryEvent,
  OrderItemSnapshot,
  OrderReceiptDoc,
  OrderStatus,
  OrderTrackingDoc,
  OrderType,
  PaymentMethod,
  PaymentStatus,
  PublicMenu,
  Reservation,
  ReservationStatus,
  Restaurant,
  RestaurantMember,
  StaffInvitation,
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
      ...(r.paymentSettings ? { paymentSettings: r.paymentSettings } : {}),
      ...(r.deliverySettings ? { deliverySettings: r.deliverySettings } : {}),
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
  deliveryArea?: string;
  deliveryInstructions?: string;
  items: OrderItemSnapshot[];
  discountAmount?: number;
  discountReason?: string;
  paymentMethod?: PaymentMethod;
  paymentReference?: string;
  paymentStatus?: PaymentStatus;
  paymentReceipt?: { dataUrl: string; mimeType: 'image/jpeg' | 'image/png' | 'image/webp' };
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
  const rawSubtotal = verifiedItems.reduce((sum, i) => sum + i.lineTotal, 0);
  const deliveryFee = calculateDeliveryFee(
    params.orderType,
    Math.max(0, rawSubtotal - totalDiscount),
    params.restaurant.deliverySettings
  );
  const math = calculateOrderTotals(verifiedItems, totalDiscount, taxRate, deliveryFee);
  const eta = calculateOrderEta(
    verifiedItems,
    params.productsCatalog,
    params.orderType,
    params.restaurant.deliverySettings
  );

  const orderedAt = new Date().toISOString();
  const hasReceipt = Boolean(params.paymentReceipt && isManualOnlinePaymentMethod(params.paymentMethod));
  const isPaid = params.source === 'pos' && params.paymentStatus === 'paid';
  const initialStatus: OrderStatus = params.source === 'qr_menu' ? 'pending' : isPaid ? 'confirmed' : 'pending';
  const initialPaymentStatus: PaymentStatus =
    params.source === 'qr_menu'
      ? isManualOnlinePaymentMethod(params.paymentMethod)
        ? hasReceipt
          ? 'awaiting_verification'
          : 'pending_payment'
        : 'unpaid'
      : params.paymentStatus || 'unpaid';
  const initialDeliveryStatus: DeliveryStatus | undefined =
    params.orderType === 'delivery' ? 'awaiting_assignment' : undefined;
  const history: OrderHistoryEvent[] = [
    {
      status: initialStatus,
      at: orderedAt,
      actor: params.actorName,
      note:
        params.source === 'qr_menu'
          ? hasReceipt
            ? 'Submitted via QR menu with payment receipt (awaiting verification)'
            : 'Submitted via QR digital menu'
          : 'Created at POS',
    },
  ];

  const safeNum = (v: number) => (Number.isFinite(v) && v >= 0 ? Math.min(v, 100_000_000) : 0);
  const safeStr = (v: unknown, maxLen: number) => (typeof v === 'string' ? v.slice(0, maxLen) : '');

  const safeHistory: OrderHistoryEvent[] = [
    {
      status: initialStatus,
      at: orderedAt.slice(0, 60),
      actor: safeStr(params.actorName, 120) || 'Guest',
      note:
        params.source === 'qr_menu'
          ? hasReceipt
            ? 'Submitted via QR menu with payment receipt (awaiting verification)'
            : 'Submitted via QR digital menu'
          : 'Created at POS',
    },
  ];

  const orderDoc: Record<string, unknown> = {
    id: orderId,
    orderNumber: orderNumber.slice(0, 40),
    restaurantId: rid,
    source: params.source,
    orderType: params.orderType,
    items: verifiedItems,
    subtotal: safeNum(math.subtotal),
    discountAmount: safeNum(math.discountAmount),
    taxRate: safeNum(taxRate),
    taxAmount: safeNum(math.taxAmount),
    deliveryFee: safeNum(math.deliveryFee),
    total: safeNum(math.total),
    paymentStatus: initialPaymentStatus,
    ...(hasReceipt ? { paymentReceiptUploaded: true } : {}),
    status: initialStatus,
    etaMinMinutes: safeNum(Math.round(eta.minMinutes)),
    etaMaxMinutes: safeNum(Math.round(eta.maxMinutes)),
    inventoryDeducted: false,
    loyaltyPointsAwarded: false,
    loyaltyPointsRedeemed: safeNum(redeemPts),
    orderedAt: orderedAt.slice(0, 60),
    history: safeHistory,
    isDemo: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const trackingToken = params.source === 'qr_menu' ? generateTrackingToken() : undefined;
  if (trackingToken) orderDoc.trackingToken = trackingToken;
  if (initialDeliveryStatus) orderDoc.deliveryStatus = initialDeliveryStatus;
  if (typeof params.tableId === 'string' && params.tableId) orderDoc.tableId = params.tableId.slice(0, 128);
  if (typeof params.tableCode === 'string' && params.tableCode) orderDoc.tableCode = params.tableCode.slice(0, 30);
  if (typeof params.customerId === 'string' && params.customerId) orderDoc.customerId = params.customerId.slice(0, 128);
  if (typeof params.customerName === 'string' && params.customerName) orderDoc.customerName = params.customerName.slice(0, 120);
  if (typeof params.customerPhone === 'string' && params.customerPhone) orderDoc.customerPhone = params.customerPhone.slice(0, 40);
  if (typeof params.customerAddress === 'string' && params.customerAddress) orderDoc.customerAddress = params.customerAddress.slice(0, 290);
  if (typeof params.deliveryArea === 'string' && params.deliveryArea) orderDoc.deliveryArea = params.deliveryArea.slice(0, 120);
  if (typeof params.deliveryInstructions === 'string' && params.deliveryInstructions) orderDoc.deliveryInstructions = params.deliveryInstructions.slice(0, 290);
  if (typeof params.discountReason === 'string' && params.discountReason) orderDoc.discountReason = params.discountReason.slice(0, 120);
  if (params.paymentMethod) orderDoc.paymentMethod = params.paymentMethod;
  if (typeof params.paymentReference === 'string' && params.paymentReference) orderDoc.paymentReference = params.paymentReference.slice(0, 120);
  if (typeof params.notes === 'string' && params.notes) orderDoc.notes = params.notes.slice(0, 390);
  if (typeof params.actorUid === 'string' && params.actorUid) orderDoc.createdByUid = params.actorUid.slice(0, 128);

  let failedStep: 'orders' | 'order_tracking' | 'receipts' | 'pos_batch' = 'orders';
  let orderCreated = false;
  let trackingDocRef: Record<string, unknown> | null = null;

  try {
    if (trackingToken) {
      const trackingDoc: Record<string, unknown> = {
        token: trackingToken,
        restaurantId: rid,
        restaurantName: safeStr(params.restaurant.name, 120) || 'Restaurant',
        restaurantSlug: safeStr(params.restaurant.slug, 120),
        currency: safeStr(params.restaurant.currency, 10) || 'PKR',
        orderId,
        orderNumber: orderNumber.slice(0, 40),
        orderType: params.orderType,
        items: verifiedItems,
        subtotal: safeNum(math.subtotal),
        discountAmount: safeNum(math.discountAmount),
        taxRate: safeNum(taxRate),
        taxAmount: safeNum(math.taxAmount),
        deliveryFee: safeNum(math.deliveryFee),
        total: safeNum(math.total),
        paymentStatus: initialPaymentStatus,
        ...(hasReceipt ? { paymentReceiptUploaded: true } : {}),
        status: 'pending',
        etaMinMinutes: safeNum(Math.round(eta.minMinutes)),
        etaMaxMinutes: safeNum(Math.round(eta.maxMinutes)),
        orderedAt: orderedAt.slice(0, 60),
        history: safeHistory,
        updatedAt: serverTimestamp(),
      };
      if (initialDeliveryStatus) trackingDoc.deliveryStatus = initialDeliveryStatus;
      if (typeof params.restaurant.phone === 'string' && params.restaurant.phone) {
        trackingDoc.restaurantPhone = params.restaurant.phone.slice(0, 40);
      }
      if (typeof params.tableCode === 'string' && params.tableCode) trackingDoc.tableCode = params.tableCode.slice(0, 30);
      if (params.paymentMethod) trackingDoc.paymentMethod = params.paymentMethod;
      if (typeof params.paymentReference === 'string' && params.paymentReference) {
        trackingDoc.paymentReference = params.paymentReference.slice(0, 120);
      }
      if (typeof params.notes === 'string' && params.notes) trackingDoc.notes = params.notes.slice(0, 390);
      trackingDocRef = trackingDoc;

      // Write order first, then tracking doc, then optional receipt.
      // This avoids batch+getAfter evaluation issues while preserving all security rules
      // and ensuring the restaurant order is not silently lost if a secondary step fails.
      failedStep = 'orders';
      await setDoc(doc(db, 'restaurants', rid, 'orders', orderId), orderDoc);
      orderCreated = true;

      failedStep = 'order_tracking';
      await setDoc(doc(db, 'order_tracking', trackingToken), trackingDoc);

      if (hasReceipt && params.paymentReceipt && params.paymentMethod) {
        failedStep = 'receipts';
        const receiptDoc: Record<string, unknown> = {
          id: 'latest',
          restaurantId: rid,
          orderId,
          paymentMethod: params.paymentMethod,
          ...(typeof params.paymentReference === 'string' && params.paymentReference
            ? { reference: params.paymentReference.slice(0, 120) }
            : {}),
          mimeType: params.paymentReceipt.mimeType,
          dataUrl: params.paymentReceipt.dataUrl,
          uploadedAt: orderedAt.slice(0, 60),
          createdAt: serverTimestamp(),
        };
        await setDoc(doc(db, 'restaurants', rid, 'orders', orderId, 'receipts', 'latest'), receiptDoc);
      }
    } else if (hasReceipt && params.paymentReceipt && params.paymentMethod) {
      failedStep = 'pos_batch';
      const batch = writeBatch(db);
      batch.set(doc(db, 'restaurants', rid, 'orders', orderId), orderDoc);
      batch.set(doc(db, 'restaurants', rid, 'orders', orderId, 'receipts', 'latest'), {
        id: 'latest',
        restaurantId: rid,
        orderId,
        paymentMethod: params.paymentMethod,
        ...(typeof params.paymentReference === 'string' && params.paymentReference
          ? { reference: params.paymentReference.slice(0, 120) }
          : {}),
        mimeType: params.paymentReceipt.mimeType,
        dataUrl: params.paymentReceipt.dataUrl,
        uploadedAt: orderedAt.slice(0, 60),
        createdAt: serverTimestamp(),
      });
      await batch.commit();
      orderCreated = true;
    } else {
      failedStep = 'orders';
      await setDoc(doc(db, 'restaurants', rid, 'orders', orderId), orderDoc);
      orderCreated = true;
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
    const failedChecks: string[] = [];
    const idRe = /^[a-zA-Z0-9_-]{1,128}$/;
    const tokRe = /^[a-f0-9]{32,96}$/;
    const checkOptStr = (obj: Record<string, unknown>, key: string, maxLen: number) => {
      if (key in obj) {
        const v = obj[key];
        if (typeof v !== 'string') failedChecks.push(`${key}:notString(${typeof v})`);
        else if (v.length > maxLen) failedChecks.push(`${key}:len${v.length}>${maxLen}`);
      }
    };
    const checkNumNonNeg = (obj: Record<string, unknown>, key: string) => {
      if (key in obj) {
        const v = obj[key];
        if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > 100_000_000) {
          failedChecks.push(`${key}:num(${String(v)})`);
        }
      }
    };
    if (!idRe.test(rid)) failedChecks.push(`restaurantId:${rid.slice(0, 40)}`);
    if (!idRe.test(orderId)) failedChecks.push('orderId');
    if (trackingToken && !tokRe.test(trackingToken)) failedChecks.push('trackingToken');
    if (!verifiedItems.length || verifiedItems.length > 40) failedChecks.push(`itemsCount:${verifiedItems.length}`);
    if (!['cash', 'card', 'online', 'easypaisa', 'jazzcash', 'bank', 'qr'].includes(String(orderDoc.paymentMethod ?? 'cash'))) {
      failedChecks.push(`paymentMethod:${String(orderDoc.paymentMethod)}`);
    }
    if (!['unpaid', 'pending_payment', 'payment_submitted', 'awaiting_verification'].includes(String(orderDoc.paymentStatus))) {
      failedChecks.push(`paymentStatus:${String(orderDoc.paymentStatus)}`);
    }
    if (!['dine_in', 'takeaway', 'delivery'].includes(String(orderDoc.orderType))) {
      failedChecks.push(`orderType:${String(orderDoc.orderType)}`);
    }
    checkOptStr(orderDoc, 'orderNumber', 40);
    checkOptStr(orderDoc, 'tableId', 128);
    checkOptStr(orderDoc, 'tableCode', 30);
    checkOptStr(orderDoc, 'customerId', 128);
    checkOptStr(orderDoc, 'customerName', 120);
    checkOptStr(orderDoc, 'customerPhone', 40);
    checkOptStr(orderDoc, 'customerAddress', 300);
    checkOptStr(orderDoc, 'deliveryArea', 120);
    checkOptStr(orderDoc, 'deliveryInstructions', 300);
    checkOptStr(orderDoc, 'paymentReference', 120);
    checkOptStr(orderDoc, 'notes', 400);
    checkOptStr(orderDoc, 'orderedAt', 60);
    checkNumNonNeg(orderDoc, 'subtotal');
    checkNumNonNeg(orderDoc, 'discountAmount');
    checkNumNonNeg(orderDoc, 'taxRate');
    checkNumNonNeg(orderDoc, 'taxAmount');
    checkNumNonNeg(orderDoc, 'deliveryFee');
    checkNumNonNeg(orderDoc, 'total');
    checkNumNonNeg(orderDoc, 'etaMinMinutes');
    checkNumNonNeg(orderDoc, 'etaMaxMinutes');
    checkNumNonNeg(orderDoc, 'loyaltyPointsRedeemed');
    if (trackingDocRef) {
      checkOptStr(trackingDocRef, 'restaurantName', 120);
      checkOptStr(trackingDocRef, 'restaurantSlug', 120);
      checkOptStr(trackingDocRef, 'restaurantPhone', 40);
      checkOptStr(trackingDocRef, 'currency', 10);
    }
    if (hasReceipt && params.paymentReceipt) {
      const url = params.paymentReceipt.dataUrl || '';
      const prefixOk =
        url.startsWith('data:image/jpeg;base64,') ||
        url.startsWith('data:image/png;base64,') ||
        url.startsWith('data:image/webp;base64,');
      if (!prefixOk) failedChecks.push('receiptPrefix');
      if (url.length < 22 || url.length > 350000) failedChecks.push(`receiptLen:${url.length}`);
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(params.paymentReceipt.mimeType)) {
        failedChecks.push(`receiptMime:${params.paymentReceipt.mimeType}`);
      }
      if (!['easypaisa', 'jazzcash', 'bank', 'qr', 'online'].includes(String(params.paymentMethod))) {
        failedChecks.push(`receiptMethod:${String(params.paymentMethod)}`);
      }
    }
    let restExists: boolean | string = 'unknown';
    let restOnline: unknown = 'unknown';
    let restStatus: unknown = 'unknown';
    let menuOnline: unknown = 'unknown';
    try {
      const rSnap = await getDoc(doc(db, 'restaurants', rid));
      restExists = rSnap.exists();
      if (rSnap.exists()) {
        const rd = rSnap.data() as Partial<Restaurant>;
        restOnline = rd.onlineOrderingEnabled;
        restStatus = rd.status;
      }
    } catch {
      restExists = 'unreadable';
    }
    try {
      const mSnap = await getDoc(doc(db, 'public_menus', params.restaurant.slug));
      if (mSnap.exists()) {
        menuOnline = (mSnap.data() as Partial<PublicMenu>).onlineOrderingEnabled;
      }
    } catch {
      menuOnline = 'unreadable';
    }
    const diag = {
      step: failedStep,
      orderCreated,
      rid,
      orderType: params.orderType,
      source: params.source,
      paymentMethod: params.paymentMethod || 'none',
      paymentStatus: initialPaymentStatus,
      hasReceipt,
      receiptLen: params.paymentReceipt?.dataUrl?.length || 0,
      items: verifiedItems.length,
      total: orderDoc.total,
      onlineFlagOnMenu: params.restaurant.onlineOrderingEnabled,
      restExists,
      restOnline,
      restStatus,
      menuOnline,
      failedChecks,
    };
    console.error('Order submit diagnostic:', JSON.stringify(diag));
    const baseMsg = err instanceof Error ? err.message : String(err);
    const enriched = new Error(`${baseMsg} | DIAG=${JSON.stringify(diag)}`);
    const failPath =
      failedStep === 'order_tracking' && trackingToken
        ? `order_tracking/${trackingToken}`
        : failedStep === 'receipts'
          ? `restaurants/${rid}/orders/${orderId}/receipts/latest`
          : `restaurants/${rid}/orders/${orderId}`;
    handleFirestoreError(enriched, OperationType.CREATE, failPath);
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
  rejectedReason?: string;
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
    {
      status: nextStatus,
      at: new Date().toISOString(),
      actor: actorName,
      ...(params.rejectedReason
        ? { note: `Rejected: ${params.rejectedReason.slice(0, 180)}` }
        : params.note
        ? { note: params.note }
        : {}),
    },
  ];
  const updateData: Record<string, unknown> = {
    status: nextStatus,
    history: newHistory,
    updatedAt: serverTimestamp(),
  };
  if (params.paymentStatus) updateData.paymentStatus = params.paymentStatus;
  if (params.paymentMethod) updateData.paymentMethod = params.paymentMethod;
  if (params.rejectedReason) updateData.rejectedReason = params.rejectedReason.slice(0, 230);
  if (nextStatus === 'cancelled' && order.orderType === 'delivery') {
    updateData.deliveryStatus = 'cancelled';
  }
  if (nextStatus === 'completed' && order.orderType === 'delivery') {
    updateData.deliveryStatus = 'delivered';
    updateData.deliveredAt = new Date().toISOString();
  }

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
      if (params.rejectedReason) trackingUpdate.rejectedReason = params.rejectedReason.slice(0, 230);
      if (nextStatus === 'cancelled' && order.orderType === 'delivery') {
        trackingUpdate.deliveryStatus = 'cancelled';
        trackingUpdate.deliveryStaffPhone = deleteField();
      }
      if (nextStatus === 'completed' && order.orderType === 'delivery') {
        trackingUpdate.deliveryStatus = 'delivered';
        trackingUpdate.deliveredAt = updateData.deliveredAt;
        trackingUpdate.deliveryStaffPhone = deleteField();
      }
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
  permissions?: string[];
  phone?: string;
  vehicleType?: string;
  vehicleRegNo?: string;
  deliveryZones?: string;
}) {
  const uid = makeId('staff');
  try {
    const payload: Record<string, unknown> = {
      uid,
      email: params.email.trim().toLowerCase(),
      displayName: params.displayName.trim(),
      role: params.role,
      status: 'active',
      restaurantId: params.restaurantId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (params.permissions?.length) payload.permissions = params.permissions;
    if (params.phone?.trim()) payload.phone = params.phone.trim().slice(0, 40);
    if (params.vehicleType?.trim()) payload.vehicleType = params.vehicleType.trim().slice(0, 60);
    if (params.vehicleRegNo?.trim()) payload.vehicleRegNo = params.vehicleRegNo.trim().slice(0, 40);
    if (params.deliveryZones?.trim()) payload.deliveryZones = params.deliveryZones.trim().slice(0, 240);
    await setDoc(doc(db, 'restaurants', params.restaurantId, 'members', uid), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `restaurants/${params.restaurantId}/members/${uid}`);
  }
}

export async function createStaffInvitation(params: {
  restaurantId: string;
  restaurantName: string;
  invitedEmail: string;
  displayName: string;
  role: InvitableRole;
  permissions?: string[];
  phone?: string;
  vehicleType?: string;
  vehicleRegNo?: string;
  deliveryZones?: string;
  invitedByUid: string;
  invitedByName: string;
  expiresInDays?: number;
}): Promise<StaffInvitation> {
  const token = generateTrackingToken();
  const expiresAtMs = Date.now() + (params.expiresInDays ?? 7) * 24 * 60 * 60 * 1000;
  const expires = new Date(expiresAtMs).toISOString();
  const payload: Record<string, unknown> = {
    token,
    restaurantId: params.restaurantId,
    restaurantName: params.restaurantName.slice(0, 120),
    invitedEmail: params.invitedEmail.trim().toLowerCase(),
    displayName: params.displayName.trim().slice(0, 120),
    role: params.role,
    status: 'pending',
    expiresAt: expires,
    expiresAtMs,
    invitedByUid: params.invitedByUid,
    invitedByName: params.invitedByName.slice(0, 120),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (params.permissions?.length) payload.permissions = params.permissions;
  if (params.phone?.trim()) payload.phone = params.phone.trim().slice(0, 40);
  if (params.vehicleType?.trim()) payload.vehicleType = params.vehicleType.trim().slice(0, 60);
  if (params.vehicleRegNo?.trim()) payload.vehicleRegNo = params.vehicleRegNo.trim().slice(0, 40);
  if (params.deliveryZones?.trim()) payload.deliveryZones = params.deliveryZones.trim().slice(0, 240);

  try {
    await setDoc(doc(db, 'staff_invitations', token), payload);
    await logAudit(
      params.restaurantId,
      params.invitedByUid,
      params.invitedByName,
      'staff_invited',
      'invitation',
      `Invited ${payload.invitedEmail} as ${params.role}`,
      token.slice(0, 12)
    );
    return payload as unknown as StaffInvitation;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `staff_invitations/${token}`);
  }
}

export async function revokeStaffInvitation(token: string, restaurantId: string, actorUid: string, actorName: string) {
  try {
    await updateDoc(doc(db, 'staff_invitations', token), {
      status: 'revoked',
      updatedAt: serverTimestamp(),
    });
    await logAudit(restaurantId, actorUid, actorName, 'invite_revoked', 'invitation', `Revoked invite ${token.slice(0, 8)}`, token.slice(0, 12));
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `staff_invitations/${token}`);
  }
}

export async function resendStaffInvitation(token: string, restaurantId: string, actorUid: string, actorName: string) {
  const nextExpiryMs = Date.now() + 7 * 24 * 60 * 60 * 1000;
  const nextExpiry = new Date(nextExpiryMs).toISOString();
  try {
    await updateDoc(doc(db, 'staff_invitations', token), {
      status: 'pending',
      expiresAt: nextExpiry,
      expiresAtMs: nextExpiryMs,
      updatedAt: serverTimestamp(),
    });
    await logAudit(restaurantId, actorUid, actorName, 'invite_renewed', 'invitation', `Renewed invite ${token.slice(0, 8)} for 7 days`, token.slice(0, 12));
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `staff_invitations/${token}`);
  }
}

export async function getStaffInvitationByToken(token: string): Promise<StaffInvitation | null> {
  if (!/^[a-f0-9]{32,96}$/.test(token)) return null;
  try {
    const snap = await getDoc(doc(db, 'staff_invitations', token));
    return snap.exists() ? (snap.data() as StaffInvitation) : null;
  } catch {
    return null;
  }
}

export async function acceptStaffInvitation(params: {
  invite: StaffInvitation;
  userUid: string;
  userEmail: string;
  userDisplayName: string;
}): Promise<StaffInvitation> {
  const { userUid, userEmail, userDisplayName } = params;
  const cleanEmail = userEmail.trim().toLowerCase();

  // Always re-read live invitation state right before accepting to prevent stale/double accepts
  const inviteRef = doc(db, 'staff_invitations', params.invite.token);
  const liveSnap = await getDoc(inviteRef);
  if (!liveSnap.exists()) {
    throw new Error('This invitation link is invalid or has been deleted.');
  }
  const invite = liveSnap.data() as StaffInvitation;

  if (invite.status === 'accepted') {
    throw new Error('This invitation has already been accepted and cannot be reused.');
  }
  if (invite.status === 'revoked') {
    throw new Error('This invitation has been revoked by the restaurant administrator.');
  }
  if (invite.status !== 'pending') {
    throw new Error(`This invitation is currently ${invite.status} and cannot be accepted.`);
  }
  const expiryTime = invite.expiresAtMs ?? new Date(invite.expiresAt).getTime();
  if (expiryTime < Date.now()) {
    throw new Error('This invitation link has expired. Ask your restaurant manager to renew it.');
  }
  if (!cleanEmail || cleanEmail !== invite.invitedEmail.trim().toLowerCase()) {
    throw new Error(
      `This invitation is bound to ${invite.invitedEmail}. Please sign in with that exact email account.`
    );
  }

  // Prevent duplicate active membership overwrite
  const memberRef = doc(db, 'restaurants', invite.restaurantId, 'members', userUid);
  const existingMemberSnap = await getDoc(memberRef);
  if (existingMemberSnap.exists()) {
    throw new Error(`Your account is already a member of ${invite.restaurantName}.`);
  }

  const userRef = doc(db, 'users', userUid);
  const userSnap = await getDoc(userRef);

  const nowIso = new Date().toISOString();
  const resolvedName = (userDisplayName || invite.displayName || cleanEmail.split('@')[0]).trim().slice(0, 120);
  const memberPayload: Record<string, unknown> = {
    uid: userUid,
    email: cleanEmail,
    displayName: resolvedName,
    role: invite.role,
    status: 'active',
    restaurantId: invite.restaurantId,
    inviteToken: invite.token,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (invite.permissions?.length) memberPayload.permissions = invite.permissions;
  if (invite.phone) memberPayload.phone = invite.phone;
  if (invite.vehicleType) memberPayload.vehicleType = invite.vehicleType;
  if (invite.vehicleRegNo) memberPayload.vehicleRegNo = invite.vehicleRegNo;
  if (invite.deliveryZones) memberPayload.deliveryZones = invite.deliveryZones;

  try {
    const batch = writeBatch(db);
    batch.update(inviteRef, {
      status: 'accepted',
      acceptedByUid: userUid,
      acceptedAt: nowIso,
      updatedAt: serverTimestamp(),
    });
    batch.set(memberRef, memberPayload);
    if (userSnap.exists()) {
      batch.update(userRef, {
        restaurantId: invite.restaurantId,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(userRef, {
        uid: userUid,
        email: cleanEmail,
        displayName: resolvedName,
        role: 'cashier',
        status: 'active',
        restaurantId: invite.restaurantId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    return { ...invite, status: 'accepted', acceptedByUid: userUid, acceptedAt: nowIso };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `staff_invitations/${invite.token}`);
  }
}

export async function assignDeliveryStaff(params: {
  restaurantId: string;
  restaurantName: string;
  order: Order;
  staffMember: RestaurantMember;
  actorUid: string;
  actorName: string;
  expectedPreviousDriverUid?: string;
}) {
  const { restaurantId, restaurantName, order, staffMember, actorUid, actorName, expectedPreviousDriverUid } = params;
  const nowIso = new Date().toISOString();
  const orderRef = doc(db, 'restaurants', restaurantId, 'orders', order.id);
  const driverRef = doc(db, 'restaurants', restaurantId, 'members', staffMember.uid);
  const hasValidToken = Boolean(order.trackingToken && /^[a-f0-9]{32,96}$/.test(order.trackingToken));
  const trackingRef = hasValidToken ? doc(db, 'order_tracking', order.trackingToken!) : null;

  try {
    let previousDriverUid = '';
    await runTransaction(db, async (tx) => {
      const [orderSnap, driverSnap, trackingSnap] = await Promise.all([
        tx.get(orderRef),
        tx.get(driverRef),
        trackingRef ? tx.get(trackingRef) : Promise.resolve(null),
      ]);

      if (!orderSnap.exists()) {
        throw new Error('This order no longer exists.');
      }
      const liveOrder = orderSnap.data() as Order;
      if (liveOrder.restaurantId !== restaurantId) {
        throw new Error('Order does not belong to this restaurant.');
      }
      if (liveOrder.orderType !== 'delivery') {
        throw new Error('Only delivery orders can be assigned to a driver.');
      }
      if (liveOrder.status === 'cancelled' || liveOrder.status === 'completed') {
        throw new Error('Cannot assign a driver to a completed or cancelled order.');
      }

      if (!driverSnap.exists()) {
        throw new Error('Selected delivery driver was not found in this restaurant.');
      }
      const liveDriver = driverSnap.data() as RestaurantMember;
      if (liveDriver.restaurantId !== restaurantId || liveDriver.role !== 'delivery') {
        throw new Error('Selected user is not an authorized delivery driver for this restaurant.');
      }
      if (liveDriver.status !== 'active') {
        throw new Error(`${liveDriver.displayName} is currently inactive and cannot receive deliveries.`);
      }
      if (liveDriver.availabilityStatus === 'offline') {
        throw new Error(`${liveDriver.displayName} is currently Offline. Set them Available first or pick another driver.`);
      }

      previousDriverUid = liveOrder.deliveryStaffUid || '';
      if (expectedPreviousDriverUid !== undefined && previousDriverUid !== expectedPreviousDriverUid) {
        throw new Error('This order was just assigned or reassigned by another staff member. Please refresh and try again.');
      }

      const isReassign = Boolean(previousDriverUid && previousDriverUid !== liveDriver.uid);
      const nextStatus: OrderStatus = liveOrder.status === 'pending' ? 'confirmed' : liveOrder.status;
      const newHistory: OrderHistoryEvent[] = [
        ...(liveOrder.history || []).slice(-25),
        {
          status: nextStatus,
          at: nowIso,
          actor: actorName,
          note: isReassign
            ? `Reassigned driver to ${liveDriver.displayName}`
            : `Assigned driver: ${liveDriver.displayName}`,
        },
      ];

      const orderUpdate: Record<string, unknown> = {
        status: nextStatus,
        deliveryStatus: 'assigned' as DeliveryStatus,
        deliveryStaffUid: liveDriver.uid,
        deliveryStaffName: liveDriver.displayName.slice(0, 120),
        deliveryStaffPhone: (liveDriver.phone || '').slice(0, 40),
        assignedAt: nowIso,
        history: newHistory,
        updatedAt: serverTimestamp(),
      };
      tx.update(orderRef, orderUpdate);

      if (trackingRef && trackingSnap?.exists()) {
        tx.update(trackingRef, {
          status: nextStatus,
          deliveryStatus: 'assigned' as DeliveryStatus,
          deliveryStaffName: liveDriver.displayName.slice(0, 120),
          ...(liveDriver.phone ? { deliveryStaffPhone: liveDriver.phone.slice(0, 40) } : { deliveryStaffPhone: deleteField() }),
          assignedAt: nowIso,
          history: newHistory,
          updatedAt: serverTimestamp(),
        });
      }

      // Real Firestore notification for the newly assigned driver
      const newNotifId = makeId('notif');
      tx.set(doc(db, 'restaurants', restaurantId, 'notifications', newNotifId), {
        id: newNotifId,
        restaurantId,
        restaurantName: restaurantName.slice(0, 120),
        recipientUid: liveDriver.uid,
        type: isReassign ? 'delivery_reassigned' : 'delivery_assigned',
        title: isReassign ? 'Delivery order reassigned to you' : 'New delivery assigned',
        message: `Order #${liveOrder.orderNumber} for ${liveOrder.customerName || 'Customer'}${liveOrder.deliveryArea ? ` (${liveOrder.deliveryArea})` : ''}`,
        orderId: liveOrder.id,
        orderNumber: liveOrder.orderNumber,
        ...(liveOrder.customerName ? { customerName: liveOrder.customerName.slice(0, 120) } : {}),
        ...(liveOrder.deliveryArea ? { deliveryArea: liveOrder.deliveryArea.slice(0, 120) } : {}),
        ...(liveOrder.customerAddress ? { deliveryAddress: liveOrder.customerAddress.slice(0, 290) } : {}),
        orderAmount: liveOrder.total,
        read: false,
        createdAtIso: nowIso,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      // Notify previous driver when reassigned away from them
      if (isReassign && previousDriverUid) {
        const oldNotifId = makeId('notif');
        tx.set(doc(db, 'restaurants', restaurantId, 'notifications', oldNotifId), {
          id: oldNotifId,
          restaurantId,
          restaurantName: restaurantName.slice(0, 120),
          recipientUid: previousDriverUid,
          type: 'delivery_unassigned',
          title: 'Order reassigned',
          message: `Order #${liveOrder.orderNumber} was reassigned to another driver by ${actorName}.`,
          orderId: liveOrder.id,
          orderNumber: liveOrder.orderNumber,
          orderAmount: liveOrder.total,
          read: false,
          createdAtIso: nowIso,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    });

    await logAudit(
      restaurantId,
      actorUid,
      actorName,
      previousDriverUid && previousDriverUid !== staffMember.uid ? 'delivery_reassigned' : 'delivery_assigned',
      'order',
      `${order.orderNumber} assigned to ${staffMember.displayName}`,
      order.id
    );
  } catch (err) {
    if (err instanceof Error && !('code' in err)) {
      throw err;
    }
    handleFirestoreError(err, OperationType.UPDATE, orderRef.path);
  }
}

export async function updateDeliveryStatus(params: {
  restaurantId: string;
  order: Order;
  nextDeliveryStatus: DeliveryStatus;
  note?: string;
  delayExtraMinutes?: number;
  actorUid: string;
  actorName: string;
}) {
  const { restaurantId, order, nextDeliveryStatus, actorUid, actorName } = params;
  const nowIso = new Date().toISOString();

  let nextOrderStatus: OrderStatus = order.status;
  if (nextDeliveryStatus === 'out_for_delivery' || nextDeliveryStatus === 'picked_up') {
    nextOrderStatus = 'out_for_delivery';
  } else if (nextDeliveryStatus === 'delivered') {
    nextOrderStatus = 'completed';
  } else if (nextDeliveryStatus === 'cancelled') {
    nextOrderStatus = 'cancelled';
  }

  const labelMap: Record<DeliveryStatus, string> = {
    awaiting_assignment: 'Awaiting rider assignment',
    assigned: 'Rider assigned',
    picked_up: 'Order picked up by rider',
    out_for_delivery: 'Out for delivery',
    delivered: 'Delivered to customer',
    failed_delivery: 'Delivery attempt failed',
    cancelled: 'Delivery cancelled',
  };

  const newHistory: OrderHistoryEvent[] = [
    ...(order.history || []).slice(-25),
    {
      status: nextOrderStatus,
      at: nowIso,
      actor: actorName,
      note: params.note?.trim() || labelMap[nextDeliveryStatus],
    },
  ];

  const orderUpdate: Record<string, unknown> = {
    status: nextOrderStatus,
    deliveryStatus: nextDeliveryStatus,
    history: newHistory,
    updatedAt: serverTimestamp(),
  };
  const trackingUpdate: Record<string, unknown> = {
    status: nextOrderStatus,
    deliveryStatus: nextDeliveryStatus,
    history: newHistory,
    updatedAt: serverTimestamp(),
  };

  if (nextDeliveryStatus === 'picked_up') {
    orderUpdate.pickedUpAt = nowIso;
    trackingUpdate.pickedUpAt = nowIso;
  }
  if (nextDeliveryStatus === 'delivered') {
    orderUpdate.deliveredAt = nowIso;
    trackingUpdate.deliveredAt = nowIso;
    trackingUpdate.deliveryStaffPhone = deleteField();
  }
  if (nextDeliveryStatus === 'cancelled' || nextDeliveryStatus === 'failed_delivery') {
    trackingUpdate.deliveryStaffPhone = deleteField();
  }
  if (params.note?.trim()) {
    orderUpdate.deliveryNotes = params.note.trim().slice(0, 290);
  }
  if (params.delayExtraMinutes && params.delayExtraMinutes > 0) {
    const baseMin = order.etaMinMinutes ?? 30;
    const baseMax = order.etaMaxMinutes ?? 45;
    orderUpdate.etaMinMinutes = baseMin + params.delayExtraMinutes;
    orderUpdate.etaMaxMinutes = baseMax + params.delayExtraMinutes;
    orderUpdate.delayedReason = (params.note?.trim() || `Delayed by ~${params.delayExtraMinutes} min`).slice(0, 190);
    trackingUpdate.etaMinMinutes = baseMin + params.delayExtraMinutes;
    trackingUpdate.etaMaxMinutes = baseMax + params.delayExtraMinutes;
    trackingUpdate.delayedReason = orderUpdate.delayedReason;
  }

  const orderRef = doc(db, 'restaurants', restaurantId, 'orders', order.id);
  try {
    if (order.trackingToken && /^[a-f0-9]{32,96}$/.test(order.trackingToken)) {
      const batch = writeBatch(db);
      batch.update(orderRef, orderUpdate);
      batch.update(doc(db, 'order_tracking', order.trackingToken), trackingUpdate);
      try {
        await batch.commit();
      } catch {
        await updateDoc(orderRef, orderUpdate);
      }
    } else {
      await updateDoc(orderRef, orderUpdate);
    }
    await logAudit(
      restaurantId,
      actorUid,
      actorName,
      'delivery_status',
      'order',
      `${order.orderNumber} delivery -> ${nextDeliveryStatus}`,
      order.id
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, orderRef.path);
  }
}

export async function getOrderReceipt(restaurantId: string, orderId: string): Promise<OrderReceiptDoc | null> {
  try {
    const snap = await getDoc(doc(db, 'restaurants', restaurantId, 'orders', orderId, 'receipts', 'latest'));
    return snap.exists() ? (snap.data() as OrderReceiptDoc) : null;
  } catch (err) {
    console.warn('Could not fetch payment receipt:', err);
    return null;
  }
}

export async function verifyOrderPayment(params: {
  restaurantId: string;
  order: Order;
  actorUid: string;
  actorName: string;
  products: MenuProduct[];
  ingredients: Ingredient[];
  earnPer100: number;
  note?: string;
}) {
  const { restaurantId, order, actorUid, actorName } = params;
  const nowIso = new Date().toISOString();
  const nextStatus: OrderStatus = order.status === 'pending' ? 'confirmed' : order.status;
  const newHistory: OrderHistoryEvent[] = [
    ...(order.history || []).slice(-25),
    {
      status: nextStatus,
      at: nowIso,
      actor: actorName,
      note: params.note?.trim() || 'Online payment receipt verified and marked Paid',
    },
  ];

  const orderUpdate: Record<string, unknown> = {
    paymentStatus: 'paid',
    paymentVerifiedAt: nowIso,
    paymentVerifiedByUid: actorUid,
    paymentVerifiedByName: actorName.slice(0, 120),
    paymentRejectReason: deleteField(),
    status: nextStatus,
    history: newHistory,
    updatedAt: serverTimestamp(),
  };
  const trackingUpdate: Record<string, unknown> = {
    paymentStatus: 'paid',
    paymentRejectReason: deleteField(),
    status: nextStatus,
    history: newHistory,
    updatedAt: serverTimestamp(),
  };

  const orderRef = doc(db, 'restaurants', restaurantId, 'orders', order.id);
  try {
    if (order.trackingToken && /^[a-f0-9]{32,96}$/.test(order.trackingToken)) {
      const batch = writeBatch(db);
      batch.update(orderRef, orderUpdate);
      batch.update(doc(db, 'order_tracking', order.trackingToken), trackingUpdate);
      try {
        await batch.commit();
      } catch {
        await updateDoc(orderRef, orderUpdate);
      }
    } else {
      await updateDoc(orderRef, orderUpdate);
    }

    if (!order.inventoryDeducted && nextStatus !== 'cancelled') {
      await deductInventoryForOrder(restaurantId, order.id, order.orderNumber, order.items, params.products, params.ingredients, actorUid);
    }
    if (!order.loyaltyPointsAwarded && order.customerId && nextStatus !== 'cancelled') {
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
    await logAudit(restaurantId, actorUid, actorName, 'payment_verified', 'order', `Verified payment for ${order.orderNumber}`, order.id);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, orderRef.path);
  }
}

export async function rejectOrderPayment(params: {
  restaurantId: string;
  order: Order;
  reason: string;
  actorUid: string;
  actorName: string;
}) {
  const { restaurantId, order, reason, actorUid, actorName } = params;
  const nowIso = new Date().toISOString();
  const safeReason = (reason.trim() || 'Payment could not be verified. Please contact the restaurant.').slice(0, 230);
  const newHistory: OrderHistoryEvent[] = [
    ...(order.history || []).slice(-25),
    {
      status: order.status,
      at: nowIso,
      actor: actorName,
      note: `Payment rejected: ${safeReason}`,
    },
  ];

  const orderUpdate: Record<string, unknown> = {
    paymentStatus: 'rejected',
    paymentRejectReason: safeReason,
    paymentVerifiedAt: nowIso,
    paymentVerifiedByUid: actorUid,
    paymentVerifiedByName: actorName.slice(0, 120),
    history: newHistory,
    updatedAt: serverTimestamp(),
  };
  const trackingUpdate: Record<string, unknown> = {
    paymentStatus: 'rejected',
    paymentRejectReason: safeReason,
    history: newHistory,
    updatedAt: serverTimestamp(),
  };

  const orderRef = doc(db, 'restaurants', restaurantId, 'orders', order.id);
  try {
    if (order.trackingToken && /^[a-f0-9]{32,96}$/.test(order.trackingToken)) {
      const batch = writeBatch(db);
      batch.update(orderRef, orderUpdate);
      batch.update(doc(db, 'order_tracking', order.trackingToken), trackingUpdate);
      try {
        await batch.commit();
      } catch {
        await updateDoc(orderRef, orderUpdate);
      }
    } else {
      await updateDoc(orderRef, orderUpdate);
    }
    await logAudit(restaurantId, actorUid, actorName, 'payment_rejected', 'order', `Rejected payment for ${order.orderNumber}: ${safeReason}`, order.id);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, orderRef.path);
  }
}

export async function updateDriverProfile(params: {
  restaurantId: string;
  driverUid: string;
  displayName: string;
  phone?: string;
  vehicleType?: string;
  vehicleRegNo?: string;
  deliveryZones?: string;
  status: 'active' | 'inactive';
  availabilityStatus: DriverAvailability;
}) {
  const ref = doc(db, 'restaurants', params.restaurantId, 'members', params.driverUid);
  try {
    await updateDoc(ref, {
      displayName: params.displayName.trim().slice(0, 120),
      phone: (params.phone || '').trim().slice(0, 40),
      vehicleType: (params.vehicleType || '').trim().slice(0, 60),
      vehicleRegNo: (params.vehicleRegNo || '').trim().slice(0, 40),
      deliveryZones: (params.deliveryZones || '').trim().slice(0, 240),
      status: params.status,
      availabilityStatus: params.status === 'inactive' ? 'offline' : params.availabilityStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, ref.path);
  }
}

export async function setMyDriverAvailability(
  restaurantId: string,
  driverUid: string,
  availabilityStatus: 'available' | 'offline'
) {
  const ref = doc(db, 'restaurants', restaurantId, 'members', driverUid);
  try {
    await updateDoc(ref, {
      availabilityStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, ref.path);
  }
}

export async function markNotificationRead(restaurantId: string, notificationId: string) {
  try {
    await updateDoc(doc(db, 'restaurants', restaurantId, 'notifications', notificationId), {
      read: true,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Could not mark notification read:', err);
  }
}

export async function markAllNotificationsRead(restaurantId: string, notifications: AppNotification[]) {
  const unread = notifications.filter((n) => !n.read);
  if (unread.length === 0) return;
  try {
    const batch = writeBatch(db);
    for (const n of unread.slice(0, 50)) {
      batch.update(doc(db, 'restaurants', restaurantId, 'notifications', n.id), {
        read: true,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (err) {
    console.warn('Could not mark all notifications read:', err);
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
