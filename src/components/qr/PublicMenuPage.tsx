import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  CheckCircle2,
  Clock,
  Flame,
  MessageCircle,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  Users,
} from 'lucide-react';
import { createRestaurantOrder, getPublicMenuBySlug } from '../../lib/restaurantService';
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
  PublicMenu,
  Restaurant,
} from '../../types/restaurant';
import { FoodImage } from '../ui/FoodImage';
import { Modal } from '../ui/Modal';

interface PublicMenuPageProps {
  slug: string;
  tableSlug?: string;
  onExit: () => void;
}

export const PublicMenuPage: React.FC<PublicMenuPageProps> = ({ slug, tableSlug, onExit }) => {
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
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [placedOrder, setPlacedOrder] = useState<Order | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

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
      .filter((p) => !q || p.name.toLowerCase().includes(q) || (p.description || '').toLowerCase().includes(q));
  }, [menu, selectedCat, menuTab, search]);

  const totals = useMemo(
    () => calculateOrderTotals(cart, 0, menu?.taxRate ?? 0),
    [cart, menu]
  );

  const cartCount = cart.reduce((s, i) => s + i.qty, 0);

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
    const unit = detailProd.price + (v?.priceDelta || 0) + addons.reduce((s, a) => s + a.price, 0);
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
    if (!menu.onlineOrderingEnabled) {
      setErrorMsg('Online ordering is currently paused by the restaurant.');
      return;
    }
    if (!custName.trim() || !custPhone.trim()) {
      setErrorMsg('Please enter your name and phone number.');
      return;
    }
    if (orderType === 'delivery' && !custAddress.trim()) {
      setErrorMsg('Please provide your delivery address.');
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
        items: cart,
        notes: notes.trim() || undefined,
        actorName: custName.trim(),
        productsCatalog: menu.products as MenuProduct[],
      });
      setPlacedOrder(created);
      setCart([]);
      setCartOpen(false);
    } catch (err) {
      console.error(err);
      setErrorMsg('Could not submit your order right now. Please try WhatsApp order below.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F6F6FB] flex items-center justify-center p-6">
        <div className="h-12 w-12 animate-spin rounded-full border-4 border-[#DCD9FB] border-t-[#6E64E6]" />
      </div>
    );
  }

  if (!menu) {
    return (
      <div className="min-h-screen bg-[#F6F6FB] flex flex-col items-center justify-center p-6 text-center">
        <h1 className="font-display text-2xl font-bold text-[#1A1A2E]">Menu not found</h1>
        <p className="mt-2 text-sm text-[#5D6078]">
          The restaurant menu hasn&apos;t been published yet. Sign in to initialize The Olive Kitchen demo menu.
        </p>
        <button
          type="button"
          onClick={onExit}
          className="mt-6 rounded-2xl bg-[#6E64E6] px-6 py-3 text-sm font-bold text-white"
        >
          Back to AiViQo
        </button>
      </div>
    );
  }

  const macroPct = (g: number, total: number) =>
    total > 0 ? Math.min(100, Math.round((g / total) * 100)) : 0;

  return (
    <div className="min-h-screen bg-[#F6F6FB] pb-24">
      {/* Pastel Mint Header matching right screen of reference */}
      <header className="bg-[#C8F3B9] px-4 pt-4 pb-6 sm:px-6">
        <div className="mx-auto max-w-5xl">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={onExit}
                aria-label="Back"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-[#1B1B2F] shadow-soft"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
              <div className="min-w-0">
                <h1 className="truncate font-display text-xl font-extrabold text-[#1B1B2F]">
                  {menu.name}
                </h1>
                <p className="truncate text-xs font-medium text-[#2E4D28]">
                  {activeTable ? `Table ${activeTable.code} · ${activeTable.label}` : menu.operatingHours || 'Fresh Daily'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowSearch((s) => !s)}
                aria-label="Search menu"
                className="flex h-10 w-10 items-center justify-center rounded-full bg-[#B0E69E] text-[#1B1B2F] transition-colors hover:bg-white"
              >
                <Search className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setCartOpen(true)}
                aria-label="Open cart"
                className="relative flex h-10 items-center gap-1.5 rounded-full bg-[#1B1B2F] px-4 text-xs font-bold text-white shadow-soft"
              >
                <ShoppingBag className="h-4 w-4" />
                <span className="font-mono tabular-nums">{cartCount}</span>
              </button>
            </div>
          </div>

          {showSearch && (
            <input
              type="text"
              autoFocus
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search dishes, flavors..."
              className="mt-4 min-h-[42px] w-full rounded-2xl bg-white px-4 text-sm text-[#1A1A2E] shadow-xs"
            />
          )}

          {/* Horizontal Category Photo Chips matching inspiration right screen */}
          <div className="mt-5 flex gap-3 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setSelectedCat('all')}
              className={`flex w-24 shrink-0 flex-col items-center rounded-2xl bg-white p-1.5 transition-all ${
                selectedCat === 'all' ? 'ring-2 ring-[#6E64E6]' : ''
              }`}
            >
              <div className="flex h-16 w-full items-center justify-center rounded-xl bg-[#EAE7FD] font-display text-xs font-extrabold text-[#4E46C6]">
                All
              </div>
              <span className="mt-1.5 text-[11px] font-bold text-[#1A1A2E]">All Dishes</span>
            </button>
            {menu.categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCat(cat.id)}
                className={`flex w-24 shrink-0 flex-col items-center rounded-2xl bg-white p-1.5 transition-all ${
                  selectedCat === cat.id ? 'ring-2 ring-[#6E64E6]' : ''
                }`}
              >
                <FoodImage
                  src={cat.imageUrl}
                  alt={cat.name}
                  className="h-16 w-full rounded-xl"
                />
                <span className="mt-1.5 w-full truncate text-center text-[11px] font-bold text-[#1A1A2E]">
                  {cat.name}
                </span>
              </button>
            ))}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 sm:px-6">
        {/* Clean Underline Tabs */}
        <div className="flex border-b border-[#E7E7F2] bg-white px-4 rounded-b-2xl mb-6">
          <button
            type="button"
            onClick={() => setMenuTab('all')}
            className={`flex-1 py-3.5 text-center text-xs font-bold transition-colors border-b-2 ${
              menuTab === 'all'
                ? 'border-[#6E64E6] text-[#1A1A2E]'
                : 'border-transparent text-[#5D6078]'
            }`}
          >
            Full Menu
          </button>
          <button
            type="button"
            onClick={() => setMenuTab('fast')}
            className={`flex-1 py-3.5 text-center text-xs font-bold transition-colors border-b-2 ${
              menuTab === 'fast'
                ? 'border-[#6E64E6] text-[#1A1A2E]'
                : 'border-transparent text-[#5D6078]'
            }`}
          >
            Quick Prep (≤15m)
          </button>
        </div>

        {/* Cover Banner */}
        {menu.coverUrl && selectedCat === 'all' && (
          <div className="relative mb-6 overflow-hidden rounded-3xl bg-white">
            <FoodImage src={menu.coverUrl} alt={menu.name} className="h-44 w-full sm:h-56" />
            <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent flex flex-col justify-end p-5 text-white">
              <p className="text-xs font-medium text-white/85">{menu.address}</p>
              <p className="mt-1 font-display text-xl font-extrabold">{menu.name}</p>
            </div>
          </div>
        )}

        {/* Dish Grid */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredProducts.map((p) => (
            <button
              key={p.id}
              type="button"
              disabled={!p.available}
              onClick={() => openDetail(p)}
              className={`group flex flex-col overflow-hidden rounded-[24px] bg-white text-left transition-all shadow-soft hover:-translate-y-0.5 hover:ring-2 hover:ring-[#C8F3B9] ${
                !p.available ? 'opacity-50 cursor-not-allowed' : ''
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
                  <h2 className="font-display text-base font-extrabold text-[#1B1B2F] line-clamp-1">{p.name}</h2>
                  {p.nameUr && <p className="text-xs font-medium text-[#7E75E6]">{p.nameUr}</p>}
                  <p className="mt-1 text-xs text-[#5F627A] line-clamp-2">{p.description}</p>
                </div>
                <div className="mt-3 flex items-center justify-between pt-2.5 border-t border-[#EFEFF7]">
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
      </main>

      {/* Floating Bottom Cart Bar */}
      {cartCount > 0 && !cartOpen && (
        <div className="fixed bottom-4 left-4 right-4 z-30 mx-auto max-w-md">
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="flex min-h-[54px] w-full items-center justify-between rounded-full bg-[#EE6C9C] px-6 text-sm font-bold text-white shadow-dock hover:bg-[#E1588B]"
          >
            <span>{cartCount} item{cartCount > 1 ? 's' : ''} in order</span>
            <span className="font-mono tabular-nums">{formatCurrency(totals.total, menu.currency)} →</span>
          </button>
        </div>
      )}

      {/* Dish Detail Modal modeled on middle screen of design inspiration */}
      <Modal
        open={Boolean(detailProd)}
        onClose={() => setDetailProd(null)}
        title={detailProd?.name || ''}
        subtitle={detailProd?.nameUr}
      >
        {detailProd && (() => {
          const prot = detailProd.proteinG ?? 24;
          const carb = detailProd.carbsG ?? 35;
          const fat = detailProd.fatG ?? 18;
          const sumMacro = prot + carb + fat;
          return (
            <div className="space-y-5">
              <FoodImage src={detailProd.imageUrl} alt={detailProd.name} className="aspect-[16/10] w-full rounded-3xl" />

              <div className="flex flex-wrap justify-center gap-2 text-xs font-bold">
                <span className="inline-flex items-center gap-1 rounded-full bg-[#FFF1E6] px-3 py-1 text-[#C25713]">
                  <Flame className="h-3.5 w-3.5" /> {detailProd.calories ?? 420} kcal
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-[#FCEEF4] px-3 py-1 text-[#B83268]">
                  <Clock className="h-3.5 w-3.5" /> {detailProd.prepTimeMin ?? 15} min
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-[#EAE7FD] px-3 py-1 text-[#4E46C6]">
                  <Users className="h-3.5 w-3.5" /> Serves {detailProd.servings ?? 1}
                </span>
              </div>

              {/* Pastel Macro Rings directly inspired by middle screenshot */}
              <div className="grid grid-cols-3 gap-3">
                {[
                  { label: 'Protein', grams: `${prot}g`, pct: macroPct(prot, sumMacro), bg: 'bg-[#FAEBF2]', stroke: '#E86B9D' },
                  { label: 'Carbs', grams: `${carb}g`, pct: macroPct(carb, sumMacro), bg: 'bg-[#ECF8EC]', stroke: '#68D258' },
                  { label: 'Fat', grams: `${fat}g`, pct: macroPct(fat, sumMacro), bg: 'bg-[#FEF0E3]', stroke: '#F08A2E' },
                ].map((m) => (
                  <div key={m.label} className={`flex flex-col items-center rounded-3xl ${m.bg} p-3`}>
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
                      <div className="absolute inset-0 flex flex-col items-center justify-center text-[10px] font-bold text-[#1A1A2E]">
                        <span>{m.pct}%</span>
                        <span className="font-normal opacity-80">{m.grams}</span>
                      </div>
                    </div>
                    <span className="mt-1.5 text-xs font-bold text-[#1A1A2E]">{m.label}</span>
                  </div>
                ))}
              </div>

              <div className="flex border-b border-[#E7E7F2] text-xs font-bold">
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
                    className={`flex-1 pb-2.5 border-b-2 transition-colors ${
                      detailTab === k ? 'border-[#6E64E6] text-[#1A1A2E]' : 'border-transparent text-[#5D6078]'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>

              {detailTab === 'desc' && (
                <p className="text-sm leading-relaxed text-[#5D6078]">{detailProd.description}</p>
              )}

              {detailTab === 'options' && (
                <div className="space-y-2">
                  {(detailProd.variants || []).length === 0 ? (
                    <p className="text-xs text-[#5D6078]">Standard serving only.</p>
                  ) : (
                    detailProd.variants!.map((v) => (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => setPickedVariant(v.name)}
                        className={`flex w-full items-center justify-between rounded-2xl border px-4 py-3 text-xs font-semibold ${
                          pickedVariant === v.name
                            ? 'border-[#6E64E6] bg-[#EAE7FD] text-[#4E46C6]'
                            : 'border-[#E7E7F2]'
                        }`}
                      >
                        <span>{v.name}</span>
                        <span className="font-mono tabular-nums">
                          {v.priceDelta === 0 ? 'Included' : `+${formatCurrency(v.priceDelta, menu.currency)}`}
                        </span>
                      </button>
                    ))
                  )}
                </div>
              )}

              {detailTab === 'addons' && (
                <div className="space-y-2">
                  {(detailProd.addons || []).length === 0 ? (
                    <p className="text-xs text-[#5D6078]">No optional extras.</p>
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
                          className={`flex w-full items-center justify-between rounded-2xl border px-4 py-3 text-xs font-semibold ${
                            on ? 'border-[#1F7A3E] bg-[#E9F7EC] text-[#1F7A3E]' : 'border-[#E7E7F2]'
                          }`}
                        >
                          <span>{a.name}</span>
                          <span className="font-mono tabular-nums">+{formatCurrency(a.price, menu.currency)}</span>
                        </button>
                      );
                    })
                  )}
                </div>
              )}

              <button
                type="button"
                onClick={addDetailToCart}
                className="min-h-[48px] w-full rounded-2xl bg-[#EC5D8F] text-sm font-bold text-white transition-colors hover:bg-[#D84B7D]"
              >
                Add to Order · {formatCurrency(detailProd.price, menu.currency)}
              </button>
            </div>
          );
        })()}
      </Modal>

      {/* Cart & Checkout Modal */}
      <Modal open={cartOpen} onClose={() => setCartOpen(false)} title="Your Order">
        <form onSubmit={submitOrder} className="space-y-4">
          <div className="grid grid-cols-3 gap-1 rounded-2xl bg-[#F6F6FB] p-1">
            {(['dine_in', 'takeaway', 'delivery'] as OrderType[]).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setOrderType(t)}
                className={`min-h-[38px] rounded-xl text-xs font-bold capitalize ${
                  orderType === t ? 'bg-white text-[#6E64E6]' : 'text-[#5D6078]'
                }`}
              >
                {t.replace('_', ' ')}
              </button>
            ))}
          </div>

          <div className="space-y-2 border-y border-[#EFEFF7] py-3">
            {cart.map((item, idx) => (
              <div key={idx} className="flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <p className="truncate font-bold text-[#1A1A2E]">{item.productName}</p>
                  <p className="font-mono text-[#5D6078]">{formatCurrency(item.lineTotal, menu.currency)}</p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setCart((prev) =>
                        prev
                          .map((x, i) => (i === idx ? { ...x, qty: x.qty - 1, lineTotal: Math.round((x.lineTotal / x.qty) * (x.qty - 1)) } : x))
                          .filter((x) => x.qty > 0)
                      )
                    }
                    className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#F6F6FB]"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <span className="font-mono font-bold w-5 text-center tabular-nums">{item.qty}</span>
                  <button
                    type="button"
                    onClick={() =>
                      setCart((prev) =>
                        prev.map((x, i) =>
                          i === idx ? { ...x, qty: x.qty + 1, lineTotal: Math.round((x.lineTotal / x.qty) * (x.qty + 1)) } : x
                        )
                      )
                    }
                    className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#F6F6FB]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <input
              type="text"
              required
              value={custName}
              onChange={(e) => setCustName(e.target.value)}
              placeholder="Your name *"
              className="min-h-[40px] rounded-xl border border-[#E7E7F2] px-3 text-sm"
            />
            <input
              type="tel"
              required
              value={custPhone}
              onChange={(e) => setCustPhone(e.target.value)}
              placeholder="Phone number *"
              className="min-h-[40px] rounded-xl border border-[#E7E7F2] px-3 text-sm"
            />
          </div>
          {orderType === 'delivery' && (
            <input
              type="text"
              required
              value={custAddress}
              onChange={(e) => setCustAddress(e.target.value)}
              placeholder="Full delivery address *"
              className="min-h-[40px] w-full rounded-xl border border-[#E7E7F2] px-3 text-sm"
            />
          )}
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Special requests (optional)"
            className="min-h-[40px] w-full rounded-xl border border-[#E7E7F2] px-3 text-sm"
          />

          <div className="rounded-2xl bg-[#F6F6FB] p-3.5 text-xs space-y-1">
            <div className="flex justify-between text-[#5D6078]">
              <span>Subtotal</span>
              <span className="font-mono tabular-nums">{formatCurrency(totals.subtotal, menu.currency)}</span>
            </div>
            <div className="flex justify-between text-[#5D6078]">
              <span>Tax ({menu.taxRate ?? 0}%)</span>
              <span className="font-mono tabular-nums">{formatCurrency(totals.taxAmount, menu.currency)}</span>
            </div>
            <div className="flex justify-between pt-1.5 text-sm font-extrabold text-[#1A1A2E]">
              <span>Total</span>
              <span className="font-mono tabular-nums">{formatCurrency(totals.total, menu.currency)}</span>
            </div>
          </div>

          {errorMsg && <p className="text-xs font-semibold text-[#B42318]">{errorMsg}</p>}

          <button
            type="submit"
            disabled={submitting || cart.length === 0 || !menu.onlineOrderingEnabled}
            className="min-h-[48px] w-full rounded-2xl bg-[#6E64E6] text-sm font-bold text-white disabled:opacity-50"
          >
            {submitting ? 'Submitting Order...' : menu.onlineOrderingEnabled ? 'Place Order' : 'Online Ordering Paused'}
          </button>
        </form>
      </Modal>

      {/* Order Confirmation */}
      <Modal
        open={Boolean(placedOrder)}
        onClose={() => setPlacedOrder(null)}
        title="Order Received!"
        subtitle={`Ticket #${placedOrder?.orderNumber || ''}`}
      >
        {placedOrder && (
          <div className="space-y-4 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#E9F7EC] text-[#1F7A3E]">
              <CheckCircle2 className="h-8 w-8" />
            </div>
            <p className="text-sm text-[#5D6078]">
              Your order has been sent directly to the kitchen at <strong>{menu.name}</strong>.
            </p>
            <p className="font-mono text-2xl font-extrabold text-[#1A1A2E] tabular-nums">
              {formatCurrency(placedOrder.total, menu.currency)}
            </p>
            {menu.phone && (
              <a
                href={buildWhatsAppLink(
                  menu.phone,
                  formatOrderWhatsAppMessage(placedOrder, menu.name, menu.currency)
                )}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl bg-[#1F7A3E] text-sm font-bold text-white"
              >
                <MessageCircle className="h-4 w-4" />
                Send Order Summary on WhatsApp
              </a>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
};
