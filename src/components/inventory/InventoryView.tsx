import React, { useState } from 'react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { ArrowDownRight, ArrowUpRight, Plus } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { db } from '../../lib/firebase';
import { recordStockMovement } from '../../lib/restaurantService';
import { formatCurrency, makeId } from '../../lib/utils';
import type { Ingredient, StockMovementType } from '../../types/restaurant';
import { Modal } from '../ui/Modal';

export const InventoryView: React.FC = () => {
  const { activeRestaurant, ingredients, stockMovements, firebaseUser, toast } = useApp();
  const currency = activeRestaurant?.currency || 'PKR';

  const [tab, setTab] = useState<'stock' | 'history'>('stock');
  const [addOpen, setAddOpen] = useState(false);
  const [name, setName] = useState('');
  const [unit, setUnit] = useState('kg');
  const [currentStock, setCurrentStock] = useState(10);
  const [threshold, setThreshold] = useState(4);
  const [costPerUnit, setCostPerUnit] = useState(500);
  const [supplier, setSupplier] = useState('');

  const [adjustIng, setAdjustIng] = useState<Ingredient | null>(null);
  const [adjType, setAdjType] = useState<StockMovementType>('purchase');
  const [adjQty, setAdjQty] = useState(5);
  const [adjNote, setAdjNote] = useState('');
  const [busy, setBusy] = useState(false);

  const createIngredient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRestaurant || !firebaseUser || !name.trim()) return;
    setBusy(true);
    try {
      const id = makeId('ing');
      await setDoc(doc(db, 'restaurants', activeRestaurant.id, 'ingredients', id), {
        id,
        restaurantId: activeRestaurant.id,
        name: name.trim(),
        unit: unit.trim(),
        currentStock: Math.max(0, Number(currentStock)),
        lowStockThreshold: Math.max(0, Number(threshold)),
        costPerUnit: Math.max(0, Number(costPerUnit)),
        supplier: supplier.trim(),
        isDemo: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      const mvId = makeId('mv');
      await setDoc(doc(db, 'restaurants', activeRestaurant.id, 'stockMovements', mvId), {
        id: mvId,
        restaurantId: activeRestaurant.id,
        ingredientId: id,
        ingredientName: name.trim(),
        type: 'opening',
        qtyChange: Math.max(0, Number(currentStock)),
        unit: unit.trim(),
        balanceAfter: Math.max(0, Number(currentStock)),
        note: 'Opening stock recorded',
        createdByUid: firebaseUser.uid,
        createdAt: serverTimestamp(),
      });
      setAddOpen(false);
      setName('');
      setSupplier('');
      toast('Ingredient added to inventory.', 'success');
    } catch {
      toast('Could not add ingredient.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const applyAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRestaurant || !firebaseUser || !adjustIng) return;
    setBusy(true);
    try {
      const signedQty = adjType === 'adjustment' ? adjQty : Math.abs(adjQty);
      await recordStockMovement({
        restaurantId: activeRestaurant.id,
        ingredient: adjustIng,
        type: adjType,
        qtyChange: signedQty,
        note: adjNote.trim() || `${adjType} recorded`,
        actorUid: firebaseUser.uid,
      });
      setAdjustIng(null);
      setAdjNote('');
      toast(`Updated stock for ${adjustIng.name}.`, 'success');
    } catch {
      toast('Could not record stock movement.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-[#1A1A2E]">
            Inventory &amp; Ingredients
          </h1>
          <p className="text-xs text-[#5D6078]">
            Recipe-linked auto-deductions with immutable stock movement ledger
          </p>
        </div>
        <button
          type="button"
          onClick={() => setAddOpen(true)}
          className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-2xl bg-[#6E64E6] px-5 text-xs font-bold text-white hover:bg-[#5A50D4]"
        >
          <Plus className="h-4 w-4" />
          Add Ingredient
        </button>
      </div>

      <div className="flex gap-1 rounded-2xl border border-[#E7E7F2] bg-white p-1 w-fit">
        <button
          type="button"
          onClick={() => setTab('stock')}
          className={`rounded-xl px-4 py-1.5 text-xs font-semibold ${
            tab === 'stock' ? 'bg-[#EAE7FD] text-[#4E46C6]' : 'text-[#5D6078]'
          }`}
        >
          Current Stock ({ingredients.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('history')}
          className={`rounded-xl px-4 py-1.5 text-xs font-semibold ${
            tab === 'history' ? 'bg-[#EAE7FD] text-[#4E46C6]' : 'text-[#5D6078]'
          }`}
        >
          Movement Ledger ({stockMovements.length})
        </button>
      </div>

      {tab === 'stock' ? (
        <div className="overflow-hidden rounded-3xl border border-[#E7E7F2] bg-white">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F6F6FB] text-xs font-semibold text-[#5D6078]">
                <tr>
                  <th className="px-6 py-3">Ingredient</th>
                  <th className="px-4 py-3">Supplier</th>
                  <th className="px-4 py-3">Current Stock</th>
                  <th className="px-4 py-3">Threshold</th>
                  <th className="px-4 py-3">Unit Cost</th>
                  <th className="px-6 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFEFF7]">
                {ingredients.map((ing) => {
                  const low = ing.currentStock <= ing.lowStockThreshold;
                  return (
                    <tr key={ing.id} className={low ? 'bg-[#FCEEF4]/30' : ''}>
                      <td className="px-6 py-3.5">
                        <p className="font-semibold text-[#1A1A2E]">{ing.name}</p>
                        {low && <p className="text-[11px] font-semibold text-[#B42318]">Low stock — reorder</p>}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-[#5D6078]">{ing.supplier || '—'}</td>
                      <td className="px-4 py-3.5 font-mono font-bold tabular-nums text-[#1A1A2E]">
                        {ing.currentStock} {ing.unit}
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs tabular-nums text-[#5D6078]">
                        {ing.lowStockThreshold} {ing.unit}
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs tabular-nums text-[#5D6078]">
                        {formatCurrency(ing.costPerUnit, currency)}
                      </td>
                      <td className="px-6 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setAdjustIng(ing);
                            setAdjType('purchase');
                            setAdjQty(5);
                            setAdjNote('');
                          }}
                          className="rounded-xl bg-[#EAE7FD] px-3.5 py-1.5 text-xs font-bold text-[#4E46C6] hover:bg-[#DCD9FB]"
                        >
                          Stock In / Adjust
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="overflow-hidden rounded-3xl border border-[#E7E7F2] bg-white">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F6F6FB] text-xs font-semibold text-[#5D6078]">
                <tr>
                  <th className="px-6 py-3">Ingredient</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Change</th>
                  <th className="px-4 py-3">Balance After</th>
                  <th className="px-6 py-3">Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFEFF7]">
                {stockMovements.map((m) => (
                  <tr key={m.id}>
                    <td className="px-6 py-3 font-semibold text-[#1A1A2E]">{m.ingredientName}</td>
                    <td className="px-4 py-3 text-xs capitalize text-[#5D6078]">
                      {m.type.replace('_', ' ')}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs font-bold tabular-nums">
                      <span className={`inline-flex items-center gap-0.5 ${m.qtyChange >= 0 ? 'text-[#1F7A3E]' : 'text-[#B42318]'}`}>
                        {m.qtyChange >= 0 ? <ArrowUpRight className="h-3.5 w-3.5" /> : <ArrowDownRight className="h-3.5 w-3.5" />}
                        {m.qtyChange > 0 ? `+${m.qtyChange}` : m.qtyChange} {m.unit}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs tabular-nums">
                      {m.balanceAfter} {m.unit}
                    </td>
                    <td className="px-6 py-3 text-xs text-[#5D6078]">{m.note || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Add Ingredient">
        <form onSubmit={createIngredient} className="space-y-4">
          <div className="grid grid-cols-3 gap-3">
            <label className="col-span-2 block">
              <span className="text-xs font-semibold">Ingredient Name *</span>
              <input
                required
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1 min-h-[40px] w-full rounded-xl border border-[#E7E7F2] px-3 text-sm"
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold">Unit *</span>
              <input
                required
                type="text"
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                placeholder="kg / pcs"
                className="mt-1 min-h-[40px] w-full rounded-xl border border-[#E7E7F2] px-3 text-sm"
              />
            </label>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <label className="block">
              <span className="text-xs font-semibold">Opening Qty</span>
              <input
                type="number"
                step="0.01"
                min="0"
                value={currentStock}
                onChange={(e) => setCurrentStock(Number(e.target.value))}
                className="mt-1 min-h-[40px] w-full rounded-xl border border-[#E7E7F2] px-3 font-mono text-sm"
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold">Low Alert</span>
              <input
                type="number"
                step="0.01"
                min="0"
                value={threshold}
                onChange={(e) => setThreshold(Number(e.target.value))}
                className="mt-1 min-h-[40px] w-full rounded-xl border border-[#E7E7F2] px-3 font-mono text-sm"
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold">Cost ({currency})</span>
              <input
                type="number"
                min="0"
                value={costPerUnit}
                onChange={(e) => setCostPerUnit(Number(e.target.value))}
                className="mt-1 min-h-[40px] w-full rounded-xl border border-[#E7E7F2] px-3 font-mono text-sm"
              />
            </label>
          </div>
          <label className="block">
            <span className="text-xs font-semibold">Supplier</span>
            <input
              type="text"
              value={supplier}
              onChange={(e) => setSupplier(e.target.value)}
              className="mt-1 min-h-[40px] w-full rounded-xl border border-[#E7E7F2] px-3 text-sm"
            />
          </label>
          <button type="submit" disabled={busy} className="min-h-[44px] w-full rounded-2xl bg-[#6E64E6] text-sm font-bold text-white">
            {busy ? 'Saving...' : 'Save Ingredient'}
          </button>
        </form>
      </Modal>

      <Modal
        open={Boolean(adjustIng)}
        onClose={() => setAdjustIng(null)}
        title={`Update Stock · ${adjustIng?.name || ''}`}
        subtitle={`Current: ${adjustIng?.currentStock ?? 0} ${adjustIng?.unit || ''}`}
      >
        <form onSubmit={applyAdjustment} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs font-semibold">Movement Type</span>
              <select
                value={adjType}
                onChange={(e) => setAdjType(e.target.value as StockMovementType)}
                className="mt-1 min-h-[40px] w-full rounded-xl border border-[#E7E7F2] bg-white px-3 text-sm"
              >
                <option value="purchase">Stock Purchase (+)</option>
                <option value="adjustment">Manual Adjustment (+/-)</option>
              </select>
            </label>
            <label className="block">
              <span className="text-xs font-semibold">Quantity ({adjustIng?.unit})</span>
              <input
                type="number"
                step="0.01"
                required
                value={adjQty}
                onChange={(e) => setAdjQty(Number(e.target.value))}
                className="mt-1 min-h-[40px] w-full rounded-xl border border-[#E7E7F2] px-3 font-mono text-sm"
              />
            </label>
          </div>
          <label className="block">
            <span className="text-xs font-semibold">Note / Invoice Ref</span>
            <input
              type="text"
              value={adjNote}
              onChange={(e) => setAdjNote(e.target.value)}
              placeholder="e.g. Supplier delivery #INV-991"
              className="mt-1 min-h-[40px] w-full rounded-xl border border-[#E7E7F2] px-3 text-sm"
            />
          </label>
          <button type="submit" disabled={busy} className="min-h-[44px] w-full rounded-2xl bg-[#6E64E6] text-sm font-bold text-white">
            {busy ? 'Recording...' : 'Record Movement'}
          </button>
        </form>
      </Modal>
    </div>
  );
};
