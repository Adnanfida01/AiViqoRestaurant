import React, { useState } from 'react';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { Building2, Plus } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { db } from '../../lib/firebase';
import { createNewRestaurantTenant } from '../../lib/restaurantService';
import type { Restaurant, SubscriptionPlan } from '../../types/restaurant';
import { Modal } from '../ui/Modal';

export const SuperAdminView: React.FC = () => {
  const {
    restaurants,
    setActiveRestaurantId,
    refreshRestaurants,
    firebaseUser,
    profile,
    toast,
  } = useApp();

  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [currency, setCurrency] = useState('PKR');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [plan, setPlan] = useState<SubscriptionPlan>('growth');
  const [busy, setBusy] = useState(false);

  const toggleStatus = async (r: Restaurant) => {
    try {
      const next = r.status === 'active' ? 'suspended' : 'active';
      await updateDoc(doc(db, 'restaurants', r.id), {
        status: next,
        updatedAt: serverTimestamp(),
      });
      await refreshRestaurants();
      toast(`${r.name} is now ${next}.`, 'success');
    } catch {
      toast('Could not update restaurant status.', 'error');
    }
  };

  const onboard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !name.trim()) return;
    setBusy(true);
    try {
      const id = await createNewRestaurantTenant({
        name,
        slug: slug || name,
        currency,
        phone,
        address,
        ownerUid: firebaseUser.uid,
        ownerEmail: firebaseUser.email || '',
        ownerName: profile?.displayName || firebaseUser.displayName || 'Owner',
        subscriptionPlan: plan,
      });
      await refreshRestaurants();
      setActiveRestaurantId(id);
      setModalOpen(false);
      setName('');
      setSlug('');
      setPhone('');
      setAddress('');
      toast(`Tenant "${name}" onboarded.`, 'success');
    } catch {
      toast('Failed to onboard restaurant tenant.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const activeCount = restaurants.filter((r) => r.status === 'active').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-[#1A1A2E]">
            Platform Super Admin
          </h1>
          <p className="text-xs text-[#5D6078]">
            Multi-tenant provisioning, subscription plans, and account activation controls
          </p>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex min-h-[42px] items-center gap-2 rounded-2xl bg-[#6E64E6] px-5 text-xs font-bold text-white"
        >
          <Plus className="h-4 w-4" />
          Onboard Restaurant
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-3xl bg-[#EAE7FD] p-5">
          <p className="text-xs font-semibold text-[#4E46C6]">Total Tenants</p>
          <p className="mt-1 font-mono text-3xl font-bold text-[#1A1A2E] tabular-nums">{restaurants.length}</p>
        </div>
        <div className="rounded-3xl bg-[#E9F7EC] p-5">
          <p className="text-xs font-semibold text-[#1F7A3E]">Active Accounts</p>
          <p className="mt-1 font-mono text-3xl font-bold text-[#1A1A2E] tabular-nums">{activeCount}</p>
        </div>
        <div className="rounded-3xl bg-[#FCEEF4] p-5">
          <p className="text-xs font-semibold text-[#B83268]">Suspended</p>
          <p className="mt-1 font-mono text-3xl font-bold text-[#1A1A2E] tabular-nums">
            {restaurants.length - activeCount}
          </p>
        </div>
      </div>

      <div className="overflow-hidden rounded-3xl border border-[#E7E7F2] bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#F6F6FB] text-xs font-semibold text-[#5D6078]">
              <tr>
                <th className="px-6 py-3">Restaurant</th>
                <th className="px-4 py-3">Slug</th>
                <th className="px-4 py-3">Currency</th>
                <th className="px-4 py-3">Plan</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-6 py-3 text-right">Controls</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFEFF7]">
              {restaurants.map((r) => (
                <tr key={r.id}>
                  <td className="px-6 py-3.5">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EAE7FD] text-[#6E64E6]">
                        <Building2 className="h-4 w-4" />
                      </div>
                      <div>
                        <p className="font-bold text-[#1A1A2E]">{r.name}</p>
                        <p className="text-[11px] text-[#5D6078]">{r.isDemo ? 'Demo tenant' : 'Production tenant'}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3.5 font-mono text-xs text-[#5D6078]">/{r.slug}</td>
                  <td className="px-4 py-3.5 font-mono text-xs">{r.currency}</td>
                  <td className="px-4 py-3.5 text-xs font-semibold capitalize">{r.subscriptionPlan || 'starter'}</td>
                  <td className="px-4 py-3.5 text-xs font-bold capitalize">
                    <span className={r.status === 'active' ? 'text-[#1F7A3E]' : 'text-[#B42318]'}>{r.status}</span>
                  </td>
                  <td className="px-6 py-3.5 text-right space-x-2">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveRestaurantId(r.id);
                        toast(`Switched workspace to ${r.name}.`, 'info');
                      }}
                      className="rounded-xl bg-[#EAE7FD] px-3 py-1.5 text-xs font-bold text-[#4E46C6]"
                    >
                      Open
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleStatus(r)}
                      className="rounded-xl border border-[#E7E7F2] px-3 py-1.5 text-xs font-semibold hover:bg-[#F6F6FB]"
                    >
                      {r.status === 'active' ? 'Suspend' : 'Activate'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Onboard Restaurant Tenant">
        <form onSubmit={onboard} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs font-semibold">Restaurant Name *</span>
              <input required value={name} onChange={(e) => setName(e.target.value)} className="mt-1 min-h-[40px] w-full rounded-xl border border-[#E7E7F2] px-3 text-sm" />
            </label>
            <label className="block">
              <span className="text-xs font-semibold">URL Slug</span>
              <input value={slug} onChange={(e) => setSlug(e.target.value)} placeholder="salt-and-pepper" className="mt-1 min-h-[40px] w-full rounded-xl border border-[#E7E7F2] px-3 font-mono text-xs" />
            </label>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs font-semibold">Currency</span>
              <select value={currency} onChange={(e) => setCurrency(e.target.value)} className="mt-1 min-h-[40px] w-full rounded-xl border border-[#E7E7F2] bg-white px-3 text-sm">
                <option value="PKR">PKR</option>
                <option value="USD">USD</option>
                <option value="GBP">GBP</option>
              </select>
            </label>
            <label className="block">
              <span className="text-xs font-semibold">Subscription Plan</span>
              <select value={plan} onChange={(e) => setPlan(e.target.value as SubscriptionPlan)} className="mt-1 min-h-[40px] w-full rounded-xl border border-[#E7E7F2] bg-white px-3 text-sm">
                <option value="starter">Starter</option>
                <option value="growth">Growth</option>
                <option value="enterprise">Enterprise</option>
              </select>
            </label>
          </div>
          <label className="block">
            <span className="text-xs font-semibold">Phone</span>
            <input value={phone} onChange={(e) => setPhone(e.target.value)} className="mt-1 min-h-[40px] w-full rounded-xl border border-[#E7E7F2] px-3 text-sm" />
          </label>
          <label className="block">
            <span className="text-xs font-semibold">Address</span>
            <input value={address} onChange={(e) => setAddress(e.target.value)} className="mt-1 min-h-[40px] w-full rounded-xl border border-[#E7E7F2] px-3 text-sm" />
          </label>
          <button type="submit" disabled={busy} className="min-h-[44px] w-full rounded-2xl bg-[#6E64E6] text-sm font-bold text-white">
            {busy ? 'Creating Tenant...' : 'Create Restaurant'}
          </button>
        </form>
      </Modal>
    </div>
  );
};
