import React, { useMemo, useState } from 'react';
import {
  Bookmark,
  CheckCircle2,
  Clock,
  Flame,
  Info,
  Minus,
  Plus,
  Printer,
  Search,
  Share2,
  ShoppingCart,
  Trash2,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { createRestaurantOrder } from '../../lib/restaurantService';
import {
  buildWhatsAppLink,
  calculateOrderTotals,
  formatCurrency,
  formatOrderWhatsAppMessage,
} from '../../lib/utils';
import type {
  MenuProduct,
  Order,
  OrderItemSnapshot,
  OrderType,
  PaymentMethod,
} from '../../types/restaurant';
import { DishDetailModal } from '../menu/DishDetailModal';
import { FoodImage } from '../ui/FoodImage';
import { Modal } from '../ui/Modal';

export const PosView: React.FC = () => {
  const {
    activeRestaurant,
    categories,
    products,
    tables,
    customers,
    ingredients,
    firebaseUser,
    profile,
    language,
    toast,
  } = useApp();

  const currency = activeRestaurant?.currency || 'PKR';
  const taxRate = activeRestaurant?.taxRate ?? 0;

  const [selectedCat, setSelectedCat] = useState<string>('all');
  const [prepTab, setPrepTab] = useState<'all' | 'fast'>('all');
  const [search, setSearch] = useState('');
  const [cart, setCart] = useState<OrderItemSnapshot[]>([]);
  const [orderType, setOrderType] = useState<OrderType>('dine_in');
  const [tableId, setTableId] = useState<string>('');
  const [customerId, setCustomerId] = useState<string>('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');
  const [discountAmount, setDiscountAmount] = useState<number>(0);
  const [discountReason, setDiscountReason] = useState('');
  const [redeemPoints, setRedeemPoints] = useState<number>(0);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [orderNotes, setOrderNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Detail modal (middle reference screen)
  const [detailProduct, setDetailProduct] = useState<MenuProduct | null>(null);

  // Customization modal for variants/addons
  const [configProduct, setConfigProduct] = useState<MenuProduct | null>(null);
  const [pickedVariant, setPickedVariant] = useState<string>('');
  const [pickedAddons, setPickedAddons] = useState<string[]>([]);
  const [itemNote, setItemNote] = useState('');

  // Receipt modal
  const [receiptOrder, setReceiptOrder] = useState<Order | null>(null);

  const selectedCustomer = customers.find((c) => c.id === customerId) || null;
  const maxRedeemPoints = selectedCustomer?.loyaltyPoints || 0;
  const redeemValue = Math.min(redeemPoints, maxRedeemPoints) * (activeRestaurant?.loyaltyRedeemValue ?? 2);

  const sortedCategories = useMemo(
    () => categories.filter((c) => c.active).sort((a, b) => a.sortOrder - b.sortOrder),
    [categories]
  );

  // Pick a representative dish photo for each category chip
  const categoryThumbs = useMemo(() => {
    const map: Record<string, string> = {};
    for (const c of sortedCategories) {
      const prod = products.find((p) => p.categoryId === c.id && p.imageUrl);
      if (prod?.imageUrl) map[c.id] = prod.imageUrl;
    }
    return map;
  }, [sortedCategories, products]);

  const allThumb = useMemo(() => products.find((p) => p.imageUrl)?.imageUrl || '', [products]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products
      .filter((p) => (selectedCat === 'all' ? true : p.categoryId === selectedCat))
      .filter((p) => (prepTab === 'fast' ? (p.prepTimeMin ?? 20) <= 15 : true))
      .filter(
        (p) =>
          !q ||
          p.name.toLowerCase().includes(q) ||
          (p.nameUr || '').includes(q) ||
          (p.description || '').toLowerCase().includes(q)
      )
      .sort((a, b) => a.sortOrder - b.sortOrder);
  }, [products, selectedCat, prepTab, search]);

  const totals = useMemo(
    () => calculateOrderTotals(cart, Math.max(0, discountAmount) + redeemValue, taxRate),
    [cart, discountAmount, redeemValue, taxRate]
  );

  const openProduct = (p: MenuProduct) => {
    if (!p.available) {
      toast(`${p.name} is currently unavailable.`, 'info');
      return;
    }
    if ((p.variants?.length || 0) > 0 || (p.addons?.length || 0) > 0) {
      setConfigProduct(p);
      setPickedVariant(p.variants?.[0]?.name || '');
      setPickedAddons([]);
      setItemNote('');
      return;
    }
    addCartItem(p);
  };

  const addCartItem = (
    p: MenuProduct,
    variantName?: string,
    variantDelta = 0,
    addons: { name: string; price: number }[] = [],
    notes?: string
  ) => {
    const addonTotal = addons.reduce((s, a) => s + a.price, 0);
    const unitFinal = p.price + variantDelta + addonTotal;
    setCart((prev) => {
      const key = `${p.id}|${variantName || ''}|${addons.map((a) => a.name).join(',')}|${notes || ''}`;
      const existingIdx = prev.findIndex(
        (i) =>
          `${i.productId}|${i.variantName || ''}|${(i.addons || []).map((a) => a.name).join(',')}|${i.notes || ''}` === key
      );
      if (existingIdx >= 0) {
        const next = [...prev];
        const qty = next[existingIdx].qty + 1;
        next[existingIdx] = { ...next[existingIdx], qty, lineTotal: Math.round(unitFinal * qty) };
        return next;
      }
      return [
        ...prev,
        {
          productId: p.id,
          productName: p.name,
          ...(p.nameUr ? { productNameUr: p.nameUr } : {}),
          unitPrice: p.price,
          qty: 1,
          ...(variantName ? { variantName, variantDelta } : {}),
          ...(addons.length ? { addons } : {}),
          lineTotal: Math.round(unitFinal),
          ...(notes ? { notes } : {}),
        },
      ];
    });
    toast(`Added ${p.name} to ticket.`, 'success');
  };

  const confirmConfigAdd = () => {
    if (!configProduct) return;
    const v = configProduct.variants?.find((x) => x.name === pickedVariant);
    const addons = (configProduct.addons || [])
      .filter((a) => pickedAddons.includes(a.name))
      .map((a) => ({ name: a.name, price: a.price }));
    addCartItem(configProduct, v?.name, v?.priceDelta || 0, addons, itemNote.trim() || undefined);
    setConfigProduct(null);
  };

  const changeQty = (idx: number, delta: number) => {
    setCart((prev) => {
      const next = [...prev];
      const item = next[idx];
      const newQty = item.qty + delta;
      if (newQty <= 0) {
        next.splice(idx, 1);
      } else {
        const addonTotal = (item.addons || []).reduce((s, a) => s + a.price, 0);
        const unit = item.unitPrice + (item.variantDelta || 0) + addonTotal;
        next[idx] = { ...item, qty: newQty, lineTotal: Math.round(unit * newQty) };
      }
      return next;
    });
  };

  const handleCheckout = async (payNow: boolean) => {
    if (!activeRestaurant || !firebaseUser) return;
    if (cart.length === 0) {
      toast('Add at least one item to the order.', 'error');
      return;
    }
    if (orderType === 'dine_in' && !tableId && tables.length > 0) {
      toast('Please select a dining table for dine-in orders.', 'error');
      return;
    }
    if (orderType === 'delivery' && !customerAddress.trim()) {
      toast('Please enter a delivery address.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const chosenTable = tables.find((t) => t.id === tableId);
      const created = await createRestaurantOrder({
        restaurant: activeRestaurant,
        source: 'pos',
        orderType,
        tableId: orderType === 'dine_in' ? chosenTable?.id : undefined,
        tableCode: orderType === 'dine_in' ? chosenTable?.code : undefined,
        customerId: selectedCustomer?.id,
        customerName: selectedCustomer?.name || customerName.trim() || 'Walk-in Guest',
        customerPhone: selectedCustomer?.phone || customerPhone.trim() || undefined,
        customerAddress: orderType === 'delivery' ? customerAddress.trim() : undefined,
        items: cart,
        discountAmount: Math.max(0, discountAmount),
        discountReason: discountReason.trim() || (redeemPoints > 0 ? 'Loyalty redemption' : undefined),
        paymentMethod,
        paymentStatus: payNow ? 'paid' : 'unpaid',
        notes: orderNotes.trim() || undefined,
        loyaltyPointsToRedeem: Math.min(redeemPoints, maxRedeemPoints),
        actorUid: firebaseUser.uid,
        actorName: profile?.displayName || firebaseUser.displayName || 'Cashier',
        productsCatalog: products,
        ingredientsCatalog: ingredients,
      });
      setReceiptOrder(created);
      setCart([]);
      setDiscountAmount(0);
      setDiscountReason('');
      setRedeemPoints(0);
      setOrderNotes('');
      toast(`Order ${created.orderNumber} saved (${payNow ? 'Paid' : 'Pending payment'}).`, 'success');
    } catch (err) {
      console.error(err);
      toast('Failed to create order. Check permissions or connectivity.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* === Menu Catalog Sheet (mirrors Right Mint Reference Screen) === */}
      <div className="space-y-5 lg:col-span-7 xl:col-span-8">
        {/* Horizontal Photo Category Chips with Pastel Label Strip */}
        <div className="flex gap-3 overflow-x-auto pb-2">
          <button
            type="button"
            onClick={() => setSelectedCat('all')}
            className={`group flex w-[92px] shrink-0 flex-col overflow-hidden rounded-[22px] bg-white shadow-soft transition-all ${
              selectedCat === 'all' ? 'ring-2 ring-[#3FA836] ring-offset-2 ring-offset-[#C8F3B9]' : 'hover:-translate-y-0.5'
            }`}
          >
            <div className="h-[68px] w-full overflow-hidden bg-[#EEF9EA]">
              <FoodImage src={allThumb} alt="All Dishes" className="h-full w-full" fallbackLabel="All" />
            </div>
            <div className={`px-2 py-1.5 text-center text-[11px] font-bold truncate ${selectedCat === 'all' ? 'bg-[#ECF8EC] text-[#1F7A3E]' : 'bg-[#F5F4FC] text-[#1B1B2F]'}`}>
              All Menu
            </div>
          </button>

          {sortedCategories.map((c, idx) => {
            const active = selectedCat === c.id;
            const stripBg = idx % 2 === 0 ? 'bg-[#EEF9EA]' : 'bg-[#F2F1FE]';
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => setSelectedCat(c.id)}
                className={`group flex w-[92px] shrink-0 flex-col overflow-hidden rounded-[22px] bg-white shadow-soft transition-all ${
                  active ? 'ring-2 ring-[#3FA836] ring-offset-2 ring-offset-[#C8F3B9]' : 'hover:-translate-y-0.5'
                }`}
              >
                <div className="h-[68px] w-full overflow-hidden bg-[#F5F4FC]">
                  <FoodImage src={categoryThumbs[c.id]} alt={c.name} className="h-full w-full" fallbackLabel={c.name} />
                </div>
                <div
                  className={`px-2 py-1.5 text-center text-[11px] font-bold truncate ${
                    active ? 'bg-[#C8F3B9] text-[#1F7A3E]' : `${stripBg} text-[#1B1B2F]`
                  }`}
                >
                  {c.name}
                </div>
              </button>
            );
          })}
        </div>

        {/* Rising White Rounded-[32px] Menu Sheet */}
        <div className="rounded-[32px] bg-white p-5 shadow-soft sm:p-6 space-y-5">
          {/* Underline Tabs + Search */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between border-b border-[#EFEFF7] pb-3">
            <div className="flex items-center gap-6">
              {[
                { key: 'all' as const, label: `All Dishes (${filteredProducts.length})` },
                { key: 'fast' as const, label: 'Fast Prep (≤15m)' },
              ].map((t) => {
                const active = prepTab === t.key;
                return (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => setPrepTab(t.key)}
                    className={`relative pb-2 text-sm font-bold transition-colors whitespace-nowrap ${
                      active ? 'text-[#1B1B2F]' : 'text-[#8A8DA4] hover:text-[#1B1B2F]'
                    }`}
                  >
                    {t.label}
                    {active && (
                      <span className="absolute -bottom-[13px] left-0 right-0 h-[3px] rounded-full bg-[#7E75E6]" />
                    )}
                  </button>
                );
              })}
            </div>

            <div className="relative w-full sm:w-60">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5F627A]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search dishes..."
                className="min-h-[40px] w-full rounded-full bg-[#F5F4FC] pl-10 pr-4 text-xs font-medium text-[#1B1B2F] placeholder:text-[#8A8DA4] focus:bg-white focus:ring-2 focus:ring-[#7E75E6]/40 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-extrabold text-[#1B1B2F]">
              {selectedCat === 'all'
                ? 'Kitchen Selections'
                : sortedCategories.find((c) => c.id === selectedCat)?.name || 'Dishes'}
              {language === 'ur' && <span className="ml-2 text-sm font-semibold text-[#3FA836]">· مینو</span>}
            </h2>
            <p className="text-[11px] font-medium text-[#5F627A]">Tap card to add · Info icon for details</p>
          </div>

          {/* Dish Cards Grid matching Right Reference Screen */}
          {filteredProducts.length === 0 ? (
            <div className="rounded-[24px] bg-[#F5F4FC] p-12 text-center text-sm text-[#5F627A]">
              No menu items match your filter.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {filteredProducts.map((p) => (
                <div
                  key={p.id}
                  onClick={() => openProduct(p)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      openProduct(p);
                    }
                  }}
                  className={`group flex flex-col overflow-hidden rounded-[24px] bg-[#F9F8FE] transition-all cursor-pointer ${
                    p.available
                      ? 'shadow-soft hover:-translate-y-0.5 hover:bg-white hover:ring-2 hover:ring-[#C8F3B9]'
                      : 'opacity-55 cursor-not-allowed'
                  }`}
                >
                  <div className="relative h-36 w-full overflow-hidden">
                    <FoodImage src={p.imageUrl} alt={p.name} className="h-full w-full transition-transform duration-300 group-hover:scale-105" fallbackLabel={p.name} />
                    {/* Bottom-left green prep pill badge matching reference */}
                    <div className="absolute bottom-2.5 left-2.5 flex items-center gap-1.5">
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#C8F3B9] text-[#1F7A3E] shadow-xs">
                        <Clock className="h-3 w-3" />
                      </span>
                      <span className="rounded-full bg-[#1B1B2F]/65 px-2 py-0.5 text-[10px] font-bold text-white backdrop-blur-xs">
                        {p.prepTimeMin ?? 15}m
                      </span>
                    </div>
                    {/* Floating white bookmark/info circle opening DishDetailModal */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setDetailProduct(p);
                      }}
                      aria-label={`View ${p.name} details`}
                      className="absolute bottom-2.5 right-2.5 flex h-7 w-7 items-center justify-center rounded-full bg-white text-[#1B1B2F] shadow-soft transition-transform hover:scale-110"
                    >
                      <Bookmark className="h-3.5 w-3.5" />
                    </button>
                    {!p.available && (
                      <div className="absolute inset-0 flex items-center justify-center bg-[#1B1B2F]/55 text-xs font-bold text-white">
                        Sold out
                      </div>
                    )}
                  </div>

                  <div className="flex flex-1 flex-col justify-between p-3.5">
                    <div>
                      <p className="font-display text-sm font-extrabold text-[#1B1B2F] line-clamp-1">{p.name}</p>
                      {language === 'ur' && p.nameUr && (
                        <p className="mt-0.5 text-[11px] font-medium text-[#3FA836]">{p.nameUr}</p>
                      )}
                      <p className="mt-0.5 text-[11px] text-[#5F627A] line-clamp-1">{p.description}</p>
                    </div>

                    <div className="mt-3 flex items-center justify-between gap-2">
                      {/* Iconic Butter-Yellow #FDEED4 Price Pill from Right Reference Screen */}
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#FDEED4] px-2.5 py-1 font-mono text-[11px] font-extrabold text-[#8A4B08] tabular-nums">
                        <Flame className="h-3 w-3 text-[#E87A2A]" />
                        {formatCurrency(p.price, currency)}
                      </span>
                      <span className="rounded-full bg-white px-2.5 py-1 text-[10px] font-bold text-[#4E46C6] shadow-xs">
                        {(p.variants?.length || 0) > 0 || (p.addons?.length || 0) > 0 ? 'Options' : '+ Add'}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* === Current Ticket / Cart Sheet === */}
      <div className="lg:col-span-5 xl:col-span-4">
        <div className="sticky top-[92px] flex flex-col rounded-[32px] bg-white p-5 shadow-dock space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#EAE7FD] text-[#4E46C6]">
                <ShoppingCart className="h-4 w-4" />
              </div>
              <div>
                <h2 className="font-display text-base font-extrabold text-[#1B1B2F]">Current Ticket</h2>
                <p className="text-[11px] text-[#5F627A]">
                  {cart.reduce((s, i) => s + i.qty, 0)} item(s) · {orderType.replace('_', ' ')}
                </p>
              </div>
            </div>
            {cart.length > 0 && (
              <button
                type="button"
                onClick={() => setCart([])}
                className="rounded-full bg-[#FAEBF2] px-3 py-1 text-[11px] font-bold text-[#B42318] hover:bg-[#F5D6E4]"
              >
                Clear
              </button>
            )}
          </div>

          {/* Order Type Switcher */}
          <div className="grid grid-cols-3 gap-1 rounded-full bg-[#F5F4FC] p-1">
            {(
              [
                ['dine_in', 'Dine-in'],
                ['takeaway', 'Takeaway'],
                ['delivery', 'Delivery'],
              ] as [OrderType, string][]
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setOrderType(k)}
                className={`min-h-[36px] rounded-full text-xs font-bold transition-all ${
                  orderType === k ? 'bg-[#7E75E6] text-white shadow-xs' : 'text-[#5F627A] hover:text-[#1B1B2F]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Table & Customer */}
          <div className="space-y-2.5">
            {orderType === 'dine_in' && (
              <select
                value={tableId}
                onChange={(e) => setTableId(e.target.value)}
                className="min-h-[40px] w-full rounded-2xl border border-[#EAE8F5] bg-[#F9F8FE] px-3 text-xs font-semibold text-[#1B1B2F]"
              >
                <option value="">Select Table...</option>
                {tables.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.code} — {t.label} ({t.capacity} seats)
                  </option>
                ))}
              </select>
            )}
            <select
              value={customerId}
              onChange={(e) => {
                setCustomerId(e.target.value);
                setRedeemPoints(0);
              }}
              className="min-h-[40px] w-full rounded-2xl border border-[#EAE8F5] bg-[#F9F8FE] px-3 text-xs font-semibold text-[#1B1B2F]"
            >
              <option value="">Walk-in / New Customer</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} · {c.phone} ({c.loyaltyPoints} pts)
                </option>
              ))}
            </select>
            {!customerId && (
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Guest name"
                  className="min-h-[38px] rounded-2xl border border-[#EAE8F5] bg-[#F9F8FE] px-3 text-xs"
                />
                <input
                  type="text"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="Phone (WhatsApp)"
                  className="min-h-[38px] rounded-2xl border border-[#EAE8F5] bg-[#F9F8FE] px-3 text-xs"
                />
              </div>
            )}
            {orderType === 'delivery' && (
              <input
                type="text"
                value={customerAddress}
                onChange={(e) => setCustomerAddress(e.target.value)}
                placeholder="Delivery address *"
                className="min-h-[38px] w-full rounded-2xl border border-[#EAE8F5] bg-[#F9F8FE] px-3 text-xs"
              />
            )}
          </div>

          {/* Cart Items */}
          <div className="max-h-60 space-y-2.5 overflow-y-auto border-y border-[#EFEFF7] py-3">
            {cart.length === 0 ? (
              <div className="py-8 text-center">
                <p className="text-xs font-semibold text-[#5F627A]">Ticket is empty</p>
                <p className="mt-1 text-[11px] text-[#8A8DA4]">Tap any dish on the left to start an order.</p>
              </div>
            ) : (
              cart.map((item, idx) => (
                <div key={`${item.productId}-${idx}`} className="flex items-start justify-between gap-2 rounded-2xl bg-[#F9F8FE] p-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-bold text-[#1B1B2F]">{item.productName}</p>
                    {(item.variantName || (item.addons && item.addons.length > 0)) && (
                      <p className="text-[11px] text-[#5F627A]">
                        {[item.variantName, ...(item.addons || []).map((a) => `+${a.name}`)]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    )}
                    {item.notes && <p className="text-[11px] italic text-[#C25713]">{item.notes}</p>}
                    <p className="mt-0.5 font-mono text-xs font-bold text-[#1B1B2F] tabular-nums">
                      {formatCurrency(item.lineTotal, currency)}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 rounded-full bg-white p-1 shadow-xs">
                    <button
                      type="button"
                      onClick={() => changeQty(idx, -1)}
                      aria-label="Decrease quantity"
                      className="flex h-7 w-7 items-center justify-center rounded-full bg-[#F5F4FC] text-[#1B1B2F] hover:bg-[#DCD8FC]"
                    >
                      {item.qty === 1 ? <Trash2 className="h-3.5 w-3.5 text-[#B42318]" /> : <Minus className="h-3.5 w-3.5" />}
                    </button>
                    <span className="w-6 text-center font-mono text-xs font-extrabold tabular-nums">{item.qty}</span>
                    <button
                      type="button"
                      onClick={() => changeQty(idx, 1)}
                      aria-label="Increase quantity"
                      className="flex h-7 w-7 items-center justify-center rounded-full bg-[#C8F3B9] text-[#1F7A3E] hover:bg-[#B0E69E]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Discount / Loyalty / Notes */}
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <label className="block">
                <span className="text-[11px] font-semibold text-[#5F627A]">Discount ({currency})</span>
                <input
                  type="number"
                  min={0}
                  value={discountAmount}
                  onChange={(e) => setDiscountAmount(Math.max(0, Number(e.target.value) || 0))}
                  className="mt-0.5 min-h-[38px] w-full rounded-2xl border border-[#EAE8F5] bg-[#F9F8FE] px-3 font-mono text-xs tabular-nums"
                />
              </label>
              <label className="block">
                <span className="text-[11px] font-semibold text-[#5F627A]">Payment Method</span>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                  className="mt-0.5 min-h-[38px] w-full rounded-2xl border border-[#EAE8F5] bg-[#F9F8FE] px-3 text-xs font-semibold"
                >
                  <option value="cash">Cash</option>
                  <option value="card">Card</option>
                  <option value="easypaisa">EasyPaisa</option>
                  <option value="jazzcash">JazzCash</option>
                  <option value="bank">Bank Transfer</option>
                </select>
              </label>
            </div>
            {selectedCustomer && selectedCustomer.loyaltyPoints > 0 && (
              <div className="flex items-center justify-between rounded-2xl bg-[#EAE7FD]/75 px-3 py-2 text-xs">
                <span className="font-bold text-[#4E46C6]">
                  Redeem pts (max {selectedCustomer.loyaltyPoints})
                </span>
                <input
                  type="number"
                  min={0}
                  max={selectedCustomer.loyaltyPoints}
                  value={redeemPoints}
                  onChange={(e) =>
                    setRedeemPoints(Math.min(selectedCustomer.loyaltyPoints, Math.max(0, Number(e.target.value) || 0)))
                  }
                  className="w-20 rounded-xl border border-[#DCD8FC] bg-white px-2 py-1 text-right font-mono text-xs tabular-nums"
                />
              </div>
            )}
            <input
              type="text"
              value={orderNotes}
              onChange={(e) => setOrderNotes(e.target.value)}
              placeholder="Kitchen note (allergies, spice level...)"
              className="min-h-[38px] w-full rounded-2xl border border-[#EAE8F5] bg-[#F9F8FE] px-3 text-xs"
            />
          </div>

          {/* Totals Breakdown */}
          <div className="space-y-1.5 rounded-2xl bg-[#F5F4FC] p-3.5 text-xs">
            <div className="flex justify-between text-[#5F627A]">
              <span>Subtotal</span>
              <span className="font-mono font-semibold tabular-nums">{formatCurrency(totals.subtotal, currency)}</span>
            </div>
            {totals.discountAmount > 0 && (
              <div className="flex justify-between text-[#1F7A3E]">
                <span>Discount</span>
                <span className="font-mono font-semibold tabular-nums">-{formatCurrency(totals.discountAmount, currency)}</span>
              </div>
            )}
            <div className="flex justify-between text-[#5F627A]">
              <span>Tax ({taxRate}%)</span>
              <span className="font-mono font-semibold tabular-nums">{formatCurrency(totals.taxAmount, currency)}</span>
            </div>
            <div className="flex justify-between border-t border-[#E4E2F3] pt-2 text-base font-extrabold text-[#1B1B2F]">
              <span>Total</span>
              <span className="font-mono tabular-nums">{formatCurrency(totals.total, currency)}</span>
            </div>
          </div>

          {/* Checkout Buttons */}
          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              disabled={submitting || cart.length === 0}
              onClick={() => handleCheckout(false)}
              className="min-h-[46px] rounded-full bg-[#F5F4FC] text-xs font-bold text-[#1B1B2F] transition-colors hover:bg-[#DCD8FC] disabled:opacity-50"
            >
              Send Unpaid
            </button>
            <button
              type="button"
              disabled={submitting || cart.length === 0}
              onClick={() => handleCheckout(true)}
              className="min-h-[46px] rounded-full bg-[#EE6C9C] text-xs font-bold text-white shadow-soft transition-colors hover:bg-[#E1588B] disabled:opacity-50"
            >
              {submitting ? 'Saving...' : 'Pay & Create'}
            </button>
          </div>
        </div>
      </div>

      {/* Dish Detail Modal (Middle Reference Screen) */}
      <DishDetailModal
        product={detailProduct}
        currency={currency}
        onClose={() => setDetailProduct(null)}
        primaryActionLabel="Add to Ticket"
        onPrimaryAction={(prod) => {
          setDetailProduct(null);
          openProduct(prod);
        }}
      />

      {/* Variant & Add-on Customization Modal */}
      <Modal
        open={Boolean(configProduct)}
        onClose={() => setConfigProduct(null)}
        title={configProduct?.name || ''}
        subtitle={configProduct?.description}
      >
        {configProduct && (
          <div className="space-y-5">
            <div className="relative">
              <FoodImage
                src={configProduct.imageUrl}
                alt={configProduct.name}
                className="aspect-[16/9] w-full rounded-[22px]"
              />
              <button
                type="button"
                onClick={() => {
                  setDetailProduct(configProduct);
                  setConfigProduct(null);
                }}
                className="absolute bottom-3 right-3 inline-flex items-center gap-1 rounded-full bg-white px-3 py-1.5 text-[11px] font-bold text-[#1B1B2F] shadow-soft"
              >
                <Info className="h-3.5 w-3.5 text-[#7E75E6]" />
                Nutrition & Details
              </button>
            </div>
            {configProduct.variants && configProduct.variants.length > 0 && (
              <div>
                <h4 className="mb-2 text-xs font-bold text-[#1B1B2F]">Choose Option</h4>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {configProduct.variants.map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setPickedVariant(v.name)}
                      className={`flex items-center justify-between rounded-2xl border px-4 py-3 text-xs font-bold transition-colors ${
                        pickedVariant === v.name
                          ? 'border-[#7E75E6] bg-[#EAE7FD] text-[#4E46C6]'
                          : 'border-[#EAE8F5] bg-white text-[#1B1B2F]'
                      }`}
                    >
                      <span>{v.name}</span>
                      <span className="font-mono tabular-nums">
                        {v.priceDelta === 0
                          ? 'Base'
                          : v.priceDelta > 0
                          ? `+${formatCurrency(v.priceDelta, currency)}`
                          : formatCurrency(v.priceDelta, currency)}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {configProduct.addons && configProduct.addons.length > 0 && (
              <div>
                <h4 className="mb-2 text-xs font-bold text-[#1B1B2F]">Extras &amp; Add-ons</h4>
                <div className="space-y-2">
                  {configProduct.addons.map((a) => {
                    const active = pickedAddons.includes(a.name);
                    return (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() =>
                          setPickedAddons((prev) =>
                            active ? prev.filter((x) => x !== a.name) : [...prev, a.name]
                          )
                        }
                        className={`flex w-full items-center justify-between rounded-2xl border px-4 py-3 text-xs font-bold transition-colors ${
                          active
                            ? 'border-[#3FA836] bg-[#ECF8EC] text-[#1F7A3E]'
                            : 'border-[#EAE8F5] bg-white text-[#1B1B2F]'
                        }`}
                      >
                        <span>{a.name}</span>
                        <span className="font-mono tabular-nums">+{formatCurrency(a.price, currency)}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div>
              <h4 className="mb-1.5 text-xs font-bold text-[#1B1B2F]">Special Note</h4>
              <input
                type="text"
                value={itemNote}
                onChange={(e) => setItemNote(e.target.value)}
                placeholder="e.g. No onions, extra spicy..."
                className="min-h-[42px] w-full rounded-2xl border border-[#EAE8F5] bg-[#F9F8FE] px-3 text-sm"
              />
            </div>

            <button
              type="button"
              onClick={confirmConfigAdd}
              className="min-h-[46px] w-full rounded-full bg-[#7E75E6] text-sm font-bold text-white shadow-soft transition-colors hover:bg-[#6D63D9]"
            >
              Add to Ticket
            </button>
          </div>
        )}
      </Modal>

      {/* Receipt Modal */}
      <Modal
        open={Boolean(receiptOrder)}
        onClose={() => setReceiptOrder(null)}
        title={`Receipt · ${receiptOrder?.orderNumber || ''}`}
        subtitle={`${activeRestaurant?.name || ''} · ${receiptOrder?.paymentStatus.toUpperCase()}`}
      >
        {receiptOrder && activeRestaurant && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 rounded-2xl bg-[#ECF8EC] p-3.5 text-xs font-bold text-[#1F7A3E]">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              Order recorded in database and routed to Kitchen Display.
            </div>

            <div className="rounded-2xl border border-dashed border-[#D2D4E6] bg-[#F9F8FE] p-4 font-mono text-xs space-y-2">
              <div className="text-center">
                <p className="font-sans text-sm font-extrabold text-[#1B1B2F]">{activeRestaurant.name}</p>
                <p className="text-[11px] text-[#5F627A]">{activeRestaurant.address}</p>
                <p className="text-[11px] text-[#5F627A]">{activeRestaurant.phone}</p>
              </div>
              <div className="border-y border-dashed border-[#D2D4E6] py-2 text-[11px] text-[#5F627A]">
                Order: {receiptOrder.orderNumber} · {receiptOrder.orderType.replace('_', ' ').toUpperCase()}
                {receiptOrder.tableCode ? ` · ${receiptOrder.tableCode}` : ''}
                <br />
                Guest: {receiptOrder.customerName || 'Walk-in'}
              </div>
              <div className="space-y-1.5">
                {receiptOrder.items.map((it, idx) => (
                  <div key={idx} className="flex justify-between gap-2 text-[#1B1B2F]">
                    <span>
                      {it.qty}x {it.productName}
                      {it.variantName ? ` (${it.variantName})` : ''}
                    </span>
                    <span className="tabular-nums">{formatCurrency(it.lineTotal, currency)}</span>
                  </div>
                ))}
              </div>
              <div className="border-t border-dashed border-[#D2D4E6] pt-2 space-y-1">
                <div className="flex justify-between text-[#5F627A]">
                  <span>Subtotal</span>
                  <span>{formatCurrency(receiptOrder.subtotal, currency)}</span>
                </div>
                {(receiptOrder.discountAmount || 0) > 0 && (
                  <div className="flex justify-between text-[#1F7A3E]">
                    <span>Discount</span>
                    <span>-{formatCurrency(receiptOrder.discountAmount || 0, currency)}</span>
                  </div>
                )}
                <div className="flex justify-between text-[#5F627A]">
                  <span>Tax ({receiptOrder.taxRate ?? 0}%)</span>
                  <span>{formatCurrency(receiptOrder.taxAmount, currency)}</span>
                </div>
                <div className="flex justify-between pt-1 text-sm font-bold text-[#1B1B2F]">
                  <span>TOTAL</span>
                  <span>{formatCurrency(receiptOrder.total, currency)}</span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-[#F5F4FC] text-xs font-bold text-[#1B1B2F] hover:bg-[#DCD8FC]"
              >
                <Printer className="h-4 w-4" />
                Print Receipt
              </button>
              <a
                href={buildWhatsAppLink(
                  receiptOrder.customerPhone || activeRestaurant.phone || '',
                  formatOrderWhatsAppMessage(receiptOrder, activeRestaurant.name, currency)
                )}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-[#1F7A3E] text-xs font-bold text-white hover:bg-[#166534]"
              >
                <Share2 className="h-4 w-4" />
                WhatsApp Summary
              </a>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
