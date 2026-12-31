import React, { useState } from 'react';
import { doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { QRCodeSVG } from 'qrcode.react';
import { Copy, ExternalLink, Loader2, Pause, Play, Plus, RefreshCw } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { buildPublicMenuUrl } from '../../lib/appUrl';
import { db } from '../../lib/firebase';
import { syncPublicMenu } from '../../lib/restaurantService';
import { makeId } from '../../lib/utils';
import { Modal } from '../ui/Modal';

interface QrManagerViewProps {
  onOpenPublicMenu: (slug: string, tableSlug?: string) => void;
}

export const QrManagerView: React.FC<QrManagerViewProps> = ({ onOpenPublicMenu }) => {
  const { activeRestaurant, activeRole, tables, refreshRestaurants, toast } = useApp();
  const [tableModal, setTableModal] = useState(false);
  const [code, setCode] = useState('');
  const [label, setLabel] = useState('');
  const [capacity, setCapacity] = useState(4);
  const [zone, setZone] = useState('Main Hall');
  const [syncing, setSyncing] = useState(false);
  const [togglingOrdering, setTogglingOrdering] = useState(false);

  if (!activeRestaurant) return null;

  const isOrderingRunning = activeRestaurant.onlineOrderingEnabled !== false;
  const canToggleOrdering = activeRole === 'owner' || activeRole === 'super_admin';
  const menuUrl = (tSlug?: string) => buildPublicMenuUrl(activeRestaurant.slug, tSlug);

  const toggleOnlineOrdering = async () => {
    if (!canToggleOrdering) {
      toast('Only the restaurant owner can pause or resume online orders.', 'error');
      return;
    }
    if (togglingOrdering) return;
    const next = !isOrderingRunning;
    setTogglingOrdering(true);
    try {
      await updateDoc(doc(db, 'restaurants', activeRestaurant.id), {
        onlineOrderingEnabled: next,
        updatedAt: serverTimestamp(),
      });
      await syncPublicMenu(activeRestaurant.id);
      await refreshRestaurants();
      toast(
        next ? 'Online orders are now running.' : 'Online orders are now paused.',
        'success'
      );
    } catch (err) {
      console.error('Toggle online ordering failed:', err);
      toast('Could not update online ordering status. Please check your permissions and try again.', 'error');
    } finally {
      setTogglingOrdering(false);
    }
  };

  const addTable = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim() || !label.trim()) return;
    const id = makeId('tbl');
    const qrSlug = code.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-');
    try {
      await setDoc(doc(db, 'restaurants', activeRestaurant.id, 'tables', id), {
        id,
        restaurantId: activeRestaurant.id,
        code: code.trim().toUpperCase(),
        label: label.trim(),
        capacity: Number(capacity) || 4,
        zone: zone.trim(),
        status: 'available',
        qrSlug,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await syncPublicMenu(activeRestaurant.id);
      setTableModal(false);
      setCode('');
      setLabel('');
      toast('Table added and QR generated.', 'success');
    } catch {
      toast('Could not add table.', 'error');
    }
  };

  const manualSync = async () => {
    setSyncing(true);
    try {
      await syncPublicMenu(activeRestaurant.id);
      toast('Public QR menu synced successfully.', 'success');
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-[#1A1A2E]">
            Digital Menu &amp; Table QR Codes
          </h1>
          <p className="text-xs text-[#5D6078]">
            Scan any table QR to identify the table automatically and send orders live to the Kitchen Display
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={manualSync}
            disabled={syncing}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-2xl border border-[#E7E7F2] bg-white px-4 text-xs font-semibold text-[#1A1A2E] hover:bg-[#EAE7FD]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
            Sync Menu
          </button>
          <button
            type="button"
            onClick={() => onOpenPublicMenu(activeRestaurant.slug)}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-2xl bg-[#6E64E6] px-4 text-xs font-bold text-white hover:bg-[#5A50D4]"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Preview Customer Menu
          </button>
        </div>
      </div>

      {/* Online ordering control bar */}
      <div className="flex flex-col gap-4 rounded-3xl bg-[#EAE7FD] p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="font-display text-base font-bold text-[#1A1A2E]">
            Public Menu URL: <span className="font-mono text-sm text-[#4E46C6]">/menu/{activeRestaurant.slug}</span>
          </p>
          <p className="mt-0.5 text-xs text-[#5D6078]">
            {isOrderingRunning
              ? 'Online orders are currently running — customers can place orders from your menu.'
              : 'Online orders are currently paused — customers cannot place new orders.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => {
              navigator.clipboard?.writeText(menuUrl());
              toast('Public menu link copied.', 'success');
            }}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-2xl bg-white px-4 text-xs font-semibold text-[#1A1A2E]"
          >
            <Copy className="h-3.5 w-3.5" />
            Copy Link
          </button>
          <button
            type="button"
            onClick={toggleOnlineOrdering}
            disabled={togglingOrdering || !canToggleOrdering}
            title={
              !canToggleOrdering
                ? 'Only the restaurant owner can change online ordering status'
                : isOrderingRunning
                ? 'Online orders are running — click to pause'
                : 'Online orders are paused — click to start running'
            }
            aria-label={isOrderingRunning ? 'Online orders running. Click to pause.' : 'Online orders paused. Click to resume.'}
            className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-2xl px-4 text-xs font-bold text-white transition-colors disabled:opacity-60 ${
              isOrderingRunning
                ? 'bg-[#1F7A3E] hover:bg-[#166534]'
                : 'bg-[#B42318] hover:bg-[#912018]'
            }`}
          >
            {togglingOrdering ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : isOrderingRunning ? (
              <Play className="h-3.5 w-3.5" />
            ) : (
              <Pause className="h-3.5 w-3.5" />
            )}
            <span>
              {togglingOrdering
                ? 'Updating...'
                : isOrderingRunning
                ? 'Orders Running'
                : 'Orders Paused'}
            </span>
          </button>
        </div>
      </div>

      {/* Table QR Grid */}
      <div className="flex items-center justify-between">
        <h2 className="font-display text-lg font-bold text-[#1A1A2E]">Table-Specific QR Codes</h2>
        <button
          type="button"
          onClick={() => setTableModal(true)}
          className="inline-flex items-center gap-1.5 rounded-2xl border border-[#E7E7F2] bg-white px-4 py-2 text-xs font-semibold text-[#1A1A2E] hover:bg-[#EAE7FD]"
        >
          <Plus className="h-3.5 w-3.5" />
          Add Table
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {tables.map((t) => (
          <div key={t.id} className="flex flex-col items-center rounded-3xl border border-[#E7E7F2] bg-white p-6 text-center">
            <div className="rounded-2xl bg-[#F6F6FB] p-4">
              <QRCodeSVG value={menuUrl(t.qrSlug)} size={136} fgColor="#1A1A2E" bgColor="#F6F6FB" />
            </div>
            <p className="mt-4 font-display text-base font-extrabold text-[#1A1A2E]">
              {t.code} — {t.label}
            </p>
            <p className="text-xs text-[#5D6078]">
              {t.zone || 'Dining'} · {t.capacity} seats · Auto-tags order
            </p>
            <button
              type="button"
              onClick={() => onOpenPublicMenu(activeRestaurant.slug, t.qrSlug)}
              className="mt-4 inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#EAE7FD] px-4 text-xs font-bold text-[#4E46C6] hover:bg-[#DCD9FB]"
            >
              Simulate Scan
              <ExternalLink className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>

      <Modal open={tableModal} onClose={() => setTableModal(false)} title="Add Dining Table">
        <form onSubmit={addTable} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs font-semibold">Table Code *</span>
              <input
                type="text"
                required
                placeholder="T-07"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                className="mt-1 min-h-[40px] w-full rounded-xl border border-[#E7E7F2] px-3 text-sm"
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold">Seats *</span>
              <input
                type="number"
                min={1}
                max={30}
                value={capacity}
                onChange={(e) => setCapacity(Number(e.target.value))}
                className="mt-1 min-h-[40px] w-full rounded-xl border border-[#E7E7F2] px-3 font-mono text-sm"
              />
            </label>
          </div>
          <label className="block">
            <span className="text-xs font-semibold">Table Label *</span>
            <input
              type="text"
              required
              placeholder="Garden Olive Corner"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              className="mt-1 min-h-[40px] w-full rounded-xl border border-[#E7E7F2] px-3 text-sm"
            />
          </label>
          <label className="block">
            <span className="text-xs font-semibold">Zone</span>
            <input
              type="text"
              value={zone}
              onChange={(e) => setZone(e.target.value)}
              className="mt-1 min-h-[40px] w-full rounded-xl border border-[#E7E7F2] px-3 text-sm"
            />
          </label>
          <button type="submit" className="min-h-[44px] w-full rounded-2xl bg-[#6E64E6] text-sm font-bold text-white">
            Create Table &amp; QR
          </button>
        </form>
      </Modal>
    </div>
  );
};
