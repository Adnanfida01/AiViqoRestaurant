import React, { useMemo, useState } from 'react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { MessageCircle, Plus, Search } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { db } from '../../lib/firebase';
import { buildWhatsAppLink, formatCurrency, makeId } from '../../lib/utils';
import { Modal } from '../ui/Modal';

export const CustomersView: React.FC = () => {
  const { activeRestaurant, customers, toast } = useApp();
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
      (c) => !q || c.name.toLowerCase().includes(q) || c.phone.includes(q) || (c.email || '').toLowerCase().includes(q)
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

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-[#1A1A2E]">
            Customers
          </h1>
          <p className="text-xs text-[#5D6078]">
            Scoped guest profiles, phone deduplication, spending history &amp; WhatsApp click-to-chat
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5D6078]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name or phone..."
              className="min-h-[40px] rounded-2xl border border-[#E7E7F2] bg-white pl-10 pr-4 text-xs"
            />
          </div>
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-2xl bg-[#6E64E6] px-4 text-xs font-bold text-white"
          >
            <Plus className="h-4 w-4" />
            Add Guest
          </button>
        </div>
      </div>

      <div className="overflow-hidden rounded-3xl border border-[#E7E7F2] bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#F6F6FB] text-xs font-semibold text-[#5D6078]">
              <tr>
                <th className="px-6 py-3">Customer</th>
                <th className="px-4 py-3">Phone</th>
                <th className="px-4 py-3">Orders</th>
                <th className="px-4 py-3">Total Spent</th>
                <th className="px-4 py-3">Loyalty Points</th>
                <th className="px-6 py-3 text-right">WhatsApp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFEFF7]">
              {filtered.map((c) => (
                <tr key={c.id}>
                  <td className="px-6 py-3.5">
                    <p className="font-semibold text-[#1A1A2E]">{c.name}</p>
                    {c.notes && <p className="text-[11px] text-[#5D6078]">{c.notes}</p>}
                  </td>
                  <td className="px-4 py-3.5 font-mono text-xs text-[#5D6078]">{c.phone}</td>
                  <td className="px-4 py-3.5 font-mono text-xs tabular-nums">{c.ordersCount}</td>
                  <td className="px-4 py-3.5 font-mono font-semibold tabular-nums text-[#1A1A2E]">
                    {formatCurrency(c.totalSpent, currency)}
                  </td>
                  <td className="px-4 py-3.5 font-mono text-xs font-bold text-[#6E64E6] tabular-nums">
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
                      className="inline-flex items-center gap-1 rounded-xl bg-[#E9F7EC] px-3 py-1.5 text-xs font-bold text-[#1F7A3E] hover:bg-[#D5F0DC]"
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

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Add Customer Profile">
        <form onSubmit={addCustomer} className="space-y-4">
          <label className="block">
            <span className="text-xs font-semibold">Full Name *</span>
            <input required value={name} onChange={(e) => setName(e.target.value)} className="mt-1 min-h-[40px] w-full rounded-xl border border-[#E7E7F2] px-3 text-sm" />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs font-semibold">Phone *</span>
              <input required value={phone} onChange={(e) => setPhone(e.target.value)} className="mt-1 min-h-[40px] w-full rounded-xl border border-[#E7E7F2] px-3 text-sm" />
            </label>
            <label className="block">
              <span className="text-xs font-semibold">Email (optional)</span>
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1 min-h-[40px] w-full rounded-xl border border-[#E7E7F2] px-3 text-sm" />
            </label>
          </div>
          <label className="block">
            <span className="text-xs font-semibold">Notes</span>
            <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Preferences or allergies" className="mt-1 min-h-[40px] w-full rounded-xl border border-[#E7E7F2] px-3 text-sm" />
          </label>
          <button type="submit" disabled={busy} className="min-h-[44px] w-full rounded-2xl bg-[#6E64E6] text-sm font-bold text-white">
            {busy ? 'Saving...' : 'Save Customer'}
          </button>
        </form>
      </Modal>
    </div>
  );
};
