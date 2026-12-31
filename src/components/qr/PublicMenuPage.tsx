import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Banknote,
  Bookmark,
  Building2,
  Check,
  ChevronRight,
  Clock,
  Copy,
  CreditCard,
  Flame,
  History,
  Loader2,
  Minus,
  Plus,
  QrCode,
  Search,
  ShoppingBag,
  Smartphone,
  Trash2,
  Truck,
  Upload,
  Users,
} from 'lucide-react';
import { compressImageFile } from '../../lib/imageUpload';
import { createRestaurantOrder, getPublicMenuBySlug } from '../../lib/restaurantService';
import {
  getGuestOrders,
  saveGuestOrder,
  updateGuestOrderStatus,
} from '../../lib/guestOrders';
import {
  calculateDeliveryFee,
  calculateOrderEta,
  calculateOrderTotals,
  formatCurrency,
  formatShortDate,
  formatTime,
  getStatusBadgeClass,
  getStatusLabel,
  isManualOnlinePaymentMethod,
} from '../../lib/utils';
import type {
  GuestOrderSummary,
  MenuProduct,
  OrderItemSnapshot,
  OrderStatus,
  OrderType,
  PaymentMethod,
  PublicMenu,
  Restaurant,
} from '../../types/restaurant';
import { FoodImage } from '../ui/FoodImage';
import { Modal } from '../ui/Modal';
import { MenuGridSkeleton } from '../ui/Skeleton';
import { OrderTrackingPanel } from './OrderTrackingPanel';

interface PublicMenuPageProps {
  slug: string;
  tableSlug?: string;
  initialTrackToken?: string;
  onExit: () => void;
}

export const PublicMenuPage: React.FC<PublicMenuPageProps> = ({
  slug,
  tableSlug,
  initialTrackToken,
  onExit,
}) => {
  const [menu, setMenu] = useState<PublicMenu | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedCat, setSelectedCat] = useState<string>('all');
  const [menuTab, setMenuTab] = useState<'all' | 'fast'>('all');
  const [search, setSearch] = useState('');
  const [showSearch, setShowSearch] = useState(false);

  const [detailProd, setDetailProd] = useState<PublicMenu['products'][0] | null>(null);
  const [detailTab, setDetailTab] = useState<'desc' | 'options' | 'addons'>('desc');
  const [pickedVariant, setPickedVariant] = useState<string>('');
  const [pickedAddons, setPickedAddons] = useState<string[]>([]);

  const [cart, setCart] = useState<OrderItemSnapshot[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [orderType, setOrderType] = useState<OrderType>(tableSlug ? 'dine_in' : 'takeaway');
  const [custName, setCustName] = useState('');
  const [custPhone, setCustPhone] = useState('');
  const [custAddress, setCustAddress] = useState('');
  const [deliveryArea, setDeliveryArea] = useState('');
  const [deliveryInstructions, setDeliveryInstructions] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [paymentReference, setPaymentReference] = useState('');
  const [paymentReceipt, setPaymentReceipt] = useState<{ dataUrl: string; mimeType: 'image/jpeg' | 'image/png' | 'image/webp' } | null>(null);
  const [receiptBusy, setReceiptBusy] = useState(false);
  const [copiedAccountKey, setCopiedAccountKey] = useState<string | null>(null);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Guest order history & live tracking (zero PII in localStorage)
  const [guestOrders, setGuestOrders] = useState<GuestOrderSummary[]>(() => getGuestOrders(slug));
  const [historyOpen, setHistoryOpen] = useState(false);
  const [activeTrackToken, setActiveTrackToken] = useState<string | null>(initialTrackToken || null);

  useEffect(() => {
    setGuestOrders(getGuestOrders(slug));
  }, [slug]);

  useEffect(() => {
    if (initialTrackToken) {
      setActiveTrackToken(initialTrackToken);
    }
  }, [initialTrackToken]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    getPublicMenuBySlug(slug)
      .then((res) => {
        if (active) setMenu(res);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug]);

  const activeTable = useMemo(
    () => menu?.tables.find((t) => t.qrSlug === tableSlug) || null,
    [menu, tableSlug]
  );

  const filteredProducts = useMemo(() => {
    if (!menu) return [];
    const q = search.trim().toLowerCase();
    return menu.products
      .filter((p) => (selectedCat === 'all' ? true : p.categoryId === selectedCat))
      .filter((p) => (menuTab === 'fast' ? (p.prepTimeMin ?? 20) <= 15 : true))
      .filter(
        (p) =>
          !q ||
          p.name.toLowerCase().includes(q) ||
          (p.description || '').toLowerCase().includes(q)
      );
  }, [menu, selectedCat, menuTab, search]);

  const deliveryEnabled = menu?.deliverySettings?.deliveryEnabled ?? true;

  const availablePaymentMethods = useMemo(() => {
    const ps = menu?.paymentSettings;
    const list: { key: PaymentMethod; label: string; sub: string; icon: React.ComponentType<{ className?: string }> }[] = [];
    if (!ps || ps.cashEnabled !== false) {
      list.push({
        key: 'cash',
        label: orderType === 'delivery' ? 'Cash on Delivery' : 'Cash at Restaurant',
        sub: 'Pay cash when receiving your order',
        icon: Banknote,
      });
    }
    if (ps?.easypaisaEnabled && ps.easypaisaAccountNumber) {
      list.push({
        key: 'easypaisa',
        label: 'Easypaisa',
        sub: 'Transfer & upload receipt for staff verification',
        icon: Smartphone,
      });
    }
    if (ps?.jazzcashEnabled && ps.jazzcashAccountNumber) {
      list.push({
        key: 'jazzcash',
        label: 'JazzCash',
        sub: 'Transfer & upload receipt for staff verification',
        icon: Smartphone,
      });
    }
    if (ps?.bankTransferEnabled && ps.accountNumberOrIban) {
      list.push({
        key: 'bank',
        label: 'Bank Transfer',
        sub: 'Transfer to restaurant bank & share receipt',
        icon: Building2,
      });
    }
    if (ps?.qrPaymentEnabled && ps.qrCodeUrl) {
      list.push({
        key: 'qr',
        label: 'QR Code Payment',
        sub: 'Scan QR to pay & attach screenshot',
        icon: QrCode,
      });
    }
    if (ps?.cardEnabled) {
      list.push({
        key: 'card',
        label: 'Card on Delivery / Counter',
        sub: 'Paid on physical POS machine (no online charge)',
        icon: CreditCard,
      });
    }
    if (ps?.onlinePaymentEnabled && !ps.easypaisaEnabled && !ps.jazzcashEnabled && !ps.qrPaymentEnabled) {
      list.push({
        key: 'online',
        label: 'Online Payment',
        sub: 'Manual verification after transfer',
        icon: Smartphone,
      });
    }
    if (list.length === 0) {
      list.push({
        key: 'cash',
        label: orderType === 'delivery' ? 'Cash on Delivery' : 'Cash at Restaurant',
        sub: 'Pay cash when receiving your order',
        icon: Banknote,
      });
    }
    return list;
  }, [menu?.paymentSettings, orderType]);

  const handleCopyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedAccountKey(key);
      setTimeout(() => setCopiedAccountKey(null), 1800);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const handleReceiptSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg('');
    setReceiptBusy(true);
    try {
      const compressed = await compressImageFile(file, { maxDim: 900, quality: 0.72 });
      setPaymentReceipt({ dataUrl: compressed.dataUrl, mimeType: compressed.mimeType });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not process receipt image.');
    } finally {
      setReceiptBusy(false);
    }
  };

  useEffect(() => {
    if (availablePaymentMethods.length > 0 && !availablePaymentMethods.some((m) => m.key === paymentMethod)) {
      setPaymentMethod(availablePaymentMethods[0].key);
    }
  }, [availablePaymentMethods, paymentMethod]);

  const rawSubtotal = useMemo(
    () => cart.reduce((sum, i) => sum + i.lineTotal, 0),
    [cart]
  );

  const deliveryFee = useMemo(
    () => calculateDeliveryFee(orderType, rawSubtotal, menu?.deliverySettings),
    [orderType, rawSubtotal, menu?.deliverySettings]
  );

  const minOrderAmount = orderType === 'delivery' ? Math.max(0, Number(menu?.deliverySettings?.minOrderAmount || 0)) : 0;
  const belowMinOrder = orderType === 'delivery' && minOrderAmount > 0 && rawSubtotal < minOrderAmount;
  const freeDeliveryThreshold = Math.max(0, Number(menu?.deliverySettings?.freeDeliveryThreshold || 0));

  const totals = useMemo(
    () => calculateOrderTotals(cart, 0, menu?.taxRate ?? 0, deliveryFee),
    [cart, menu?.taxRate, deliveryFee]
  );

  const eta = useMemo(
    () => calculateOrderEta(cart, menu?.products || [], orderType, menu?.deliverySettings),
    [cart, menu?.products, orderType, menu?.deliverySettings]
  );

  const cartCount = cart.reduce((s, i) => s + i.qty, 0);
  const activeGuestOrderCount = guestOrders.filter(
    (o) => !['completed', 'cancelled'].includes(o.lastKnownStatus)
  ).length;

  const openTracking = useCallback(
    (token: string) => {
      setHistoryOpen(false);
      setActiveTrackToken(token);
      try {
        const sp = new URLSearchParams(window.location.search);
        sp.set('menu', slug);
        sp.set('track', token);
        window.history.replaceState({}, '', `/?${sp.toString()}`);
      } catch {
        // ignore history error
      }
    },
    [slug]
  );

  const closeTracking = useCallback(() => {
    setActiveTrackToken(null);
    try {
      const sp = new URLSearchParams(window.location.search);
      sp.delete('track');
      const next = sp.toString();
      window.history.replaceState({}, '', next ? `/?${next}` : '/');
    } catch {
      // ignore history error
    }
  }, []);

  const handleTrackingStatusUpdate = useCallback(
    (token: string, status: OrderStatus) => {
      const next = updateGuestOrderStatus(slug, token, status);
      setGuestOrders(next);
    },
    [slug]
  );

  const openDetail = (p: PublicMenu['products'][0]) => {
    setDetailProd(p);
    setDetailTab('desc');
    setPickedVariant(p.variants?.[0]?.name || '');
    setPickedAddons([]);
  };

  const addDetailToCart = () => {
    if (!detailProd) return;
    const v = detailProd.variants?.find((x) => x.name === pickedVariant);
    const addons = (detailProd.addons || [])
      .filter((a) => pickedAddons.includes(a.name))
      .map((a) => ({ name: a.name, price: a.price }));
    const unit =
      detailProd.price + (v?.priceDelta || 0) + addons.reduce((s, a) => s + a.price, 0);
    setCart((prev) => [
      ...prev,
      {
        productId: detailProd.id,
        productName: detailProd.name,
        ...(detailProd.nameUr ? { productNameUr: detailProd.nameUr } : {}),
        unitPrice: detailProd.price,
        qty: 1,
        ...(v ? { variantName: v.name, variantDelta: v.priceDelta } : {}),
        ...(addons.length ? { addons } : {}),
        lineTotal: Math.round(unit),
      },
    ]);
    setDetailProd(null);
  };

  const submitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!menu) return;
    setErrorMsg('');
    if (menu.onlineOrderingEnabled === false) {
      setErrorMsg('Online ordering is currently paused by the restaurant.');
      return;
    }
    if (!custName.trim() || !custPhone.trim()) {
      setErrorMsg('Please enter your name and phone number.');
      return;
    }
    if (orderType === 'delivery' && !deliveryEnabled) {
      setErrorMsg('Delivery is currently unavailable. Please choose takeaway or dine-in.');
      return;
    }
    if (orderType === 'delivery' && (!custAddress.trim() || !deliveryArea.trim())) {
      setErrorMsg('Please provide your delivery address and area/location.');
      return;
    }
    if (belowMinOrder) {
      setErrorMsg(`Minimum order for delivery is ${formatCurrency(minOrderAmount, menu.currency)}.`);
      return;
    }
    setSubmitting(true);
    try {
      const pseudoRestaurant: Restaurant = {
        id: menu.restaurantId,
        name: menu.name,
        slug: menu.slug,
        currency: menu.currency,
        taxRate: menu.taxRate ?? 0,
        status: 'active',
        ownerUid: 'public',
        phone: menu.phone,
        address: menu.address,
        onlineOrderingEnabled: menu.onlineOrderingEnabled,
        paymentSettings: menu.paymentSettings,
        deliverySettings: menu.deliverySettings,
      };
      const created = await createRestaurantOrder({
        restaurant: pseudoRestaurant,
        source: 'qr_menu',
        orderType,
        tableId: orderType === 'dine_in' ? activeTable?.id : undefined,
        tableCode: orderType === 'dine_in' ? activeTable?.code : undefined,
        customerName: custName.trim(),
        customerPhone: custPhone.trim(),
        customerAddress: orderType === 'delivery' ? custAddress.trim() : undefined,
        deliveryArea: orderType === 'delivery' ? deliveryArea.trim() : undefined,
        deliveryInstructions: orderType === 'delivery' ? deliveryInstructions.trim() || undefined : undefined,
        items: cart,
        paymentMethod,
        paymentReference:
          isManualOnlinePaymentMethod(paymentMethod) && paymentReference.trim()
            ? paymentReference.trim()
            : undefined,
        paymentReceipt:
          isManualOnlinePaymentMethod(paymentMethod) && paymentReceipt
            ? paymentReceipt
            : undefined,
        notes: notes.trim() || undefined,
        actorName: custName.trim(),
        productsCatalog: menu.products as MenuProduct[],
      });

      if (created.trackingToken) {
        const saved = saveGuestOrder({
          token: created.trackingToken,
          orderNumber: created.orderNumber,
          restaurantSlug: menu.slug,
          restaurantName: menu.name,
          orderType: created.orderType,
          tableCode: created.tableCode,
          itemCount: created.items.reduce((s, i) => s + i.qty, 0),
          total: created.total,
          currency: menu.currency,
          orderedAt: created.orderedAt,
          lastKnownStatus: created.status,
        });
        setGuestOrders(saved);
        openTracking(created.trackingToken);
      }

      setCart([]);
      setNotes('');
      setDeliveryInstructions('');
      setPaymentReference('');
      setPaymentReceipt(null);
      setCartOpen(false);
    } catch (err) {
      console.error('QR order submit failed:', err);
      let rawMsg = err instanceof Error ? err.message : String(err);
      try {
        const parsed = JSON.parse(rawMsg) as { error?: string };
        if (parsed?.error) rawMsg = parsed.error;
      } catch {
        // non-JSON error message
      }
      let diagNote = '';
      let diagRestOnline: unknown = 'unknown';
      let diagStep = '';
      let diagOrderCreated = false;
      const diagIdx = rawMsg.indexOf(' | DIAG=');
      if (diagIdx !== -1) {
        try {
          const diag = JSON.parse(rawMsg.slice(diagIdx + 8)) as {
            step?: string;
            orderCreated?: boolean;
            rid?: string;
            paymentMethod?: string;
            paymentStatus?: string;
            hasReceipt?: boolean;
            receiptLen?: number;
            items?: number;
            restExists?: boolean | string;
            restOnline?: unknown;
            menuOnline?: unknown;
            failedChecks?: string[];
          };
          diagRestOnline = diag.restOnline;
          diagStep = diag.step || '';
          diagOrderCreated = Boolean(diag.orderCreated);
          if (diag.restOnline === false) {
            setErrorMsg(
              'Online orders are currently PAUSED in your restaurant settings (even if the menu preview was cached). Open QR Manager and click "Orders Paused" to switch it to "Orders Running".'
            );
            return;
          }
          const parts = [
            ...(diag.step ? [`step=${diag.step}`] : []),
            ...(diag.orderCreated ? ['orderSaved=yes'] : []),
            `store=${diag.rid}`,
            `restOnline=${String(diag.restOnline)}`,
            `menuOnline=${String(diag.menuOnline)}`,
            `restExists=${String(diag.restExists)}`,
            `method=${diag.paymentMethod}`,
            `status=${diag.paymentStatus}`,
            `receipt=${diag.hasReceipt ? `yes(${diag.receiptLen})` : 'no'}`,
            `items=${diag.items}`,
            ...(diag.failedChecks?.length ? [`checks=${diag.failedChecks.join(',')}`] : []),
          ];
          diagNote = ` (${parts.join(' · ')})`;
        } catch {
          // ignore malformed diag
        }
        rawMsg = rawMsg.slice(0, diagIdx);
      }
      const lower = rawMsg.toLowerCase();
      if (lower.includes('permission') || lower.includes('insufficient')) {
        if (diagOrderCreated && diagStep === 'order_tracking') {
          setErrorMsg(
            `Your order was received by the restaurant, but the live tracking link could not be created due to Firestore permissions.${diagNote}`
          );
        } else if (diagOrderCreated && diagStep === 'receipts') {
          setErrorMsg(
            `Your order was received by the restaurant, but the payment screenshot could not be saved. Please send your receipt to the restaurant directly.${diagNote}`
          );
        } else if (diagRestOnline === true) {
          setErrorMsg(`Order rejected by Firestore permissions.${diagNote}`);
        } else {
          setErrorMsg(
            `Order rejected by Firestore permissions. Make sure online orders are set to "Orders Running" in QR Manager and try again.${diagNote}`
          );
        }
      } else if (lower.includes('quota') || lower.includes('resource-exhausted')) {
        setErrorMsg('The restaurant system is temporarily busy. Please try again shortly or call to place your order.');
      } else if (lower.includes('maximum') || lower.includes('too large') || lower.includes('invalid-argument') || lower.includes('size')) {
        setErrorMsg(`Your order details or payment screenshot are too large. Try removing the screenshot and placing the order again.${diagNote}`);
      } else if (lower.includes('offline') || lower.includes('unavailable') || lower.includes('network')) {
        setErrorMsg('Network connection issue. Please check your internet and try again.');
      } else {
        setErrorMsg(`Could not submit your order: ${rawMsg.slice(0, 160)}${diagNote}`);
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F5F4FC]">
        <div className="h-36 bg-[#C8F3B9]" />
        <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6">
          <MenuGridSkeleton />
        </div>
      </div>
    );
  }

  if (!menu) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#F5F4FC] p-6 text-center">
        <h1 className="font-display text-2xl font-bold text-[#1B1B2F]">Menu not found</h1>
        <p className="mt-2 max-w-sm text-sm text-[#5F627A]">
          The restaurant menu hasn&apos;t been published yet. Sign in to initialize The Olive Kitchen demo menu.
        </p>
        <button
          type="button"
          onClick={onExit}
          className="btn-press mt-6 min-h-[44px] rounded-2xl bg-[#7E75E6] px-6 text-sm font-bold text-white"
        >
          Back to AiViQo
        </button>
      </div>
    );
  }

  const macroPct = (g: number, total: number) =>
    total > 0 ? Math.min(100, Math.round((g / total) * 100)) : 0;

  return (
    <div className="min-h-screen bg-[#F5F4FC] pb-24">
      {/* Pastel Mint Header */}
      <header className="bg-[#C8F3B9] px-4 pt-4 pb-6 sm:px-6">
        <div className="mx-auto max-w-5xl">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
              <button
                type="button"
                onClick={onExit}
                aria-label="Back"
                className="btn-press flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-[#1B1B2F] shadow-soft"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
              <div className="min-w-0">
                <h1 className="truncate font-display text-lg font-extrabold text-[#1B1B2F] sm:text-xl">
                  {menu.name}
                </h1>
                <p className="truncate text-[11px] font-medium text-[#2E4D28] sm:text-xs">
                  {activeTable
                    ? `Table ${activeTable.code} · ${activeTable.label}`
                    : menu.operatingHours || 'Fresh Daily'}
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={() => setHistoryOpen(true)}
                aria-label="My Orders"
                className="btn-press relative flex h-10 items-center gap-1.5 rounded-full bg-white px-3 text-xs font-bold text-[#1B1B2F] shadow-soft hover:bg-[#F5F4FC]"
              >
                <History className="h-4 w-4 text-[#655BD6]" />
                <span className="hidden sm:inline">My Orders</span>
                {activeGuestOrderCount > 0 && (
                  <span className="flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#7E75E6] px-1 font-mono text-[10px] font-bold text-white tabular-nums">
                    {activeGuestOrderCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setShowSearch((s) => !s)}
                aria-label="Search menu"
                className="btn-press flex h-10 w-10 items-center justify-center rounded-full bg-[#B0E69E] text-[#1B1B2F] hover:bg-white"
              >
                <Search className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={() => setCartOpen(true)}
                aria-label="Open cart"
                className="btn-press relative flex h-10 items-center gap-1.5 rounded-full bg-[#1B1B2F] px-3.5 text-xs font-bold text-white shadow-soft sm:px-4"
              >
                <ShoppingBag className="h-4 w-4" />
                <span className="font-mono tabular-nums">{cartCount}</span>
              </button>
            </div>
          </div>

          {showSearch && (
            <input
              type="search"
              autoFocus
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search dishes, flavors..."
              className="mt-4 min-h-[42px] w-full rounded-2xl bg-white px-4 text-sm text-[#1B1B2F] shadow-xs focus:outline-none"
            />
          )}

          {/* Active Order Banner */}
          {activeGuestOrderCount > 0 && (
            <button
              type="button"
              onClick={() => {
                const latestActive = guestOrders.find(
                  (o) => !['completed', 'cancelled'].includes(o.lastKnownStatus)
                );
                if (latestActive) openTracking(latestActive.token);
              }}
              className="btn-press mt-4 flex w-full items-center justify-between gap-3 rounded-2xl bg-white/95 px-4 py-3 text-left shadow-soft"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="flex h-2.5 w-2.5 shrink-0 rounded-full bg-[#7E75E6]" />
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-[#1B1B2F]">
                    Track active order{' '}
                    {
                      guestOrders.find(
                        (o) => !['completed', 'cancelled'].includes(o.lastKnownStatus)
                      )?.orderNumber
                    }
                  </p>
                  <p className="text-[11px] text-[#5F627A]">
                    Tap for live kitchen status updates
                  </p>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 shrink-0 text-[#655BD6]" />
            </button>
          )}

          {/* Horizontal Category Photo Chips */}
          <div className="no-scrollbar mt-5 flex gap-2.5 overflow-x-auto pb-1 sm:gap-3">
            <button
              type="button"
              onClick={() => setSelectedCat('all')}
              className={`btn-press flex w-20 shrink-0 flex-col items-center rounded-2xl bg-white p-1.5 sm:w-24 ${
                selectedCat === 'all' ? 'ring-2 ring-[#7E75E6]' : ''
              }`}
            >
              <div className="flex h-14 w-full items-center justify-center rounded-xl bg-[#EAE7FD] font-display text-xs font-extrabold text-[#4E46C6] sm:h-16">
                All
              </div>
              <span className="mt-1.5 text-[11px] font-bold text-[#1B1B2F]">All Dishes</span>
            </button>
            {menu.categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCat(cat.id)}
                className={`btn-press flex w-20 shrink-0 flex-col items-center rounded-2xl bg-white p-1.5 sm:w-24 ${
                  selectedCat === cat.id ? 'ring-2 ring-[#7E75E6]' : ''
                }`}
              >
                <FoodImage
                  src={cat.imageUrl}
                  alt={cat.name}
                  className="h-14 w-full rounded-xl sm:h-16"
                />
                <span className="mt-1.5 w-full truncate text-center text-[11px] font-bold text-[#1B1B2F]">
                  {cat.name}
                </span>
              </button>
            ))}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 sm:px-6 animate-page-in">
        {/* Clean Underline Tabs */}
        <div className="mb-5 flex rounded-b-2xl border-b border-[#EAE9F4] bg-white px-4 sm:mb-6">
          <button
            type="button"
            onClick={() => setMenuTab('all')}
            className={`flex-1 border-b-2 py-3.5 text-center text-xs font-bold transition-colors ${
              menuTab === 'all'
                ? 'border-[#7E75E6] text-[#1B1B2F]'
                : 'border-transparent text-[#5F627A]'
            }`}
          >
            Full Menu
          </button>
          <button
            type="button"
            onClick={() => setMenuTab('fast')}
            className={`flex-1 border-b-2 py-3.5 text-center text-xs font-bold transition-colors ${
              menuTab === 'fast'
                ? 'border-[#7E75E6] text-[#1B1B2F]'
                : 'border-transparent text-[#5F627A]'
            }`}
          >
            Quick Prep (≤15m)
          </button>
        </div>

        {/* Cover Banner */}
        {menu.coverUrl && selectedCat === 'all' && (
          <div className="relative mb-5 overflow-hidden rounded-3xl bg-white sm:mb-6">
            <FoodImage
              src={menu.coverUrl}
              alt={menu.name}
              eager
              className="h-40 w-full sm:h-56"
            />
            <div className="absolute inset-0 flex flex-col justify-end bg-gradient-to-t from-black/75 via-black/25 to-transparent p-4 text-white sm:p-5">
              <p className="text-xs font-medium text-white/85">{menu.address}</p>
              <p className="mt-1 font-display text-lg font-extrabold sm:text-xl">{menu.name}</p>
            </div>
          </div>
        )}

        {/* Dish Grid */}
        {filteredProducts.length === 0 ? (
          <div className="rounded-3xl bg-white px-6 py-12 text-center shadow-soft">
            <p className="font-display text-base font-bold text-[#1B1B2F]">No dishes match</p>
            <p className="mt-1 text-xs text-[#5F627A]">
              Try selecting another category or clearing your search filter.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filteredProducts.map((p) => (
              <button
                key={p.id}
                type="button"
                disabled={!p.available}
                onClick={() => openDetail(p)}
                className={`btn-press group flex flex-col overflow-hidden rounded-[24px] bg-white text-left shadow-soft hover:-translate-y-0.5 hover:ring-2 hover:ring-[#C8F3B9] ${
                  !p.available ? 'cursor-not-allowed opacity-50' : ''
                }`}
              >
                <div className="relative">
                  <FoodImage src={p.imageUrl} alt={p.name} className="aspect-[4/3] w-full" />
                  {p.calories ? (
                    <span className="absolute bottom-2.5 left-2.5 inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-bold text-[#1B1B2F] shadow-xs">
                      <Flame className="h-3 w-3 text-[#E87A2A]" />
                      {p.calories} kcal
                    </span>
                  ) : null}
                  <span className="absolute bottom-2.5 right-2.5 flex h-8 w-8 items-center justify-center rounded-full bg-white text-[#1B1B2F] shadow-soft">
                    <Bookmark className="h-3.5 w-3.5" />
                  </span>
                </div>
                <div className="flex flex-1 flex-col justify-between p-4">
                  <div>
                    <h2 className="line-clamp-1 font-display text-base font-extrabold text-[#1B1B2F]">
                      {p.name}
                    </h2>
                    {p.nameUr && <p className="text-xs font-medium text-[#7E75E6]">{p.nameUr}</p>}
                    <p className="mt-1 line-clamp-2 text-xs text-[#5F627A]">{p.description}</p>
                  </div>
                  <div className="mt-3 flex items-center justify-between border-t border-[#F2F1FA] pt-2.5">
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#FDEED4] px-3 py-1 font-mono text-xs font-extrabold text-[#8A4B08] tabular-nums">
                      <Flame className="h-3 w-3 text-[#E87A2A]" />
                      {formatCurrency(p.price, menu.currency)}
                    </span>
                    <span className="rounded-full bg-[#EAE7FD] px-3 py-1 text-xs font-bold text-[#4E46C6]">
                      {p.available ? 'Add' : 'Sold out'}
                    </span>
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}
      </main>

      {/* Floating Bottom Cart Bar */}
      {cartCount > 0 && !cartOpen && !activeTrackToken && (
        <div className="fixed bottom-4 left-4 right-4 z-30 mx-auto max-w-md pb-safe">
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="btn-press flex min-h-[54px] w-full items-center justify-between rounded-full bg-[#EE6C9C] px-6 text-sm font-bold text-white shadow-dock hover:bg-[#E1588B]"
          >
            <span>
              {cartCount} item{cartCount > 1 ? 's' : ''} in order
            </span>
            <span className="font-mono tabular-nums">
              {formatCurrency(totals.total, menu.currency)} →
            </span>
          </button>
        </div>
      )}

      {/* Dish Detail Modal */}
      <Modal
        open={Boolean(detailProd)}
        onClose={() => setDetailProd(null)}
        title={detailProd?.name || ''}
        subtitle={detailProd?.nameUr}
      >
        {detailProd &&
          (() => {
            const prot = detailProd.proteinG ?? 24;
            const carb = detailProd.carbsG ?? 35;
            const fat = detailProd.fatG ?? 18;
            const sumMacro = prot + carb + fat;
            return (
              <div className="space-y-5">
                <FoodImage
                  src={detailProd.imageUrl}
                  alt={detailProd.name}
                  className="aspect-[16/10] w-full rounded-3xl"
                />

                <div className="flex flex-wrap justify-center gap-2 text-xs font-bold">
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#FEF0E3] px-3 py-1 text-[#C25713]">
                    <Flame className="h-3.5 w-3.5" /> {detailProd.calories ?? 420} kcal
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#FAEBF2] px-3 py-1 text-[#B83268]">
                    <Clock className="h-3.5 w-3.5" /> {detailProd.prepTimeMin ?? 15} min
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#EAE7FD] px-3 py-1 text-[#4E46C6]">
                    <Users className="h-3.5 w-3.5" /> Serves {detailProd.servings ?? 1}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
                  {[
                    {
                      label: 'Protein',
                      grams: `${prot}g`,
                      pct: macroPct(prot, sumMacro),
                      bg: 'bg-[#FAEBF2]',
                      stroke: '#E86B9D',
                    },
                    {
                      label: 'Carbs',
                      grams: `${carb}g`,
                      pct: macroPct(carb, sumMacro),
                      bg: 'bg-[#ECF8EC]',
                      stroke: '#68D258',
                    },
                    {
                      label: 'Fat',
                      grams: `${fat}g`,
                      pct: macroPct(fat, sumMacro),
                      bg: 'bg-[#FEF0E3]',
                      stroke: '#F08A2E',
                    },
                  ].map((m) => (
                    <div
                      key={m.label}
                      className={`flex flex-col items-center rounded-3xl ${m.bg} p-2.5 sm:p-3`}
                    >
                      <div className="relative h-14 w-14">
                        <svg viewBox="0 0 60 60" className="h-full w-full -rotate-90">
                          <circle cx="30" cy="30" r="24" fill="none" stroke="#FFFFFF" strokeWidth="5" />
                          <circle
                            cx="30"
                            cy="30"
                            r="24"
                            fill="none"
                            stroke={m.stroke}
                            strokeWidth="5"
                            strokeDasharray={`${(m.pct / 100) * 150.8} 150.8`}
                            strokeLinecap="round"
                          />
                        </svg>
                        <div className="absolute inset-0 flex flex-col items-center justify-center text-[10px] font-bold text-[#1B1B2F]">
                          <span>{m.pct}%</span>
                          <span className="font-normal opacity-80">{m.grams}</span>
                        </div>
                      </div>
                      <span className="mt-1.5 text-xs font-bold text-[#1B1B2F]">{m.label}</span>
                    </div>
                  ))}
                </div>

                <div className="flex border-b border-[#EAE9F4] text-xs font-bold">
                  {(
                    [
                      ['desc', 'Description'],
                      ['options', 'Options'],
                      ['addons', 'Add-ons'],
                    ] as const
                  ).map(([k, lbl]) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setDetailTab(k)}
                      className={`flex-1 border-b-2 pb-2.5 transition-colors ${
                        detailTab === k
                          ? 'border-[#7E75E6] text-[#1B1B2F]'
                          : 'border-transparent text-[#5F627A]'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>

                {detailTab === 'desc' && (
                  <p className="text-sm leading-relaxed text-[#5F627A]">{detailProd.description}</p>
                )}

                {detailTab === 'options' && (
                  <div className="space-y-2">
                    {(detailProd.variants || []).length === 0 ? (
                      <p className="text-xs text-[#5F627A]">Standard serving only.</p>
                    ) : (
                      detailProd.variants!.map((v) => (
                        <button
                          key={v.id}
                          type="button"
                          onClick={() => setPickedVariant(v.name)}
                          className={`btn-press flex w-full items-center justify-between rounded-2xl border px-4 py-3 text-xs font-semibold ${
                            pickedVariant === v.name
                              ? 'border-[#7E75E6] bg-[#EAE7FD] text-[#4E46C6]'
                              : 'border-[#EAE9F4]'
                          }`}
                        >
                          <span>{v.name}</span>
                          <span className="font-mono tabular-nums">
                            {v.priceDelta === 0
                              ? 'Included'
                              : `+${formatCurrency(v.priceDelta, menu.currency)}`}
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                )}

                {detailTab === 'addons' && (
                  <div className="space-y-2">
                    {(detailProd.addons || []).length === 0 ? (
                      <p className="text-xs text-[#5F627A]">No optional extras.</p>
                    ) : (
                      detailProd.addons!.map((a) => {
                        const on = pickedAddons.includes(a.name);
                        return (
                          <button
                            key={a.id}
                            type="button"
                            onClick={() =>
                              setPickedAddons((prev) =>
                                on ? prev.filter((x) => x !== a.name) : [...prev, a.name]
                              )
                            }
                            className={`btn-press flex w-full items-center justify-between rounded-2xl border px-4 py-3 text-xs font-semibold ${
                              on
                                ? 'border-[#1F7A3E] bg-[#ECF8EC] text-[#1F7A3E]'
                                : 'border-[#EAE9F4]'
                            }`}
                          >
                            <span>{a.name}</span>
                            <span className="font-mono tabular-nums">
                              +{formatCurrency(a.price, menu.currency)}
                            </span>
                          </button>
                        );
                      })
                    )}
                  </div>
                )}

                <button
                  type="button"
                  onClick={addDetailToCart}
                  className="btn-press min-h-[48px] w-full rounded-2xl bg-[#EE6C9C] text-sm font-bold text-white hover:bg-[#E1588B]"
                >
                  {(() => {
                    const v = detailProd.variants?.find((x) => x.name === pickedVariant);
                    const addonsSum = (detailProd.addons || [])
                      .filter((a) => pickedAddons.includes(a.name))
                      .reduce((s, a) => s + a.price, 0);
                    const liveUnit = Math.max(0, detailProd.price + (v?.priceDelta || 0) + addonsSum);
                    return `Add to Order · ${formatCurrency(liveUnit, menu.currency)}`;
                  })()}
                </button>
              </div>
            );
          })()}
      </Modal>

      {/* Cart & Checkout Modal */}
      <Modal open={cartOpen} onClose={() => setCartOpen(false)} title="Your Order">
        <form onSubmit={submitOrder} className="space-y-4">
          <div className={`grid gap-1 rounded-2xl bg-[#F5F4FC] p-1 ${deliveryEnabled ? 'grid-cols-3' : 'grid-cols-2'}`}>
            {(['dine_in', 'takeaway', ...(deliveryEnabled ? ['delivery'] : [])] as OrderType[]).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setOrderType(t)}
                className={`min-h-[38px] rounded-xl text-xs font-bold capitalize transition-colors ${
                  orderType === t ? 'bg-white text-[#655BD6] shadow-xs' : 'text-[#5F627A]'
                }`}
              >
                {t.replace('_', ' ')}
              </button>
            ))}
          </div>

          {cart.length > 0 && (
            <div className="flex items-center justify-between rounded-2xl bg-[#EAE7FD]/70 px-3.5 py-2.5 text-xs">
              <span className="inline-flex items-center gap-1.5 font-bold text-[#4E46C6]">
                <Clock className="h-3.5 w-3.5" />
                Estimated {orderType === 'delivery' ? 'Delivery' : 'Ready'} Time
              </span>
              <span className="font-mono font-extrabold text-[#1B1B2F]">{eta.label}</span>
            </div>
          )}

          <div className="space-y-2 border-y border-[#F2F1FA] py-3">
            {cart.length === 0 ? (
              <p className="py-4 text-center text-xs text-[#5F627A]">Your cart is empty.</p>
            ) : (
              cart.map((item, idx) => (
                <div key={idx} className="flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <p className="truncate font-bold text-[#1B1B2F]">{item.productName}</p>
                    {(item.variantName || (item.addons && item.addons.length > 0)) && (
                      <p className="truncate text-[11px] text-[#655BD6]">
                        {item.variantName ? item.variantName : ''}
                        {item.variantName && item.addons?.length ? ' · ' : ''}
                        {item.addons?.map((a) => `+${a.name}`).join(', ')}
                      </p>
                    )}
                    <p className="font-mono text-[#5F627A]">
                      {formatCurrency(item.lineTotal, menu.currency)}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setCart((prev) =>
                          prev
                            .map((x, i) =>
                              i === idx
                                ? {
                                    ...x,
                                    qty: x.qty - 1,
                                    lineTotal: Math.round((x.lineTotal / x.qty) * (x.qty - 1)),
                                  }
                                : x
                            )
                            .filter((x) => x.qty > 0)
                        )
                      }
                      className="btn-press flex h-8 w-8 items-center justify-center rounded-lg bg-[#F5F4FC]"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="w-5 text-center font-mono font-bold tabular-nums">
                      {item.qty}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setCart((prev) =>
                          prev.map((x, i) =>
                            i === idx
                              ? {
                                  ...x,
                                  qty: x.qty + 1,
                                  lineTotal: Math.round((x.lineTotal / x.qty) * (x.qty + 1)),
                                }
                              : x
                          )
                        )
                      }
                      className="btn-press flex h-8 w-8 items-center justify-center rounded-lg bg-[#F5F4FC]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <input
              type="text"
              required
              value={custName}
              onChange={(e) => setCustName(e.target.value)}
              placeholder="Your full name *"
              className="min-h-[42px] rounded-xl border border-[#EAE9F4] bg-[#F5F4FC] px-3.5 text-sm focus:border-[#7E75E6] focus:bg-white focus:outline-none"
            />
            <input
              type="tel"
              required
              value={custPhone}
              onChange={(e) => setCustPhone(e.target.value)}
              placeholder="Phone number *"
              className="min-h-[42px] rounded-xl border border-[#EAE9F4] bg-[#F5F4FC] px-3.5 text-sm focus:border-[#7E75E6] focus:bg-white focus:outline-none"
            />
          </div>

          {orderType === 'delivery' && (
            <div className="space-y-2.5 rounded-2xl border border-[#EAE9F4] bg-[#FAF9FE] p-3">
              <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#655BD6]">
                <Truck className="h-3.5 w-3.5" /> Delivery Details
              </p>
              <input
                type="text"
                required
                value={custAddress}
                onChange={(e) => setCustAddress(e.target.value)}
                placeholder="House / Street / Building address *"
                className="min-h-[40px] w-full rounded-xl border border-[#EAE9F4] bg-white px-3 text-xs focus:border-[#7E75E6] focus:outline-none"
              />
              <input
                type="text"
                required
                value={deliveryArea}
                onChange={(e) => setDeliveryArea(e.target.value)}
                placeholder={
                  menu.deliverySettings?.serviceAreas
                    ? `Area / Location * (e.g. ${menu.deliverySettings.serviceAreas.split(',')[0].trim()})`
                    : 'Area / Neighborhood / Location *'
                }
                className="min-h-[40px] w-full rounded-xl border border-[#EAE9F4] bg-white px-3 text-xs focus:border-[#7E75E6] focus:outline-none"
              />
              <input
                type="text"
                value={deliveryInstructions}
                onChange={(e) => setDeliveryInstructions(e.target.value)}
                placeholder="Delivery instructions (gate code, landmark — optional)"
                className="min-h-[40px] w-full rounded-xl border border-[#EAE9F4] bg-white px-3 text-xs focus:border-[#7E75E6] focus:outline-none"
              />
            </div>
          )}

          {/* Payment Method Selection */}
          <div className="space-y-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#5F627A]">
              Payment Method
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {availablePaymentMethods.map((m) => {
                const Icon = m.icon;
                const active = paymentMethod === m.key;
                return (
                  <button
                    key={m.key}
                    type="button"
                    onClick={() => setPaymentMethod(m.key)}
                    className={`flex items-start gap-2.5 rounded-2xl border p-3 text-left transition-colors ${
                      active
                        ? 'border-[#7E75E6] bg-[#EAE7FD]/70 text-[#1B1B2F]'
                        : 'border-[#EAE9F4] bg-white text-[#5F627A] hover:bg-[#FAF9FE]'
                    }`}
                  >
                    <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${active ? 'text-[#655BD6]' : 'text-[#8A8DA4]'}`} />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#1B1B2F]">{m.label}</p>
                      <p className="text-[10px] leading-snug text-[#5F627A]">{m.sub}</p>
                    </div>
                  </button>
                );
              })}
            </div>

            {isManualOnlinePaymentMethod(paymentMethod) && menu.paymentSettings && (
              <div className="rounded-2xl border border-[#DCD8FC] bg-[#F5F4FC] p-3.5 text-xs space-y-2.5">
                {paymentMethod === 'easypaisa' && (
                  <>
                    <p className="font-bold text-[#1F7A3E]">Easypaisa Payment Details</p>
                    {menu.paymentSettings.easypaisaAccountName && (
                      <p><span className="text-[#5F627A]">Account Title:</span> <span className="font-semibold text-[#1B1B2F]">{menu.paymentSettings.easypaisaAccountName}</span></p>
                    )}
                    {menu.paymentSettings.easypaisaAccountNumber && (
                      <div className="flex items-center justify-between gap-2 rounded-xl bg-white px-3 py-2 border border-[#EAE9F4]">
                        <span className="font-mono font-bold text-[#1B1B2F] select-all">{menu.paymentSettings.easypaisaAccountNumber}</span>
                        <button type="button" onClick={() => handleCopyText('easypaisa', menu.paymentSettings!.easypaisaAccountNumber!)} className="inline-flex items-center gap-1 text-[11px] font-bold text-[#4E46C6]">
                          {copiedAccountKey === 'easypaisa' ? <Check className="h-3.5 w-3.5 text-[#1F7A3E]" /> : <Copy className="h-3.5 w-3.5" />}
                          {copiedAccountKey === 'easypaisa' ? 'Copied' : 'Copy'}
                        </button>
                      </div>
                    )}
                    {menu.paymentSettings.easypaisaQrUrl && (
                      <img src={menu.paymentSettings.easypaisaQrUrl} alt="Easypaisa QR" className="mx-auto h-40 w-40 rounded-xl border border-[#EAE9F4] bg-white object-contain p-1.5" />
                    )}
                    {menu.paymentSettings.easypaisaInstructions && (
                      <p className="text-[11px] text-[#5F627A]">{menu.paymentSettings.easypaisaInstructions}</p>
                    )}
                  </>
                )}

                {paymentMethod === 'jazzcash' && (
                  <>
                    <p className="font-bold text-[#B83268]">JazzCash Payment Details</p>
                    {menu.paymentSettings.jazzcashAccountName && (
                      <p><span className="text-[#5F627A]">Account Title:</span> <span className="font-semibold text-[#1B1B2F]">{menu.paymentSettings.jazzcashAccountName}</span></p>
                    )}
                    {menu.paymentSettings.jazzcashAccountNumber && (
                      <div className="flex items-center justify-between gap-2 rounded-xl bg-white px-3 py-2 border border-[#EAE9F4]">
                        <span className="font-mono font-bold text-[#1B1B2F] select-all">{menu.paymentSettings.jazzcashAccountNumber}</span>
                        <button type="button" onClick={() => handleCopyText('jazzcash', menu.paymentSettings!.jazzcashAccountNumber!)} className="inline-flex items-center gap-1 text-[11px] font-bold text-[#4E46C6]">
                          {copiedAccountKey === 'jazzcash' ? <Check className="h-3.5 w-3.5 text-[#1F7A3E]" /> : <Copy className="h-3.5 w-3.5" />}
                          {copiedAccountKey === 'jazzcash' ? 'Copied' : 'Copy'}
                        </button>
                      </div>
                    )}
                    {menu.paymentSettings.jazzcashQrUrl && (
                      <img src={menu.paymentSettings.jazzcashQrUrl} alt="JazzCash QR" className="mx-auto h-40 w-40 rounded-xl border border-[#EAE9F4] bg-white object-contain p-1.5" />
                    )}
                    {menu.paymentSettings.jazzcashInstructions && (
                      <p className="text-[11px] text-[#5F627A]">{menu.paymentSettings.jazzcashInstructions}</p>
                    )}
                  </>
                )}

                {paymentMethod === 'bank' && (
                  <>
                    <p className="font-bold text-[#4E46C6]">Bank Transfer Details</p>
                    {menu.paymentSettings.bankName && (
                      <p><span className="text-[#5F627A]">Bank:</span> <span className="font-semibold text-[#1B1B2F]">{menu.paymentSettings.bankName}</span></p>
                    )}
                    {menu.paymentSettings.accountHolderName && (
                      <p><span className="text-[#5F627A]">Account Title:</span> <span className="font-semibold text-[#1B1B2F]">{menu.paymentSettings.accountHolderName}</span></p>
                    )}
                    {menu.paymentSettings.bankBranch && (
                      <p><span className="text-[#5F627A]">Branch:</span> <span className="font-semibold text-[#1B1B2F]">{menu.paymentSettings.bankBranch}</span></p>
                    )}
                    {menu.paymentSettings.accountNumberOrIban && (
                      <div className="flex items-center justify-between gap-2 rounded-xl bg-white px-3 py-2 border border-[#EAE9F4]">
                        <span className="font-mono font-bold text-[#1B1B2F] select-all truncate">{menu.paymentSettings.accountNumberOrIban}</span>
                        <button type="button" onClick={() => handleCopyText('bank', menu.paymentSettings!.accountNumberOrIban!)} className="shrink-0 inline-flex items-center gap-1 text-[11px] font-bold text-[#4E46C6]">
                          {copiedAccountKey === 'bank' ? <Check className="h-3.5 w-3.5 text-[#1F7A3E]" /> : <Copy className="h-3.5 w-3.5" />}
                          {copiedAccountKey === 'bank' ? 'Copied' : 'Copy'}
                        </button>
                      </div>
                    )}
                    {menu.paymentSettings.bankInstructions && (
                      <p className="text-[11px] text-[#5F627A]">{menu.paymentSettings.bankInstructions}</p>
                    )}
                  </>
                )}

                {paymentMethod === 'qr' && (
                  <>
                    <p className="font-bold text-[#4E46C6]">Scan QR Code to Pay</p>
                    {menu.paymentSettings.qrAccountName && (
                      <p><span className="text-[#5F627A]">Receiver:</span> <span className="font-semibold text-[#1B1B2F]">{menu.paymentSettings.qrAccountName}</span></p>
                    )}
                    {menu.paymentSettings.qrCodeUrl && (
                      <img src={menu.paymentSettings.qrCodeUrl} alt="Payment QR Code" className="mx-auto h-44 w-44 rounded-xl border border-[#EAE9F4] bg-white object-contain p-2" />
                    )}
                    {menu.paymentSettings.qrInstructions && (
                      <p className="text-[11px] text-[#5F627A]">{menu.paymentSettings.qrInstructions}</p>
                    )}
                  </>
                )}

                {paymentMethod === 'online' && (
                  <>
                    <p className="font-bold text-[#B83268]">Online Payment Instructions</p>
                    <p className="text-[11px] text-[#5F627A]">
                      {menu.paymentSettings.onlineInstructions || 'Please transfer using the restaurant wallet details and enter your transaction reference below.'}
                    </p>
                  </>
                )}

                <input
                  type="text"
                  value={paymentReference}
                  onChange={(e) => setPaymentReference(e.target.value)}
                  placeholder="Transaction ID / reference (optional)"
                  className="min-h-[38px] w-full rounded-xl border border-[#DCD8FC] bg-white px-3 text-xs focus:border-[#7E75E6] focus:outline-none"
                />

                {/* Real receipt / screenshot uploader */}
                <div className="space-y-1.5">
                  <span className="text-[11px] font-semibold text-[#1B1B2F]">Upload Payment Receipt / Screenshot (optional)</span>
                  {paymentReceipt ? (
                    <div className="flex items-center gap-3 rounded-xl border border-[#EAE9F4] bg-white p-2">
                      <img src={paymentReceipt.dataUrl} alt="Uploaded receipt preview" className="h-14 w-14 rounded-lg object-cover border border-[#EAE9F4]" />
                      <div className="min-w-0 flex-1">
                        <p className="text-[11px] font-bold text-[#1F7A3E]">Receipt attached</p>
                        <p className="text-[10px] text-[#5F627A]">Status will be Awaiting Verification</p>
                      </div>
                      <button type="button" onClick={() => setPaymentReceipt(null)} className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#FDECEC] px-2.5 text-[11px] font-bold text-[#B42318]">
                        <Trash2 className="h-3.5 w-3.5" /> Remove
                      </button>
                    </div>
                  ) : (
                    <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[#C7C2F5] bg-white px-3 py-2.5 text-xs font-bold text-[#4E46C6] hover:bg-[#FAF9FE]">
                      {receiptBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                      <span>{receiptBusy ? 'Preparing screenshot...' : 'Attach Payment Screenshot'}</span>
                      <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={handleReceiptSelect} />
                    </label>
                  )}
                </div>

                <p className="rounded-xl bg-[#FEF7E0] px-2.5 py-1.5 text-[10px] font-semibold text-[#9C6500]">
                  Uploading a receipt does not mark the order paid automatically. Restaurant staff will verify your payment manually.
                </p>
              </div>
            )}
          </div>

          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Kitchen notes / special requests (optional)"
            className="min-h-[42px] w-full rounded-xl border border-[#EAE9F4] bg-[#F5F4FC] px-3.5 text-sm focus:border-[#7E75E6] focus:bg-white focus:outline-none"
          />

          {/* Full Pricing Breakdown */}
          <div className="space-y-1.5 rounded-2xl bg-[#F5F4FC] p-3.5 text-xs">
            <div className="flex justify-between text-[#5F627A]">
              <span>Subtotal (incl. options &amp; add-ons)</span>
              <span className="font-mono tabular-nums">
                {formatCurrency(totals.subtotal, menu.currency)}
              </span>
            </div>
            <div className="flex justify-between text-[#5F627A]">
              <span>Tax ({menu.taxRate ?? 0}%)</span>
              <span className="font-mono tabular-nums">
                {formatCurrency(totals.taxAmount, menu.currency)}
              </span>
            </div>
            {orderType === 'delivery' && (
              <div className="flex justify-between text-[#5F627A]">
                <span>Delivery Fee</span>
                <span className={`font-mono font-bold tabular-nums ${deliveryFee === 0 ? 'text-[#1F7A3E]' : ''}`}>
                  {deliveryFee === 0 ? 'FREE' : formatCurrency(deliveryFee, menu.currency)}
                </span>
              </div>
            )}
            {orderType === 'delivery' && freeDeliveryThreshold > 0 && rawSubtotal < freeDeliveryThreshold && (
              <p className="text-[10px] font-semibold text-[#655BD6]">
                Add {formatCurrency(freeDeliveryThreshold - rawSubtotal, menu.currency)} more for free delivery!
              </p>
            )}
            <div className="flex justify-between border-t border-[#E6E4F2] pt-2 text-sm font-extrabold text-[#1B1B2F]">
              <span>Total</span>
              <span className="font-mono tabular-nums">
                {formatCurrency(totals.total, menu.currency)}
              </span>
            </div>
          </div>

          {belowMinOrder && (
            <p className="rounded-xl bg-[#FEF7E0] px-3 py-2 text-xs font-semibold text-[#9C6500]">
              Minimum order for delivery is {formatCurrency(minOrderAmount, menu.currency)}.
            </p>
          )}

          {errorMsg && <p className="text-xs font-semibold text-[#B42318]">{errorMsg}</p>}

          <button
            type="submit"
            disabled={submitting || cart.length === 0 || menu.onlineOrderingEnabled === false || belowMinOrder}
            className="btn-press inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-[#7E75E6] text-sm font-bold text-white shadow-soft hover:bg-[#655BD6] disabled:opacity-50"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            {submitting
              ? 'Submitting Order...'
              : menu.onlineOrderingEnabled !== false
              ? `Place Order · ${formatCurrency(totals.total, menu.currency)}`
              : 'Online Orders Paused'}
          </button>
        </form>
      </Modal>

      {/* Guest Order History Modal (zero login required) */}
      <Modal
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        title="My Orders"
        subtitle={`Saved on this device for ${menu.name}`}
      >
        {guestOrders.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-10 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EAE7FD] text-[#655BD6]">
              <History className="h-6 w-6" />
            </div>
            <p className="mt-3 font-display text-sm font-bold text-[#1B1B2F]">No orders yet</p>
            <p className="mt-1 max-w-xs text-xs text-[#5F627A]">
              Once you place an order, it will appear here so you can track its status live without creating an account.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {guestOrders.map((ord) => (
              <button
                key={ord.token}
                type="button"
                onClick={() => openTracking(ord.token)}
                className="btn-press flex w-full items-center justify-between gap-3 rounded-2xl border border-[#EAE9F4] bg-white p-3.5 text-left hover:border-[#CCC6FC] hover:bg-[#FAF9FE]"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm font-extrabold text-[#1B1B2F] tabular-nums">
                      #{ord.orderNumber}
                    </span>
                    <span
                      className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${getStatusBadgeClass(ord.lastKnownStatus)}`}
                    >
                      {getStatusLabel(ord.lastKnownStatus)}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-[#5F627A] tabular-nums">
                    {ord.itemCount} item{ord.itemCount === 1 ? '' : 's'} ·{' '}
                    {formatShortDate(ord.orderedAt)} · {formatTime(ord.orderedAt)}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <span className="font-mono text-xs font-bold text-[#1B1B2F] tabular-nums">
                    {formatCurrency(ord.total, ord.currency)}
                  </span>
                  <ChevronRight className="h-4 w-4 text-[#8A8DA4]" />
                </div>
              </button>
            ))}
          </div>
        )}
      </Modal>

      {/* Live Order Tracking Modal */}
      <Modal
        open={Boolean(activeTrackToken)}
        onClose={closeTracking}
        title="Order Tracking"
        subtitle="Real-time updates from the kitchen"
      >
        {activeTrackToken && (
          <OrderTrackingPanel
            token={activeTrackToken}
            onStatusUpdate={handleTrackingStatusUpdate}
            onBackToMenu={closeTracking}
          />
        )}
      </Modal>
    </div>
  );
};
