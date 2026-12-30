import React, { useState } from 'react';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import {
  Bike,
  Check,
  Copy,
  Link2,
  Mail,
  Plus,
  RefreshCw,
  Shield,
  Trash2,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { buildStaffInviteUrl, getAppBaseUrl } from '../../lib/appUrl';
import { db } from '../../lib/firebase';
import {
  createStaffInvitation,
  deleteSubdoc,
  resendStaffInvitation,
  revokeStaffInvitation,
} from '../../lib/restaurantService';
import { formatShortDate, getRoleLabel } from '../../lib/utils';
import {
  ALL_PERMISSION_OPTIONS,
  DEFAULT_ROLE_PERMISSIONS,
  type InvitableRole,
  type RestaurantMember,
  type StaffInvitation,
} from '../../types/restaurant';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { Modal } from '../ui/Modal';

function formatInviteCreatedAt(value: unknown): string {
  if (!value) return '—';
  if (typeof value === 'string') return formatShortDate(value);
  if (typeof value === 'object' && value !== null && 'toDate' in value && typeof (value as { toDate?: unknown }).toDate === 'function') {
    return formatShortDate((value as { toDate: () => Date }).toDate().toISOString());
  }
  return '—';
}

export const StaffView: React.FC = () => {
  const { activeRestaurant, members, invitations, auditLogs, firebaseUser, profile, toast } = useApp();
  const [tab, setTab] = useState<'members' | 'invitations'>('members');
  const [inviteFilter, setInviteFilter] = useState<'all' | 'pending' | 'accepted' | 'expired' | 'revoked'>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [role, setRole] = useState<InvitableRole>('cashier');
  const [permissions, setPermissions] = useState<string[]>(DEFAULT_ROLE_PERMISSIONS.cashier);
  const [phone, setPhone] = useState('');
  const [vehicleType, setVehicleType] = useState('');
  const [vehicleRegNo, setVehicleRegNo] = useState('');
  const [deliveryZones, setDeliveryZones] = useState('');
  const [createdLink, setCreatedLink] = useState<string | null>(null);
  const [createdCopied, setCreatedCopied] = useState(false);
  const [copiedToken, setCopiedToken] = useState<string | null>(null);
  const [removeTarget, setRemoveTarget] = useState<RestaurantMember | null>(null);
  const [busy, setBusy] = useState(false);

  const officialDomain = getAppBaseUrl();

  const handleRoleChange = (nextRole: InvitableRole) => {
    setRole(nextRole);
    setPermissions(DEFAULT_ROLE_PERMISSIONS[nextRole] || []);
  };

  const togglePerm = (key: string) => {
    setPermissions((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const createInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRestaurant || !firebaseUser || !email.trim() || !displayName.trim()) return;
    setBusy(true);
    try {
      const inv = await createStaffInvitation({
        restaurantId: activeRestaurant.id,
        restaurantName: activeRestaurant.name,
        invitedEmail: email.trim().toLowerCase(),
        displayName: displayName.trim(),
        role,
        permissions,
        phone: phone.trim() || undefined,
        vehicleType: role === 'delivery' ? vehicleType.trim() || undefined : undefined,
        vehicleRegNo: role === 'delivery' ? vehicleRegNo.trim() || undefined : undefined,
        deliveryZones: role === 'delivery' ? deliveryZones.trim() || undefined : undefined,
        invitedByUid: firebaseUser.uid,
        invitedByName: profile?.displayName || firebaseUser.displayName || 'Manager',
        expiresInDays: 7,
      });
      const url = buildStaffInviteUrl(inv.token);
      setCreatedLink(url);
      setCreatedCopied(false);
      setEmail('');
      setDisplayName('');
      setPhone('');
      setVehicleType('');
      setVehicleRegNo('');
      setDeliveryZones('');
      setTab('invitations');
      toast('Secure invite link created using your official domain!', 'success');
    } catch (err) {
      console.error(err);
      toast('Could not create staff invitation.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const copyLink = async (token: string) => {
    const url = buildStaffInviteUrl(token);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedToken(token);
      toast(`Invitation link copied (${officialDomain.replace(/^https?:\/\//, '')}).`, 'success');
      setTimeout(() => setCopiedToken(null), 2200);
    } catch {
      toast('Could not copy link in this browser.', 'error');
    }
  };

  const handleResend = async (inv: StaffInvitation) => {
    if (!activeRestaurant || !firebaseUser) return;
    try {
      await resendStaffInvitation(
        inv.token,
        activeRestaurant.id,
        firebaseUser.uid,
        profile?.displayName || firebaseUser.displayName || 'Manager'
      );
      const url = buildStaffInviteUrl(inv.token);
      setCreatedLink(url);
      setCreatedCopied(false);
      setModalOpen(true);
      toast('Invitation renewed for 7 days. Copy the updated official link to share.', 'success');
    } catch {
      toast('Could not renew invitation.', 'error');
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

  const isExpired = (inv: StaffInvitation) => {
    const ms = inv.expiresAtMs ?? new Date(inv.expiresAt).getTime();
    return inv.status === 'pending' && ms < Date.now();
  };

  const getEffectiveStatus = (inv: StaffInvitation): 'pending' | 'accepted' | 'expired' | 'revoked' =>
    isExpired(inv) ? 'expired' : inv.status;

  const sortedInvites = [...invitations].sort((a, b) =>
    (b.expiresAt || '').localeCompare(a.expiresAt || '')
  );

  const counts = {
    all: sortedInvites.length,
    pending: sortedInvites.filter((i) => getEffectiveStatus(i) === 'pending').length,
    accepted: sortedInvites.filter((i) => getEffectiveStatus(i) === 'accepted').length,
    expired: sortedInvites.filter((i) => getEffectiveStatus(i) === 'expired').length,
    revoked: sortedInvites.filter((i) => getEffectiveStatus(i) === 'revoked').length,
  };
  const pendingCount = counts.pending;
  const filteredInvites =
    inviteFilter === 'all'
      ? sortedInvites
      : sortedInvites.filter((i) => getEffectiveStatus(i) === inviteFilter);

  return (
    <div className="space-y-6 animate-page-in">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-[#1A1A2E]">
            Staff, Roles &amp; Invitations
          </h1>
          <p className="text-xs text-[#5D6078]">
            Cryptographic single-use invite links bound to exact email, role &amp; restaurant — enforced in Firestore rules
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setCreatedLink(null);
            setModalOpen(true);
          }}
          className="btn-press inline-flex min-h-[42px] items-center justify-center gap-2 rounded-2xl bg-[#6E64E6] px-5 text-xs font-bold text-white hover:bg-[#5A50D4]"
        >
          <Plus className="h-4 w-4" />
          Invite Staff by Email
        </button>
      </div>

      {/* Honest Email Delivery Notice */}
      <div className="flex items-start gap-3 rounded-2xl border border-[#DCD8FC] bg-[#F5F4FC] px-4 py-3 text-xs text-[#4E46C6]">
        <Mail className="mt-0.5 h-4 w-4 shrink-0" />
        <p className="leading-relaxed">
          <span className="font-bold">Secure Invite Link Flow:</span> Automated outbound email sending requires connecting an SMTP/email backend (e.g., Resend/SendGrid via Cloud Functions). Share the generated one-time link directly with your staff member — it can only be accepted by the exact invited email address and expires in 7 days.
        </p>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-[#EFEFF7] pb-2">
        <button
          type="button"
          onClick={() => setTab('members')}
          className={`rounded-xl px-4 py-2 text-xs font-bold transition-colors ${
            tab === 'members'
              ? 'bg-[#EAE7FD] text-[#4E46C6]'
              : 'text-[#5D6078] hover:bg-white'
          }`}
        >
          Active Team ({members.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('invitations')}
          className={`rounded-xl px-4 py-2 text-xs font-bold transition-colors ${
            tab === 'invitations'
              ? 'bg-[#EAE7FD] text-[#4E46C6]'
              : 'text-[#5D6078] hover:bg-white'
          }`}
        >
          Invitations ({pendingCount} pending)
        </button>
      </div>

      {tab === 'members' ? (
        <div className="overflow-hidden rounded-3xl border border-[#E7E7F2] bg-white">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F6F6FB] text-xs font-semibold text-[#5D6078]">
                <tr>
                  <th className="px-6 py-3">Name</th>
                  <th className="px-4 py-3">Contact</th>
                  <th className="px-4 py-3">Role &amp; Details</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-6 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFEFF7]">
                {members.map((m) => (
                  <tr key={m.uid}>
                    <td className="px-6 py-3.5">
                      <p className="font-semibold text-[#1A1A2E]">{m.displayName}</p>
                      {m.permissions && m.permissions.length > 0 && (
                        <p className="text-[10px] text-[#5D6078]">{m.permissions.length} permissions</p>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-[#5D6078]">
                      <p>{m.email}</p>
                      {m.phone && <p className="font-mono text-[11px]">{m.phone}</p>}
                    </td>
                    <td className="px-4 py-3.5 text-xs">
                      <span className="inline-flex items-center gap-1 font-semibold text-[#6E64E6]">
                        {m.role === 'delivery' ? <Bike className="h-3.5 w-3.5" /> : <Shield className="h-3.5 w-3.5" />}
                        {getRoleLabel(m.role)}
                      </span>
                      {m.role === 'delivery' && (m.vehicleType || m.deliveryZones) && (
                        <p className="mt-0.5 text-[11px] text-[#5D6078]">
                          {[m.vehicleType, m.vehicleRegNo, m.deliveryZones].filter(Boolean).join(' · ')}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-xs font-semibold capitalize">
                      <span
                        className={`rounded-md px-2 py-0.5 ${
                          m.status === 'active'
                            ? 'bg-[#E9F7EC] text-[#1F7A3E]'
                            : 'bg-[#FDECEC] text-[#B42318]'
                        }`}
                      >
                        {m.status}
                      </span>
                    </td>
                    <td className="px-6 py-3.5 text-right whitespace-nowrap">
                      {m.role !== 'owner' && (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => toggleStatus(m.uid, m.status)}
                            className="rounded-xl border border-[#E7E7F2] px-3 py-1.5 text-xs font-semibold hover:bg-[#F6F6FB]"
                          >
                            {m.status === 'active' ? 'Deactivate' : 'Activate'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setRemoveTarget(m)}
                            aria-label="Remove staff member"
                            className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#FDECEC] text-[#B42318] hover:bg-[#F8D6D6]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {/* Status filter pills & official domain indicator */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {(['all', 'pending', 'accepted', 'expired', 'revoked'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setInviteFilter(st)}
                  className={`rounded-full px-3 py-1.5 text-[11px] font-bold capitalize transition-colors ${
                    inviteFilter === st
                      ? 'bg-[#7E75E6] text-white'
                      : 'bg-white border border-[#E7E7F2] text-[#5D6078] hover:bg-[#F6F6FB]'
                  }`}
                >
                  {st} ({counts[st]})
                </button>
              ))}
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#ECF8EC] px-3 py-1 text-[11px] font-semibold text-[#1F7A3E]">
              <Link2 className="h-3.5 w-3.5" />
              {officialDomain.replace(/^https?:\/\//, '')}/invite/...
            </span>
          </div>

          <div className="overflow-hidden rounded-3xl border border-[#E7E7F2] bg-white">
            {filteredInvites.length === 0 ? (
              <div className="p-10 text-center text-xs text-[#5D6078]">
                {sortedInvites.length === 0
                  ? 'No invitations sent yet. Click "Invite Staff by Email" to generate a secure invite link.'
                  : `No ${inviteFilter} invitations found.`}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-[#F6F6FB] text-xs font-semibold text-[#5D6078]">
                    <tr>
                      <th className="px-6 py-3">Invitee</th>
                      <th className="px-4 py-3">Role</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Invited</th>
                      <th className="px-4 py-3">Expires</th>
                      <th className="px-6 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFEFF7]">
                    {filteredInvites.map((inv) => {
                      const effStatus = getEffectiveStatus(inv);
                      return (
                        <tr key={inv.token}>
                          <td className="px-6 py-3.5">
                            <p className="font-semibold text-[#1A1A2E]">{inv.displayName}</p>
                            <p className="font-mono text-xs text-[#5D6078]">{inv.invitedEmail}</p>
                          </td>
                          <td className="px-4 py-3.5 text-xs font-semibold text-[#6E64E6]">
                            {getRoleLabel(inv.role)}
                          </td>
                          <td className="px-4 py-3.5 text-xs font-bold capitalize">
                            <span
                              className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] ${
                                effStatus === 'accepted'
                                  ? 'bg-[#E9F7EC] text-[#1F7A3E]'
                                  : effStatus === 'pending'
                                  ? 'bg-[#FEF7E0] text-[#9C6500]'
                                  : effStatus === 'expired'
                                  ? 'bg-[#FEF0E3] text-[#B45309]'
                                  : 'bg-[#FDECEC] text-[#B42318]'
                              }`}
                            >
                              {effStatus}
                            </span>
                          </td>
                          <td className="px-4 py-3.5 font-mono text-xs text-[#5D6078] whitespace-nowrap">
                            {formatInviteCreatedAt(inv.createdAt)}
                          </td>
                          <td className="px-4 py-3.5 font-mono text-xs text-[#5D6078] whitespace-nowrap">
                            {formatShortDate(inv.expiresAt)}
                          </td>
                          <td className="px-6 py-3.5 text-right whitespace-nowrap">
                            {inv.status !== 'accepted' && activeRestaurant && firebaseUser && (
                              <div className="inline-flex items-center gap-1.5">
                                {effStatus === 'pending' && (
                                  <button
                                    type="button"
                                    onClick={() => copyLink(inv.token)}
                                    className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-bold transition-colors ${
                                      copiedToken === inv.token
                                        ? 'bg-[#E9F7EC] text-[#1F7A3E]'
                                        : 'bg-[#EAE7FD] text-[#4E46C6] hover:bg-[#DCD8FC]'
                                    }`}
                                  >
                                    {copiedToken === inv.token ? (
                                      <>
                                        <Check className="h-3 w-3" /> Copied!
                                      </>
                                    ) : (
                                      <>
                                        <Copy className="h-3 w-3" /> Copy Link
                                      </>
                                    )}
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleResend(inv)}
                                  title="Resend & renew link (+7 days)"
                                  className="inline-flex items-center gap-1 rounded-xl border border-[#E7E7F2] px-2.5 py-1.5 text-[11px] font-semibold hover:bg-[#F6F6FB]"
                                >
                                  <RefreshCw className="h-3 w-3" />
                                  Resend
                                </button>
                                {effStatus === 'pending' && (
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      await revokeStaffInvitation(
                                        inv.token,
                                        activeRestaurant.id,
                                        firebaseUser.uid,
                                        profile?.displayName || firebaseUser.displayName || 'Manager'
                                      );
                                      toast('Invitation revoked.', 'info');
                                    }}
                                    title="Revoke invite"
                                    className="inline-flex items-center gap-1 rounded-xl bg-[#FDECEC] px-2.5 py-1.5 text-[11px] font-bold text-[#B42318] hover:bg-[#F8D6D6]"
                                  >
                                    <XCircle className="h-3 w-3" />
                                    Revoke
                                  </button>
                                )}
                              </div>
                            )}
                            {inv.status === 'accepted' && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1F7A3E]">
                                <UserCheck className="h-3.5 w-3.5" /> Joined
                                {inv.acceptedAt ? ` ${formatShortDate(inv.acceptedAt)}` : ''}
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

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

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={createdLink ? 'Invitation Link Ready' : 'Invite Staff Member'}
        subtitle={
          createdLink
            ? `Uses official domain: ${officialDomain.replace(/^https?:\/\//, '')}`
            : 'Creates a single-use cryptographic link tied to the exact email & role'
        }
        maxWidthClass="max-w-lg"
      >
        {createdLink ? (
          <div className="space-y-4">
            <div className="rounded-2xl bg-[#E9F7EC] p-4 text-xs text-[#1B4332] space-y-2">
              <p className="flex items-center gap-1.5 font-bold text-[#1F7A3E]">
                <Link2 className="h-4 w-4" /> Official Invite Link Ready
              </p>
              <p>
                Share this link with the invited team member. It opens directly on{' '}
                <strong className="font-mono">{officialDomain.replace(/^https?:\/\//, '')}</strong>, where they can sign in or create an account with their invited email and explicitly accept to join{' '}
                <span className="font-bold">{activeRestaurant?.name}</span>.
              </p>
              <div className="break-all rounded-xl border border-[#B0E69E] bg-white p-2.5 font-mono text-[11px] select-all">
                {createdLink}
              </div>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(createdLink);
                    setCreatedCopied(true);
                    toast('Official invitation link copied!', 'success');
                    setTimeout(() => setCreatedCopied(false), 2500);
                  } catch {
                    toast('Select and copy the link manually.', 'info');
                  }
                }}
                className={`btn-press inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-2xl text-xs font-bold text-white transition-colors ${
                  createdCopied ? 'bg-[#1F7A3E]' : 'bg-[#6E64E6] hover:bg-[#5A50D4]'
                }`}
              >
                {createdCopied ? (
                  <>
                    <Check className="h-4 w-4" /> Link Copied!
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" /> Copy Invite Link
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="min-h-[44px] rounded-2xl border border-[#E7E7F2] px-4 text-xs font-bold text-[#5D6078]"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={createInvite} className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="text-xs font-semibold">Full Name *</span>
                <input required value={displayName} onChange={(e) => setDisplayName(e.target.value)} className="mt-1 min-h-[40px] w-full rounded-xl border border-[#E7E7F2] px-3 text-sm" />
              </label>
              <label className="block">
                <span className="text-xs font-semibold">Phone (optional)</span>
                <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="03xx-xxxxxxx" className="mt-1 min-h-[40px] w-full rounded-xl border border-[#E7E7F2] px-3 text-sm" />
              </label>
            </div>

            <label className="block">
              <span className="text-xs font-semibold">Staff Email Address *</span>
              <input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="staff@example.com" className="mt-1 min-h-[40px] w-full rounded-xl border border-[#E7E7F2] px-3 text-sm" />
            </label>

            <label className="block">
              <span className="text-xs font-semibold">Assigned Role</span>
              <select value={role} onChange={(e) => handleRoleChange(e.target.value as InvitableRole)} className="mt-1 min-h-[40px] w-full rounded-xl border border-[#E7E7F2] bg-white px-3 text-sm">
                <option value="manager">Restaurant Manager</option>
                <option value="cashier">Cashier</option>
                <option value="kitchen">Kitchen Staff</option>
                <option value="waiter">Waiter / Server</option>
                <option value="inventory_manager">Inventory Manager</option>
                <option value="delivery">Delivery Rider</option>
              </select>
            </label>

            {role === 'delivery' && (
              <div className="rounded-2xl border border-[#DCD8FC] bg-[#F5F4FC] p-3.5 space-y-2.5">
                <p className="flex items-center gap-1.5 text-xs font-bold text-[#4E46C6]">
                  <Bike className="h-3.5 w-3.5" /> Rider Profile Details
                </p>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <input value={vehicleType} onChange={(e) => setVehicleType(e.target.value)} placeholder="Vehicle (e.g. Honda 125 Bike)" className="min-h-[38px] rounded-xl border border-[#E7E7F2] bg-white px-3 text-xs" />
                  <input value={vehicleRegNo} onChange={(e) => setVehicleRegNo(e.target.value)} placeholder="Plate # (optional)" className="min-h-[38px] rounded-xl border border-[#E7E7F2] bg-white px-3 text-xs" />
                </div>
                <input value={deliveryZones} onChange={(e) => setDeliveryZones(e.target.value)} placeholder="Assigned areas / zones (e.g. Gulberg, Model Town)" className="min-h-[38px] w-full rounded-xl border border-[#E7E7F2] bg-white px-3 text-xs" />
              </div>
            )}

            <div className="rounded-2xl bg-[#F6F6FB] p-3.5 space-y-2">
              <p className="text-xs font-bold text-[#1A1A2E]">Role Permissions</p>
              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                {ALL_PERMISSION_OPTIONS.map((perm) => (
                  <label key={perm.key} className="flex items-center gap-2 text-[11px] text-[#3F435E] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={permissions.includes(perm.key)}
                      onChange={() => togglePerm(perm.key)}
                    />
                    {perm.label}
                  </label>
                ))}
              </div>
            </div>

            <button type="submit" disabled={busy} className="btn-press min-h-[44px] w-full rounded-2xl bg-[#6E64E6] text-sm font-bold text-white disabled:opacity-60">
              {busy ? 'Generating Secure Invite...' : 'Create Secure Invite Link'}
            </button>
          </form>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(removeTarget)}
        onClose={() => setRemoveTarget(null)}
        onConfirm={async () => {
          if (!activeRestaurant || !removeTarget) return;
          const t = removeTarget;
          setRemoveTarget(null);
          await deleteSubdoc(activeRestaurant.id, 'members', t.uid);
          toast(`${t.displayName} removed from team.`, 'info');
        }}
        title={`Remove ${removeTarget?.displayName || ''}?`}
        description="This immediately revokes their access to this restaurant's dashboard and orders."
        confirmLabel="Remove Access"
        tone="danger"
      />
    </div>
  );
};
