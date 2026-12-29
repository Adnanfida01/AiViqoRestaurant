import React, { useMemo, useState } from 'react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { Loader2, MessageCircle, Plus, Search, Users } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { db } from '../../lib/firebase';
import { buildWhatsAppLink, formatCurrency, makeId } from '../../lib/utils';
import { Modal } from '../ui/Modal';
import { CustomersSkeleton } from '../ui/Skeleton';

export const CustomersView: React.FC = () => {
  const { activeRestaurant, customers, dataLoading, toast } = useApp();
  const currency = activeRestaurant?.currency || 'PKR';

  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers.filter(
      (c) =>
        !q ||
        c.name.toLowerCase().includes(q) ||
        c.phone.includes(q) ||
        (c.email || '').toLowerCase().includes(q)
    );
  }, [customers, search]);

  const addCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRestaurant || !name.trim() || !phone.trim()) return;
    const normalizedPhone = phone.replace(/[^\d]/g, '');
    const duplicate = customers.find((c) => c.phone.replace(/[^\d]/g, '') === normalizedPhone);
    if (duplicate) {
      toast(`Customer with phone ${phone} already exists (${duplicate.name}).`, 'error');
      return;
    }
    setBusy(true);
    try {
      const id = makeId('cust');
      await setDoc(doc(db, 'restaurants', activeRestaurant.id, 'customers', id), {
        id,
        restaurantId: activeRestaurant.id,
        name: name.trim(),
        phone: phone.trim(),
        email: email.trim(),
        notes: notes.trim(),
        totalSpent: 0,
        ordersCount: 0,
        loyaltyPoints: 0,
        isDemo: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setModalOpen(false);
      setName('');
      setPhone('');
      setEmail('');
      setNotes('');
      toast('Customer profile created.', 'success');
    } catch {
      toast('Could not save customer.', 'error');
    } finally {
      setBusy(false);
    }
  };

  if (dataLoading && customers.length === 0) {
    return <CustomersSkeleton />;
  }

  return (
    <div className="space-y-4 sm:space-y-5 animate-page-in">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-xl font-extrabold tracking-tight text-[#1B1B2F] sm:text-2xl">
            Customers
          </h1>
          <p className="mt-0.5 text-xs text-[#5F627A]">
            {customers.length} guest profile{customers.length === 1 ? '' : 's'} · Loyalty points &amp; WhatsApp outreach
          </p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative flex-1 sm:w-64 sm:flex-none">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5F627A]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name or phone..."
              className="min-h-[42px] w-full rounded-2xl border border-[#EAE9F4] bg-white pl-10 pr-4 text-sm text-[#1B1B2F] placeholder:text-[#8A8DA4] focus:border-[#7E75E6] focus:outline-none sm:text-xs"
            />
          </div>
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="btn-press inline-flex min-h-[42px] items-center justify-center gap-2 rounded-2xl bg-[#7E75E6] px-4 text-xs font-bold text-white shadow-soft hover:bg-[#655BD6]"
          >
            <Plus className="h-4 w-4" />
            Add Guest
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-3xl border border-[#EAE9F4] bg-white px-6 py-14 text-center shadow-soft">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#EAE7FD] text-[#655BD6]">
            <Users className="h-6 w-6" />
          </div>
          <p className="mt-4 font-display text-base font-bold text-[#1B1B2F]">No guests found</p>
          <p className="mt-1 max-w-xs text-xs text-[#5F627A]">
            {search
              ? 'No guest matches that search query.'
              : 'Add your first guest profile to track repeat orders and loyalty rewards.'}
          </p>
        </div>
      ) : (
        <>
          {/* Mobile Card Layout */}
          <div className="space-y-3 md:hidden">
            {filtered.map((c) => (
              <div
                key={c.id}
                className="rounded-3xl border border-[#EAE9F4] bg-white p-4 shadow-soft"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-display text-sm font-bold text-[#1B1B2F]">
                      {c.name}
                    </p>
                    <p className="mt-0.5 font-mono text-xs text-[#5F627A]">{c.phone}</p>
                    {c.notes && <p className="mt-1 text-[11px] text-[#5F627A]">{c.notes}</p>}
                  </div>
                  <span className="shrink-0 rounded-xl bg-[#EAE7FD] px-2.5 py-1 font-mono text-[11px] font-bold text-[#4E46C6] tabular-nums">
                    {c.loyaltyPoints} pts
                  </span>
                </div>
                <div className="mt-3 flex items-center justify-between gap-2 border-t border-[#F2F1FA] pt-3">
                  <div className="text-xs text-[#5F627A] tabular-nums">
                    <span className="font-bold text-[#1B1B2F]">
                      {formatCurrency(c.totalSpent, currency)}
                    </span>
                    {' · '}
                    {c.ordersCount} order{c.ordersCount === 1 ? '' : 's'}
                  </div>
                  <a
                    href={buildWhatsAppLink(
                      c.phone,
                      `Assalam-o-Alaikum ${c.name}, thank you for dining at ${activeRestaurant?.name || 'our restaurant'}!`
                    )}
                    target="_blank"
                    rel="noreferrer"
                    className="btn-press inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#E9F7EC] px-3 text-xs font-bold text-[#1F7A3E] hover:bg-[#D5F0DC]"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    Message
                  </a>
                </div>
              </div>
            ))}
          </div>

          {/* Desktop Table */}
          <div className="hidden overflow-hidden rounded-3xl border border-[#EAE9F4] bg-white shadow-soft md:block">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#F5F4FC] text-xs font-semibold text-[#5F627A]">
                  <tr>
                    <th className="px-6 py-3.5">Customer</th>
                    <th className="px-4 py-3.5">Phone</th>
                    <th className="px-4 py-3.5">Orders</th>
                    <th className="px-4 py-3.5">Total Spent</th>
                    <th className="px-4 py-3.5">Loyalty Points</th>
                    <th className="px-6 py-3.5 text-right">WhatsApp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F2F1FA]">
                  {filtered.map((c) => (
                    <tr key={c.id} className="transition-colors hover:bg-[#FAF9FE]">
                      <td className="px-6 py-3.5">
                        <p className="font-semibold text-[#1B1B2F]">{c.name}</p>
                        {c.notes && <p className="text-[11px] text-[#5F627A]">{c.notes}</p>}
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs text-[#5F627A]">{c.phone}</td>
                      <td className="px-4 py-3.5 font-mono text-xs tabular-nums">{c.ordersCount}</td>
                      <td className="px-4 py-3.5 font-mono font-semibold tabular-nums text-[#1B1B2F]">
                        {formatCurrency(c.totalSpent, currency)}
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs font-bold text-[#655BD6] tabular-nums">
                        {c.loyaltyPoints} pts
                      </td>
                      <td className="px-6 py-3.5 text-right">
                        <a
                          href={buildWhatsAppLink(
                            c.phone,
                            `Assalam-o-Alaikum ${c.name}, thank you for dining at ${activeRestaurant?.name || 'our restaurant'}!`
                          )}
                          target="_blank"
                          rel="noreferrer"
                          className="btn-press inline-flex items-center gap-1.5 rounded-xl bg-[#E9F7EC] px-3 py-1.5 text-xs font-bold text-[#1F7A3E] hover:bg-[#D5F0DC]"
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                          Message
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Add Customer Profile">
        <form onSubmit={addCustomer} className="space-y-4">
          <label className="block">
            <span className="text-xs font-semibold text-[#1B1B2F]">Full Name *</span>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1 min-h-[44px] w-full rounded-xl border border-[#EAE9F4] bg-[#F5F4FC] px-3.5 text-sm focus:border-[#7E75E6] focus:bg-white focus:outline-none"
            />
          </label>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs font-semibold text-[#1B1B2F]">Phone *</span>
              <input
                required
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-[#EAE9F4] bg-[#F5F4FC] px-3.5 text-sm focus:border-[#7E75E6] focus:bg-white focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-[#1B1B2F]">Email (optional)</span>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-[#EAE9F4] bg-[#F5F4FC] px-3.5 text-sm focus:border-[#7E75E6] focus:bg-white focus:outline-none"
              />
            </label>
          </div>
          <label className="block">
            <span className="text-xs font-semibold text-[#1B1B2F]">Notes</span>
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Preferences or allergies"
              className="mt-1 min-h-[44px] w-full rounded-xl border border-[#EAE9F4] bg-[#F5F4FC] px-3.5 text-sm focus:border-[#7E75E6] focus:bg-white focus:outline-none"
            />
          </label>
          <button
            type="submit"
            disabled={busy}
            className="btn-press inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl bg-[#7E75E6] text-sm font-bold text-white shadow-soft hover:bg-[#655BD6] disabled:opacity-60"
          >
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            {busy ? 'Saving...' : 'Save Customer'}
          </button>
        </form>
      </Modal>
    </div>
  );
};
