import React, { useEffect, useState } from 'react';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { MessageCircle } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { db } from '../../lib/firebase';
import { syncPublicMenu } from '../../lib/restaurantService';

export const SettingsView: React.FC = () => {
  const { activeRestaurant, refreshRestaurants, language, setLanguage, toast } = useApp();

  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [currency, setCurrency] = useState('PKR');
  const [taxRate, setTaxRate] = useState(16);
  const [operatingHours, setOperatingHours] = useState('');
  const [onlineOrdering, setOnlineOrdering] = useState(true);
  const [reservationsEnabled, setReservationsEnabled] = useState(true);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!activeRestaurant) return;
    setName(activeRestaurant.name);
    setAddress(activeRestaurant.address || '');
    setPhone(activeRestaurant.phone || '');
    setCurrency(activeRestaurant.currency);
    setTaxRate(activeRestaurant.taxRate ?? 0);
    setOperatingHours(activeRestaurant.operatingHours || '');
    setOnlineOrdering(activeRestaurant.onlineOrderingEnabled ?? true);
    setReservationsEnabled(activeRestaurant.reservationsEnabled ?? true);
  }, [activeRestaurant]);

  if (!activeRestaurant) return null;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await updateDoc(doc(db, 'restaurants', activeRestaurant.id), {
        name: name.trim(),
        address: address.trim(),
        phone: phone.trim(),
        currency: currency.trim().toUpperCase(),
        taxRate: Math.max(0, Math.min(50, Number(taxRate))),
        operatingHours: operatingHours.trim(),
        onlineOrderingEnabled: onlineOrdering,
        reservationsEnabled,
        updatedAt: serverTimestamp(),
      });
      await syncPublicMenu(activeRestaurant.id);
      await refreshRestaurants();
      toast('Restaurant settings saved & QR menu synced.', 'success');
    } catch {
      toast('Could not save settings.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="font-display text-2xl font-extrabold tracking-tight text-[#1A1A2E]">
          Restaurant Settings
        </h1>
        <p className="text-xs text-[#5D6078]">
          Configure branding, tax rate, operating hours, ordering channels, and language
        </p>
      </div>

      <form onSubmit={save} className="rounded-3xl border border-[#E7E7F2] bg-white p-6 space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="text-xs font-semibold">Restaurant Name</span>
            <input required value={name} onChange={(e) => setName(e.target.value)} className="mt-1 min-h-[42px] w-full rounded-xl border border-[#E7E7F2] px-3 text-sm" />
          </label>
          <label className="block">
            <span className="text-xs font-semibold">Phone (WhatsApp)</span>
            <input value={phone} onChange={(e) => setPhone(e.target.value)} className="mt-1 min-h-[42px] w-full rounded-xl border border-[#E7E7F2] px-3 text-sm" />
          </label>
        </div>

        <label className="block">
          <span className="text-xs font-semibold">Address</span>
          <input value={address} onChange={(e) => setAddress(e.target.value)} className="mt-1 min-h-[42px] w-full rounded-xl border border-[#E7E7F2] px-3 text-sm" />
        </label>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <label className="block">
            <span className="text-xs font-semibold">Currency</span>
            <select value={currency} onChange={(e) => setCurrency(e.target.value)} className="mt-1 min-h-[42px] w-full rounded-xl border border-[#E7E7F2] bg-white px-3 text-sm">
              <option value="PKR">PKR (Rs)</option>
              <option value="USD">USD ($)</option>
              <option value="GBP">GBP (£)</option>
              <option value="AED">AED</option>
            </select>
          </label>
          <label className="block">
            <span className="text-xs font-semibold">Tax Rate (%)</span>
            <input type="number" min={0} max={50} value={taxRate} onChange={(e) => setTaxRate(Number(e.target.value))} className="mt-1 min-h-[42px] w-full rounded-xl border border-[#E7E7F2] px-3 font-mono text-sm" />
          </label>
          <label className="block">
            <span className="text-xs font-semibold">Display Language</span>
            <select value={language} onChange={(e) => setLanguage(e.target.value as 'en' | 'ur')} className="mt-1 min-h-[42px] w-full rounded-xl border border-[#E7E7F2] bg-white px-3 text-sm">
              <option value="en">English</option>
              <option value="ur">English + اردو (Urdu)</option>
            </select>
          </label>
        </div>

        <label className="block">
          <span className="text-xs font-semibold">Operating Hours</span>
          <input value={operatingHours} onChange={(e) => setOperatingHours(e.target.value)} className="mt-1 min-h-[42px] w-full rounded-xl border border-[#E7E7F2] px-3 text-sm" />
        </label>

        <div className="flex flex-wrap gap-6 pt-2">
          <label className="flex items-center gap-2 text-xs font-semibold">
            <input type="checkbox" checked={onlineOrdering} onChange={(e) => setOnlineOrdering(e.target.checked)} />
            Enable QR &amp; Online Ordering
          </label>
          <label className="flex items-center gap-2 text-xs font-semibold">
            <input type="checkbox" checked={reservationsEnabled} onChange={(e) => setReservationsEnabled(e.target.checked)} />
            Enable Table Reservations
          </label>
        </div>

        <button type="submit" disabled={busy} className="min-h-[46px] rounded-2xl bg-[#6E64E6] px-6 text-sm font-bold text-white hover:bg-[#5A50D4]">
          {busy ? 'Saving...' : 'Save Settings'}
        </button>
      </form>

      <div className="rounded-3xl bg-[#E9F7EC] p-5 flex items-start gap-3">
        <MessageCircle className="h-5 w-5 text-[#1F7A3E] shrink-0 mt-0.5" />
        <div className="text-xs text-[#1B4332] leading-relaxed">
          <p className="font-bold">WhatsApp Integration Status</p>
          <p className="mt-1">
            Click-to-chat WhatsApp order summaries and guest outreach links are live across POS, Orders, Customers, and the Public QR Menu. Automated server-side WhatsApp messages require connecting an official WhatsApp Business Cloud API token in a future server deployment.
          </p>
        </div>
      </div>
    </div>
  );
};
