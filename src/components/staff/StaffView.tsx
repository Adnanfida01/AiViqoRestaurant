import React, { useState } from 'react';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { Plus, Shield } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { db } from '../../lib/firebase';
import { inviteRestaurantStaff } from '../../lib/restaurantService';
import { getRoleLabel } from '../../lib/utils';
import type { TenantRole } from '../../types/restaurant';
import { Modal } from '../ui/Modal';

export const StaffView: React.FC = () => {
  const { activeRestaurant, members, auditLogs, toast } = useApp();
  const [modalOpen, setModalOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [role, setRole] = useState<TenantRole>('cashier');
  const [busy, setBusy] = useState(false);

  const invite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRestaurant || !email.trim() || !displayName.trim()) return;
    setBusy(true);
    try {
      await inviteRestaurantStaff({ restaurantId: activeRestaurant.id, email, displayName, role });
      setModalOpen(false);
      setEmail('');
      setDisplayName('');
      toast('Staff member added to restaurant access list.', 'success');
    } catch {
      toast('Could not add staff member.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const toggleStatus = async (uid: string, current: 'active' | 'inactive') => {
    if (!activeRestaurant) return;
    try {
      await updateDoc(doc(db, 'restaurants', activeRestaurant.id, 'members', uid), {
        status: current === 'active' ? 'inactive' : 'active',
        updatedAt: serverTimestamp(),
      });
      toast('Account status updated.', 'success');
    } catch {
      toast('Could not update staff account.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-[#1A1A2E]">
            Staff &amp; Permissions
          </h1>
          <p className="text-xs text-[#5D6078]">
            Role-based access control enforced both in UI and Firestore security rules
          </p>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex min-h-[42px] items-center gap-2 rounded-2xl bg-[#6E64E6] px-5 text-xs font-bold text-white"
        >
          <Plus className="h-4 w-4" />
          Invite Staff
        </button>
      </div>

      <div className="overflow-hidden rounded-3xl border border-[#E7E7F2] bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#F6F6FB] text-xs font-semibold text-[#5D6078]">
              <tr>
                <th className="px-6 py-3">Name</th>
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-6 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFEFF7]">
              {members.map((m) => (
                <tr key={m.uid}>
                  <td className="px-6 py-3.5 font-semibold text-[#1A1A2E]">{m.displayName}</td>
                  <td className="px-4 py-3.5 text-xs text-[#5D6078]">{m.email}</td>
                  <td className="px-4 py-3.5 text-xs font-semibold text-[#6E64E6]">
                    <span className="inline-flex items-center gap-1">
                      <Shield className="h-3.5 w-3.5" />
                      {getRoleLabel(m.role)}
                    </span>
                  </td>
                  <td className="px-4 py-3.5 text-xs font-semibold capitalize">
                    <span className={m.status === 'active' ? 'text-[#1F7A3E]' : 'text-[#B42318]'}>
                      {m.status}
                    </span>
                  </td>
                  <td className="px-6 py-3.5 text-right">
                    {m.role !== 'owner' && (
                      <button
                        type="button"
                        onClick={() => toggleStatus(m.uid, m.status)}
                        className="rounded-xl border border-[#E7E7F2] px-3 py-1.5 text-xs font-semibold hover:bg-[#F6F6FB]"
                      >
                        {m.status === 'active' ? 'Deactivate' : 'Activate'}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <section className="overflow-hidden rounded-3xl border border-[#E7E7F2] bg-white">
        <div className="border-b border-[#EFEFF7] px-6 py-4">
          <h2 className="font-display text-base font-bold text-[#1A1A2E]">Recent Activity Log</h2>
        </div>
        <div className="divide-y divide-[#EFEFF7] max-h-72 overflow-y-auto">
          {auditLogs.map((log) => (
            <div key={log.id} className="px-6 py-3 text-xs flex items-center justify-between gap-4">
              <div>
                <span className="font-bold text-[#1A1A2E]">{log.actorName}</span>
                <span className="text-[#5D6078]"> · {log.summary}</span>
              </div>
              <span className="font-mono text-[11px] text-[#5D6078] shrink-0">{log.action}</span>
            </div>
          ))}
        </div>
      </section>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Add Staff Member">
        <form onSubmit={invite} className="space-y-4">
          <label className="block">
            <span className="text-xs font-semibold">Full Name *</span>
            <input required value={displayName} onChange={(e) => setDisplayName(e.target.value)} className="mt-1 min-h-[40px] w-full rounded-xl border border-[#E7E7F2] px-3 text-sm" />
          </label>
          <label className="block">
            <span className="text-xs font-semibold">Email *</span>
            <input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1 min-h-[40px] w-full rounded-xl border border-[#E7E7F2] px-3 text-sm" />
          </label>
          <label className="block">
            <span className="text-xs font-semibold">Role</span>
            <select value={role} onChange={(e) => setRole(e.target.value as TenantRole)} className="mt-1 min-h-[40px] w-full rounded-xl border border-[#E7E7F2] bg-white px-3 text-sm">
              <option value="manager">Restaurant Manager</option>
              <option value="cashier">Cashier</option>
              <option value="kitchen">Kitchen Staff</option>
            </select>
          </label>
          <button type="submit" disabled={busy} className="min-h-[44px] w-full rounded-2xl bg-[#6E64E6] text-sm font-bold text-white">
            {busy ? 'Adding...' : 'Add Staff Account'}
          </button>
        </form>
      </Modal>
    </div>
  );
};
