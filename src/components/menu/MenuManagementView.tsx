import React, { useMemo, useState } from 'react';
import { doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { ArrowDown, ArrowUp, Bookmark, Clock, Edit2, Flame, Plus, Search, Trash2 } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { db } from '../../lib/firebase';
import { deleteSubdoc, syncPublicMenu } from '../../lib/restaurantService';
import { formatCurrency, makeId } from '../../lib/utils';
import type { MenuCategory, MenuProduct, ProductAddon, ProductVariant, RecipeItem } from '../../types/restaurant';
import { DishDetailModal } from './DishDetailModal';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { FoodImage } from '../ui/FoodImage';
import { Modal } from '../ui/Modal';

export const MenuManagementView: React.FC = () => {
  const { activeRestaurant, categories, products, ingredients, toast } = useApp();
  const currency = activeRestaurant?.currency || 'PKR';

  const [tab, setTab] = useState<'products' | 'categories'>('products');
  const [selectedCat, setSelectedCat] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [previewProd, setPreviewProd] = useState<MenuProduct | null>(null);

  const [catModalOpen, setCatModalOpen] = useState(false);
  const [editCat, setEditCat] = useState<MenuCategory | null>(null);
  const [catName, setCatName] = useState('');
  const [catNameUr, setCatNameUr] = useState('');
  const [catOrder, setCatOrder] = useState(1);

  const [prodModalOpen, setProdModalOpen] = useState(false);
  const [editProd, setEditProd] = useState<MenuProduct | null>(null);
  const [pName, setPName] = useState('');
  const [pNameUr, setPNameUr] = useState('');
  const [pCat, setPCat] = useState('');
  const [pDesc, setPDesc] = useState('');
  const [pPrice, setPPrice] = useState(1000);
  const [pPrep, setPPrep] = useState(15);
  const [pImg, setPImg] = useState('');
  const [pAvail, setPAvail] = useState(true);
  const [pCalories, setPCalories] = useState(420);
  const [pVariants, setPVariants] = useState<ProductVariant[]>([]);
  const [pAddons, setPAddons] = useState<ProductAddon[]>([]);
  const [pRecipe, setPRecipe] = useState<RecipeItem[]>([]);
  const [deleteCatTarget, setDeleteCatTarget] = useState<MenuCategory | null>(null);
  const [busy, setBusy] = useState(false);

  const sortedCats = useMemo(() => [...categories].sort((a, b) => a.sortOrder - b.sortOrder), [categories]);
  const allThumb = useMemo(() => products.find((p) => p.imageUrl)?.imageUrl || '', [products]);

  const categoryThumbs = useMemo(() => {
    const map: Record<string, string> = {};
    for (const c of sortedCats) {
      const prod = products.find((p) => p.categoryId === c.id && p.imageUrl);
      if (prod?.imageUrl) map[c.id] = prod.imageUrl;
    }
    return map;
  }, [sortedCats, products]);

  const filteredProds = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products
      .filter((p) => (selectedCat === 'all' ? true : p.categoryId === selectedCat))
      .filter((p) => !q || p.name.toLowerCase().includes(q) || (p.nameUr || '').includes(q))
      .sort((a, b) => a.sortOrder - b.sortOrder);
  }, [products, selectedCat, search]);

  const openNewCat = () => {
    setEditCat(null);
    setCatName('');
    setCatNameUr('');
    setCatOrder(categories.length + 1);
    setCatModalOpen(true);
  };

  const openEditCat = (c: MenuCategory) => {
    setEditCat(c);
    setCatName(c.name);
    setCatNameUr(c.nameUr || '');
    setCatOrder(c.sortOrder);
    setCatModalOpen(true);
  };

  const saveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRestaurant || !catName.trim()) return;
    setBusy(true);
    try {
      const id = editCat?.id || makeId('cat');
      const ref = doc(db, 'restaurants', activeRestaurant.id, 'categories', id);
      if (editCat) {
        await updateDoc(ref, {
          name: catName.trim(),
          nameUr: catNameUr.trim(),
          sortOrder: Number(catOrder) || 1,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, {
          id,
          restaurantId: activeRestaurant.id,
          name: catName.trim(),
          nameUr: catNameUr.trim(),
          sortOrder: Number(catOrder) || 1,
          active: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await syncPublicMenu(activeRestaurant.id);
      setCatModalOpen(false);
      toast('Category saved and synced to QR menu.', 'success');
    } catch (err) {
      console.error(err);
      toast('Failed to save category.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const openNewProd = () => {
    setEditProd(null);
    setPName('');
    setPNameUr('');
    setPCat(sortedCats[0]?.id || '');
    setPDesc('');
    setPPrice(950);
    setPPrep(15);
    setPImg('');
    setPAvail(true);
    setPCalories(420);
    setPVariants([]);
    setPAddons([]);
    setPRecipe([]);
    setProdModalOpen(true);
  };

  const openEditProd = (p: MenuProduct) => {
    setEditProd(p);
    setPName(p.name);
    setPNameUr(p.nameUr || '');
    setPCat(p.categoryId);
    setPDesc(p.description || '');
    setPPrice(p.price);
    setPPrep(p.prepTimeMin ?? 15);
    setPImg(p.imageUrl || '');
    setPAvail(p.available);
    setPCalories(p.calories ?? 420);
    setPVariants(p.variants || []);
    setPAddons(p.addons || []);
    setPRecipe(p.recipe || []);
    setProdModalOpen(true);
  };

  const saveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRestaurant || !pName.trim() || !pCat) {
      toast('Please provide a dish name and category.', 'error');
      return;
    }
    if (pPrice < 0) {
      toast('Price cannot be negative.', 'error');
      return;
    }
    setBusy(true);
    try {
      const id = editProd?.id || makeId('prod');
      const ref = doc(db, 'restaurants', activeRestaurant.id, 'products', id);
      const cleanVariants = pVariants
        .filter((v) => v.name.trim())
        .slice(0, 10)
        .map((v) => ({ id: v.id || makeId('var'), name: v.name.trim().slice(0, 60), priceDelta: Number(v.priceDelta) || 0 }));
      const cleanAddons = pAddons
        .filter((a) => a.name.trim())
        .slice(0, 10)
        .map((a) => ({ id: a.id || makeId('add'), name: a.name.trim().slice(0, 60), price: Math.max(0, Number(a.price) || 0) }));
      const common = {
        categoryId: pCat,
        name: pName.trim(),
        nameUr: pNameUr.trim(),
        description: pDesc.trim(),
        price: Number(pPrice) || 0,
        imageUrl: pImg.trim(),
        available: pAvail,
        prepTimeMin: Number(pPrep) || 15,
        calories: Number(pCalories) || 0,
        variants: cleanVariants,
        addons: cleanAddons,
        recipe: pRecipe.filter((r) => r.ingredientId && r.qty > 0),
        sortOrder: editProd?.sortOrder ?? products.length + 1,
        updatedAt: serverTimestamp(),
      };
      if (editProd) {
        await updateDoc(ref, common);
      } else {
        await setDoc(ref, {
          ...common,
          id,
          restaurantId: activeRestaurant.id,
          servings: 1,
          isDemo: false,
          createdAt: serverTimestamp(),
        });
      }
      await syncPublicMenu(activeRestaurant.id);
      setProdModalOpen(false);
      toast('Dish saved and live on POS & QR Menu.', 'success');
    } catch (err) {
      console.error(err);
      toast('Could not save dish.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const reorderCategory = async (cat: MenuCategory, direction: 'up' | 'down') => {
    if (!activeRestaurant) return;
    const idx = sortedCats.findIndex((c) => c.id === cat.id);
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= sortedCats.length) return;
    const other = sortedCats[swapIdx];
    try {
      await Promise.all([
        updateDoc(doc(db, 'restaurants', activeRestaurant.id, 'categories', cat.id), {
          sortOrder: other.sortOrder === cat.sortOrder ? (direction === 'up' ? cat.sortOrder - 1 : cat.sortOrder + 1) : other.sortOrder,
          updatedAt: serverTimestamp(),
        }),
        updateDoc(doc(db, 'restaurants', activeRestaurant.id, 'categories', other.id), {
          sortOrder: cat.sortOrder,
          updatedAt: serverTimestamp(),
        }),
      ]);
      await syncPublicMenu(activeRestaurant.id);
      toast('Category order updated.', 'success');
    } catch {
      toast('Could not reorder categories.', 'error');
    }
  };

  const toggleAvailability = async (p: MenuProduct) => {
    if (!activeRestaurant) return;
    try {
      await updateDoc(doc(db, 'restaurants', activeRestaurant.id, 'products', p.id), {
        available: !p.available,
        updatedAt: serverTimestamp(),
      });
      await syncPublicMenu(activeRestaurant.id);
      toast(`${p.name} marked ${!p.available ? 'available' : 'unavailable'}.`, 'success');
    } catch {
      toast('Could not update availability.', 'error');
    }
  };

  const addRecipeLine = () => {
    const first = ingredients[0];
    if (!first) {
      toast('Add an ingredient in Inventory first.', 'info');
      return;
    }
    setPRecipe((prev) => [...prev, { ingredientId: first.id, name: first.name, qty: 1, unit: first.unit }]);
  };

  return (
    <div className="space-y-5">
      {/* Horizontal Rounded Photo Category Strip matching Right Reference Screen */}
      {tab === 'products' && (
        <div className="flex gap-3 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setSelectedCat('all')}
            className={`flex w-[92px] shrink-0 flex-col overflow-hidden rounded-[22px] bg-white shadow-soft transition-all ${
              selectedCat === 'all' ? 'ring-2 ring-[#3FA836] ring-offset-2 ring-offset-[#C8F3B9]' : 'hover:-translate-y-0.5'
            }`}
          >
            <div className="h-[68px] w-full overflow-hidden bg-[#EEF9EA]">
              <FoodImage src={allThumb} alt="All Categories" className="h-full w-full" fallbackLabel="All" />
            </div>
            <div className={`px-2 py-1.5 text-center text-[11px] font-bold truncate ${selectedCat === 'all' ? 'bg-[#ECF8EC] text-[#1F7A3E]' : 'bg-[#F5F4FC] text-[#1B1B2F]'}`}>
              All ({products.length})
            </div>
          </button>

          {sortedCats.map((c, idx) => {
            const active = selectedCat === c.id;
            const stripBg = idx % 2 === 0 ? 'bg-[#EEF9EA]' : 'bg-[#F2F1FE]';
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => setSelectedCat(c.id)}
                className={`flex w-[92px] shrink-0 flex-col overflow-hidden rounded-[22px] bg-white shadow-soft transition-all ${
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
      )}

      {/* White Rounded-[32px] Main Sheet */}
      <div className="rounded-[32px] bg-white p-5 shadow-soft sm:p-7 space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="font-display text-2xl font-extrabold tracking-tight text-[#1B1B2F]">
              Menu &amp; Recipes
            </h1>
            <p className="text-xs text-[#5F627A]">
              Manage dishes, Urdu labels, availability, and linked recipes · Auto-syncs to QR menu
            </p>
          </div>
          <button
            type="button"
            onClick={tab === 'products' ? openNewProd : openNewCat}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-[#EE6C9C] px-5 text-xs font-bold text-white shadow-soft transition-colors hover:bg-[#E1588B] whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            {tab === 'products' ? 'Add Dish' : 'Add Category'}
          </button>
        </div>

        {/* Underline Tabs + Search */}
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#EFEFF7] pb-3">
          <div className="flex items-center gap-6">
            {[
              { key: 'products' as const, label: `Products (${products.length})` },
              { key: 'categories' as const, label: `Categories (${categories.length})` },
            ].map((t) => {
              const active = tab === t.key;
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setTab(t.key)}
                  className={`relative pb-2 text-sm font-bold transition-colors ${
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

          {tab === 'products' && (
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5F627A]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search dishes..."
                className="min-h-[40px] w-full rounded-full bg-[#F5F4FC] pl-10 pr-4 text-xs font-medium text-[#1B1B2F] placeholder:text-[#8A8DA4] focus:bg-white focus:ring-2 focus:ring-[#7E75E6]/40 focus:outline-none"
              />
            </div>
          )}
        </div>

        {tab === 'products' ? (
          filteredProds.length === 0 ? (
            <div className="rounded-[24px] bg-[#F5F4FC] p-12 text-center text-sm text-[#5F627A]">
              No dishes found. Add your first menu item above.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {filteredProds.map((p) => {
                const cat = categories.find((c) => c.id === p.categoryId);
                return (
                  <div key={p.id} className="overflow-hidden rounded-[24px] bg-[#F9F8FE] shadow-soft transition-all hover:bg-white hover:ring-2 hover:ring-[#C8F3B9]">
                    <div className="relative h-40 w-full overflow-hidden">
                      <FoodImage src={p.imageUrl} alt={p.name} className="h-full w-full" fallbackLabel={p.name} />
                      <div className="absolute bottom-2.5 left-2.5 flex items-center gap-1.5">
                        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#C8F3B9] text-[#1F7A3E] shadow-xs">
                          <Clock className="h-3 w-3" />
                        </span>
                        <span className="rounded-full bg-[#1B1B2F]/65 px-2 py-0.5 text-[10px] font-bold text-white">
                          {p.prepTimeMin ?? 15} min
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setPreviewProd(p)}
                        aria-label="Preview dish card"
                        className="absolute bottom-2.5 right-2.5 flex h-7 w-7 items-center justify-center rounded-full bg-white text-[#1B1B2F] shadow-soft hover:scale-110 transition-transform"
                      >
                        <Bookmark className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="p-4 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate font-display text-sm font-extrabold text-[#1B1B2F]">{p.name}</p>
                          <p className="text-[11px] text-[#5F627A]">
                            {cat?.name || 'Uncategorized'}
                            {(p.variants?.length || 0) > 0 ? ` · ${p.variants!.length} opts` : ''}
                            {(p.addons?.length || 0) > 0 ? ` · ${p.addons!.length} add-ons` : ''}
                            {` · ${p.recipe?.length || 0} recipe`}
                          </p>
                        </div>
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#FDEED4] px-2.5 py-1 font-mono text-[11px] font-extrabold text-[#8A4B08] tabular-nums">
                          <Flame className="h-3 w-3 text-[#E87A2A]" />
                          {formatCurrency(p.price, currency)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 border-t border-[#EFEFF7] pt-3">
                        <button
                          type="button"
                          onClick={() => toggleAvailability(p)}
                          className={`rounded-full px-3.5 py-1.5 text-[11px] font-bold transition-colors ${
                            p.available ? 'bg-[#ECF8EC] text-[#1F7A3E] hover:bg-[#C8F3B9]' : 'bg-[#FAEBF2] text-[#B42318]'
                          }`}
                        >
                          {p.available ? 'Available' : 'Sold out'}
                        </button>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditProd(p)}
                            aria-label="Edit dish"
                            className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-[#1B1B2F] shadow-xs hover:bg-[#DCD8FC]"
                          >
                            <Edit2 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              if (!activeRestaurant) return;
                              await deleteSubdoc(activeRestaurant.id, 'products', p.id);
                              await syncPublicMenu(activeRestaurant.id);
                              toast('Dish removed.', 'info');
                            }}
                            aria-label="Delete dish"
                            className="flex h-8 w-8 items-center justify-center rounded-full bg-[#FAEBF2] text-[#B42318] hover:bg-[#F5D6E4]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )
        ) : (
          <div className="overflow-x-auto rounded-[24px] bg-[#F9F8FE]">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#EEF9EA] text-xs font-bold text-[#1F7A3E]">
                <tr>
                  <th className="px-6 py-3.5">Order</th>
                  <th className="px-4 py-3.5">Category (EN)</th>
                  <th className="px-4 py-3.5">Urdu Label</th>
                  <th className="px-4 py-3.5">Items</th>
                  <th className="px-6 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFEFF7]">
                {sortedCats.map((c, idx) => (
                  <tr key={c.id} className="hover:bg-white/80">
                    <td className="px-6 py-3.5">
                      <div className="inline-flex items-center gap-1.5">
                        <span className="font-mono text-xs tabular-nums w-5">{c.sortOrder}</span>
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => reorderCategory(c, 'up')}
                          aria-label="Move category up"
                          className="flex h-7 w-7 items-center justify-center rounded-lg bg-white text-[#5F627A] hover:bg-[#EAE7FD] disabled:opacity-30"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === sortedCats.length - 1}
                          onClick={() => reorderCategory(c, 'down')}
                          aria-label="Move category down"
                          className="flex h-7 w-7 items-center justify-center rounded-lg bg-white text-[#5F627A] hover:bg-[#EAE7FD] disabled:opacity-30"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 font-bold text-[#1B1B2F]">{c.name}</td>
                    <td className="px-4 py-3.5 font-medium text-[#7E75E6]">{c.nameUr || '—'}</td>
                    <td className="px-4 py-3.5 font-mono text-xs tabular-nums">
                      {products.filter((p) => p.categoryId === c.id).length}
                    </td>
                    <td className="px-6 py-3.5 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openEditCat(c)}
                          className="rounded-full bg-[#EAE7FD] px-4 py-1.5 text-xs font-bold text-[#4E46C6] hover:bg-[#DCD8FC]"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteCatTarget(c)}
                          aria-label="Delete category"
                          className="flex h-8 w-8 items-center justify-center rounded-full bg-[#FAEBF2] text-[#B42318] hover:bg-[#F5D6E4]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Dish Detail Preview Modal */}
      <DishDetailModal
        product={previewProd}
        currency={currency}
        onClose={() => setPreviewProd(null)}
        primaryActionLabel="Edit Dish"
        onPrimaryAction={(prod) => {
          setPreviewProd(null);
          openEditProd(prod);
        }}
      />

      {/* Category Modal */}
      <Modal
        open={catModalOpen}
        onClose={() => setCatModalOpen(false)}
        title={editCat ? 'Edit Category' : 'Add Category'}
      >
        <form onSubmit={saveCategory} className="space-y-4">
          <label className="block">
            <span className="text-xs font-bold text-[#1B1B2F]">Category Name (English) *</span>
            <input
              type="text"
              required
              value={catName}
              onChange={(e) => setCatName(e.target.value)}
              className="mt-1 min-h-[42px] w-full rounded-2xl border border-[#EAE8F5] bg-[#F9F8FE] px-3 text-sm"
            />
          </label>
          <label className="block">
            <span className="text-xs font-bold text-[#1B1B2F]">Urdu Name (Optional)</span>
            <input
              type="text"
              value={catNameUr}
              onChange={(e) => setCatNameUr(e.target.value)}
              className="mt-1 min-h-[42px] w-full rounded-2xl border border-[#EAE8F5] bg-[#F9F8FE] px-3 text-sm"
            />
          </label>
          <label className="block">
            <span className="text-xs font-bold text-[#1B1B2F]">Display Order</span>
            <input
              type="number"
              min={1}
              value={catOrder}
              onChange={(e) => setCatOrder(Number(e.target.value))}
              className="mt-1 min-h-[42px] w-full rounded-2xl border border-[#EAE8F5] bg-[#F9F8FE] px-3 font-mono text-sm"
            />
          </label>
          <button
            type="submit"
            disabled={busy}
            className="min-h-[46px] w-full rounded-full bg-[#7E75E6] text-sm font-bold text-white shadow-soft"
          >
            {busy ? 'Saving...' : 'Save Category'}
          </button>
        </form>
      </Modal>

      {/* Product Modal */}
      <Modal
        open={prodModalOpen}
        onClose={() => setProdModalOpen(false)}
        title={editProd ? 'Edit Dish' : 'Add New Dish'}
        maxWidthClass="max-w-xl"
      >
        <form onSubmit={saveProduct} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs font-bold text-[#1B1B2F]">Dish Name *</span>
              <input
                type="text"
                required
                value={pName}
                onChange={(e) => setPName(e.target.value)}
                className="mt-1 min-h-[40px] w-full rounded-2xl border border-[#EAE8F5] bg-[#F9F8FE] px-3 text-sm"
              />
            </label>
            <label className="block">
              <span className="text-xs font-bold text-[#1B1B2F]">Urdu Name</span>
              <input
                type="text"
                value={pNameUr}
                onChange={(e) => setPNameUr(e.target.value)}
                className="mt-1 min-h-[40px] w-full rounded-2xl border border-[#EAE8F5] bg-[#F9F8FE] px-3 text-sm"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <label className="block col-span-2 sm:col-span-1">
              <span className="text-xs font-bold text-[#1B1B2F]">Category *</span>
              <select
                required
                value={pCat}
                onChange={(e) => setPCat(e.target.value)}
                className="mt-1 min-h-[40px] w-full rounded-2xl border border-[#EAE8F5] bg-[#F9F8FE] px-3 text-sm"
              >
                {sortedCats.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-xs font-bold text-[#1B1B2F]">Price ({currency}) *</span>
              <input
                type="number"
                min={0}
                required
                value={pPrice}
                onChange={(e) => setPPrice(Number(e.target.value))}
                className="mt-1 min-h-[40px] w-full rounded-2xl border border-[#EAE8F5] bg-[#F9F8FE] px-3 font-mono text-sm"
              />
            </label>
            <label className="block">
              <span className="text-xs font-bold text-[#1B1B2F]">Prep Min</span>
              <input
                type="number"
                min={1}
                value={pPrep}
                onChange={(e) => setPPrep(Number(e.target.value))}
                className="mt-1 min-h-[40px] w-full rounded-2xl border border-[#EAE8F5] bg-[#F9F8FE] px-3 font-mono text-sm"
              />
            </label>
          </div>

          <label className="block">
            <span className="text-xs font-bold text-[#1B1B2F]">Description</span>
            <textarea
              rows={2}
              value={pDesc}
              onChange={(e) => setPDesc(e.target.value)}
              className="mt-1 w-full rounded-2xl border border-[#EAE8F5] bg-[#F9F8FE] px-3 py-2 text-sm"
            />
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs font-bold text-[#1B1B2F]">Image URL (optional)</span>
              <input
                type="text"
                value={pImg}
                onChange={(e) => setPImg(e.target.value)}
                placeholder="/src/assets/images/..."
                className="mt-1 min-h-[40px] w-full rounded-2xl border border-[#EAE8F5] bg-[#F9F8FE] px-3 text-xs"
              />
            </label>
            <label className="block">
              <span className="text-xs font-bold text-[#1B1B2F]">Calories (kcal)</span>
              <input
                type="number"
                min={0}
                value={pCalories}
                onChange={(e) => setPCalories(Number(e.target.value))}
                className="mt-1 min-h-[40px] w-full rounded-2xl border border-[#EAE8F5] bg-[#F9F8FE] px-3 font-mono text-sm"
              />
            </label>
          </div>

          {/* Reusable Product Variations (sizes, drink flavors, styles, etc.) */}
          <div className="rounded-2xl bg-[#F5F4FC] p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-bold text-[#1B1B2F]">Options / Variants (up to 10)</p>
                <p className="text-[10px] text-[#5F627A]">e.g. Small / Medium / Large, Coca-Cola / Pepsi / Sprite, Mild / Spicy</p>
              </div>
              <button
                type="button"
                disabled={pVariants.length >= 10}
                onClick={() => setPVariants((prev) => [...prev, { id: makeId('var'), name: '', priceDelta: 0 }])}
                className="text-xs font-bold text-[#7E75E6] hover:underline disabled:opacity-40 shrink-0"
              >
                + Add Option
              </button>
            </div>
            {pVariants.length === 0 ? (
              <p className="text-[11px] text-[#5F627A]">No options configured — base price applies.</p>
            ) : (
              pVariants.map((v, i) => (
                <div key={v.id || i} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={v.name}
                    placeholder="Option name (e.g. Large / Pepsi)"
                    onChange={(e) =>
                      setPVariants((prev) => prev.map((x, idx) => (idx === i ? { ...x, name: e.target.value } : x)))
                    }
                    className="min-h-[36px] flex-1 rounded-xl border border-[#EAE8F5] bg-white px-2.5 text-xs"
                  />
                  <input
                    type="number"
                    value={v.priceDelta}
                    placeholder="+/-"
                    title="Price difference relative to base price"
                    onChange={(e) =>
                      setPVariants((prev) => prev.map((x, idx) => (idx === i ? { ...x, priceDelta: Number(e.target.value) } : x)))
                    }
                    className="min-h-[36px] w-24 rounded-xl border border-[#EAE8F5] bg-white px-2 font-mono text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => setPVariants((prev) => prev.filter((_, idx) => idx !== i))}
                    className="text-[#B42318]"
                    aria-label="Remove option"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))
            )}
          </div>

          {/* Reusable Add-ons / Extras */}
          <div className="rounded-2xl bg-[#EEF9EA] p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-bold text-[#1F7A3E]">Add-ons &amp; Extras (up to 10)</p>
                <p className="text-[10px] text-[#1B4332]/70">e.g. Extra Ice, No Ice, Lemon Slice, Extra Cheese, Garlic Dip</p>
              </div>
              <button
                type="button"
                disabled={pAddons.length >= 10}
                onClick={() => setPAddons((prev) => [...prev, { id: makeId('add'), name: '', price: 0 }])}
                className="text-xs font-bold text-[#1F7A3E] hover:underline disabled:opacity-40 shrink-0"
              >
                + Add Extra
              </button>
            </div>
            {pAddons.length === 0 ? (
              <p className="text-[11px] text-[#1B4332]/70">No add-ons configured — optional.</p>
            ) : (
              pAddons.map((a, i) => (
                <div key={a.id || i} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={a.name}
                    placeholder="Add-on name (e.g. Extra Ice / Lemon)"
                    onChange={(e) =>
                      setPAddons((prev) => prev.map((x, idx) => (idx === i ? { ...x, name: e.target.value } : x)))
                    }
                    className="min-h-[36px] flex-1 rounded-xl border border-[#C8F3B9] bg-white px-2.5 text-xs"
                  />
                  <input
                    type="number"
                    min={0}
                    value={a.price}
                    placeholder="Price"
                    onChange={(e) =>
                      setPAddons((prev) => prev.map((x, idx) => (idx === i ? { ...x, price: Number(e.target.value) } : x)))
                    }
                    className="min-h-[36px] w-24 rounded-xl border border-[#C8F3B9] bg-white px-2 font-mono text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => setPAddons((prev) => prev.filter((_, idx) => idx !== i))}
                    className="text-[#B42318]"
                    aria-label="Remove add-on"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))
            )}
          </div>

          {/* Recipe linking */}
          <div className="rounded-2xl bg-[#F5F4FC] p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold text-[#1B1B2F]">Ingredient Recipe (auto-deducted on sale)</p>
              <button
                type="button"
                onClick={addRecipeLine}
                className="text-xs font-bold text-[#7E75E6] hover:underline"
              >
                + Add Ingredient
              </button>
            </div>
            {pRecipe.length === 0 ? (
              <p className="text-[11px] text-[#5F627A]">No recipe linked — optional.</p>
            ) : (
              pRecipe.map((line, i) => (
                <div key={i} className="flex items-center gap-2">
                  <select
                    value={line.ingredientId}
                    onChange={(e) => {
                      const ing = ingredients.find((x) => x.id === e.target.value);
                      if (!ing) return;
                      setPRecipe((prev) =>
                        prev.map((r, idx) =>
                          idx === i ? { ...r, ingredientId: ing.id, name: ing.name, unit: ing.unit } : r
                        )
                      );
                    }}
                    className="min-h-[36px] flex-1 rounded-xl border border-[#EAE8F5] bg-white px-2 text-xs"
                  >
                    {ingredients.map((ing) => (
                      <option key={ing.id} value={ing.id}>
                        {ing.name} ({ing.unit})
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={line.qty}
                    onChange={(e) =>
                      setPRecipe((prev) =>
                        prev.map((r, idx) => (idx === i ? { ...r, qty: Number(e.target.value) } : r))
                      )
                    }
                    className="min-h-[36px] w-20 rounded-xl border border-[#EAE8F5] bg-white px-2 font-mono text-xs"
                  />
                  <span className="text-[11px] text-[#5F627A] w-10">{line.unit}</span>
                  <button
                    type="button"
                    onClick={() => setPRecipe((prev) => prev.filter((_, idx) => idx !== i))}
                    className="text-[#B42318]"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))
            )}
          </div>

          <label className="flex items-center gap-2 text-xs font-bold text-[#1B1B2F]">
            <input type="checkbox" checked={pAvail} onChange={(e) => setPAvail(e.target.checked)} />
            Available for ordering
          </label>

          <button
            type="submit"
            disabled={busy}
            className="min-h-[46px] w-full rounded-full bg-[#7E75E6] text-sm font-bold text-white shadow-soft"
          >
            {busy ? 'Saving...' : 'Save Dish'}
          </button>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteCatTarget)}
        onClose={() => setDeleteCatTarget(null)}
        onConfirm={async () => {
          if (!activeRestaurant || !deleteCatTarget) return;
          const id = deleteCatTarget.id;
          const name = deleteCatTarget.name;
          setDeleteCatTarget(null);
          await deleteSubdoc(activeRestaurant.id, 'categories', id);
          await syncPublicMenu(activeRestaurant.id);
          toast(`Category "${name}" deleted.`, 'info');
        }}
        title={`Delete "${deleteCatTarget?.name || ''}"?`}
        description={
          deleteCatTarget && products.some((p) => p.categoryId === deleteCatTarget.id)
            ? `This category still has ${products.filter((p) => p.categoryId === deleteCatTarget.id).length} items. Move or reassign them after deleting so they remain visible on the QR menu.`
            : 'This category will be removed from your menu and QR catalog.'
        }
        confirmLabel="Delete Category"
        tone="danger"
      />
    </div>
  );
};
