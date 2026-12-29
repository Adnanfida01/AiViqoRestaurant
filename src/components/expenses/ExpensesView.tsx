import React, { useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { deleteSubdoc, saveExpenseRecord } from '../../lib/restaurantService';
import { formatCurrency, todayIsoDate } from '../../lib/utils';
import type { Expense, ExpenseCategory } from '../../types/restaurant';
import { Modal } from '../ui/Modal';

const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'rent',
  'electricity',
  'gas',
  'salaries',
  'supplies',
  'maintenance',
  'marketing',
  'other',
];

export const ExpensesView: React.FC = () => {
  const { activeRestaurant, expenses, firebaseUser, profile, toast } = useApp();
  const currency = activeRestaurant?.currency || 'PKR';

  const [catFilter, setCatFilter] = useState<'all' | ExpenseCategory>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editItem, setEditItem] = useState<Expense | null>(null);
  const [category, setCategory] = useState<ExpenseCategory>('supplies');
  const [amount, setAmount] = useState(5000);
  const [expenseDate, setExpenseDate] = useState(todayIsoDate());
  const [description, setDescription] = useState('');
  const [receiptRef, setReceiptRef] = useState('');
  const [busy, setBusy] = useState(false);

  const filtered = useMemo(
    () =>
      [...expenses]
        .filter((e) => (catFilter === 'all' ? true : e.category === catFilter))
        .sort((a, b) => b.expenseDate.localeCompare(a.expenseDate)),
    [expenses, catFilter]
  );

  const totalAmount = filtered.reduce((s, e) => s + e.amount, 0);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRestaurant || !firebaseUser || amount <= 0 || !description.trim()) return;
    setBusy(true);
    try {
      await saveExpenseRecord({
        restaurantId: activeRestaurant.id,
        editId: editItem?.id,
        category,
        amount: Number(amount),
        expenseDate,
        description,
        receiptRef,
        actorUid: firebaseUser.uid,
        actorName: profile?.displayName || firebaseUser.displayName || 'Manager',
      });
      setModalOpen(false);
      setEditItem(null);
      setDescription('');
      setReceiptRef('');
      toast('Expense saved.', 'success');
    } catch {
      toast('Could not save expense.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-[#1A1A2E]">
            Expense Management
          </h1>
          <p className="text-xs text-[#5D6078]">
            Track utilities, supplies, rent, salaries, and maintenance · Feeds estimated profit report
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setEditItem(null);
            setCategory('supplies');
            setAmount(2500);
            setExpenseDate(todayIsoDate());
            setDescription('');
            setReceiptRef('');
            setModalOpen(true);
          }}
          className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-2xl bg-[#6E64E6] px-5 text-xs font-bold text-white hover:bg-[#5A50D4]"
        >
          <Plus className="h-4 w-4" />
          Add Expense
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-[#FCEEF4] p-5">
        <div>
          <p className="text-xs font-semibold text-[#B83268]">Filtered Expenses Total</p>
          <p className="mt-1 font-mono text-3xl font-extrabold text-[#1A1A2E] tabular-nums">
            {formatCurrency(totalAmount, currency)}
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setCatFilter('all')}
            className={`rounded-xl px-3 py-1.5 text-xs font-semibold ${
              catFilter === 'all' ? 'bg-white text-[#1A1A2E]' : 'text-[#7A3553]'
            }`}
          >
            All
          </button>
          {EXPENSE_CATEGORIES.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCatFilter(c)}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold capitalize ${
                catFilter === c ? 'bg-white text-[#1A1A2E]' : 'text-[#7A3553]'
              }`}
            >
              {c}
            </button>
          ))}
        </div>
      </div>

      <div className="overflow-hidden rounded-3xl border border-[#E7E7F2] bg-white">
        {filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#5D6078]">No expenses recorded yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F6F6FB] text-xs font-semibold text-[#5D6078]">
                <tr>
                  <th className="px-6 py-3">Date</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Description</th>
                  <th className="px-4 py-3">Receipt Ref</th>
                  <th className="px-4 py-3">Logged By</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-6 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFEFF7]">
                {filtered.map((ex) => (
                  <tr key={ex.id}>
                    <td className="px-6 py-3 font-mono text-xs tabular-nums">{ex.expenseDate}</td>
                    <td className="px-4 py-3 text-xs font-semibold capitalize text-[#1A1A2E]">{ex.category}</td>
                    <td className="px-4 py-3 text-[#1A1A2E]">{ex.description}</td>
                    <td className="px-4 py-3 font-mono text-xs text-[#5D6078]">{ex.receiptRef || '—'}</td>
                    <td className="px-4 py-3 text-xs text-[#5D6078]">{ex.createdByName || '—'}</td>
                    <td className="px-4 py-3 text-right font-mono font-bold text-[#B42318] tabular-nums">
                      {formatCurrency(ex.amount, currency)}
                    </td>
                    <td className="px-6 py-3 text-right">
                      <button
                        type="button"
                        onClick={async () => {
                          if (!activeRestaurant) return;
                          await deleteSubdoc(activeRestaurant.id, 'expenses', ex.id);
                          toast('Expense removed.', 'info');
                        }}
                        aria-label="Delete expense"
                        className="rounded-lg p-1.5 text-[#B42318] hover:bg-[#FDECEC]"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editItem ? 'Edit Expense' : 'Record Expense'}>
        <form onSubmit={submit} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs font-semibold">Category *</span>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
                className="mt-1 min-h-[40px] w-full rounded-xl border border-[#E7E7F2] bg-white px-3 text-sm capitalize"
              >
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-xs font-semibold">Date *</span>
              <input
                type="date"
                required
                value={expenseDate}
                onChange={(e) => setExpenseDate(e.target.value)}
                className="mt-1 min-h-[40px] w-full rounded-xl border border-[#E7E7F2] px-3 text-sm"
              />
            </label>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs font-semibold">Amount ({currency}) *</span>
              <input
                type="number"
                min={1}
                required
                value={amount}
                onChange={(e) => setAmount(Number(e.target.value))}
                className="mt-1 min-h-[40px] w-full rounded-xl border border-[#E7E7F2] px-3 font-mono text-sm"
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold">Receipt # / Ref</span>
              <input
                type="text"
                value={receiptRef}
                onChange={(e) => setReceiptRef(e.target.value)}
                placeholder="INV-4421"
                className="mt-1 min-h-[40px] w-full rounded-xl border border-[#E7E7F2] px-3 text-sm"
              />
            </label>
          </div>
          <label className="block">
            <span className="text-xs font-semibold">Description *</span>
            <input
              type="text"
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Weekly vegetable & dairy purchase"
              className="mt-1 min-h-[40px] w-full rounded-xl border border-[#E7E7F2] px-3 text-sm"
            />
          </label>
          <button type="submit" disabled={busy} className="min-h-[44px] w-full rounded-2xl bg-[#6E64E6] text-sm font-bold text-white">
            {busy ? 'Saving...' : 'Save Expense'}
          </button>
        </form>
      </Modal>
    </div>
  );
};
