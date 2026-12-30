import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Bike,
  Calendar,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  Lock,
  LogOut,
  Mail,
  MailWarning,
  RefreshCw,
  ShieldCheck,
  Store,
  User,
  XCircle,
} from 'lucide-react';
import { mapAuthErrorMessage, useApp } from '../../context/AppContext';
import { PRODUCTION_APP_URL } from '../../lib/appUrl';
import { acceptStaffInvitation, getStaffInvitationByToken } from '../../lib/restaurantService';
import { formatShortDate, getRoleLabel } from '../../lib/utils';
import type { StaffInvitation } from '../../types/restaurant';

interface InviteAcceptancePageProps {
  token: string;
  onAccepted: (invite: StaffInvitation) => Promise<void> | void;
  onGoToApp: (restaurantId?: string, role?: string) => void;
  onExit: () => void;
}

type AuthTab = 'signin' | 'register';

export const InviteAcceptancePage: React.FC<InviteAcceptancePageProps> = ({
  token,
  onAccepted,
  onGoToApp,
  onExit,
}) => {
  const {
    firebaseUser,
    profile,
    signInEmail,
    registerEmail,
    signInGoogle,
    logout,
    resendVerificationEmail,
    toast,
  } = useApp();

  const [loading, setLoading] = useState(true);
  const [invite, setInvite] = useState<StaffInvitation | null>(null);
  const [authTab, setAuthTab] = useState<AuthTab>('register');
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [accepting, setAccepting] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [resendingVerify, setResendingVerify] = useState(false);
  const [checkingVerify, setCheckingVerify] = useState(false);

  const loadInvite = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await getStaffInvitationByToken(token);
      setInvite(data);
      if (data?.displayName) {
        setFullName((prev) => prev || data.displayName);
      }
    } catch {
      setInvite(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadInvite();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const expiryMs = invite ? invite.expiresAtMs ?? new Date(invite.expiresAt).getTime() : 0;
  const isExpired = Boolean(invite && invite.status === 'pending' && expiryMs < Date.now());
  const effectiveStatus: 'pending' | 'accepted' | 'expired' | 'revoked' | null = invite
    ? isExpired
      ? 'expired'
      : invite.status
    : null;

  const signedInEmail = firebaseUser?.email?.trim().toLowerCase() || '';
  const invitedEmail = invite?.invitedEmail?.trim().toLowerCase() || '';
  const emailMatches = Boolean(firebaseUser && invitedEmail && signedInEmail === invitedEmail);
  const isPasswordUser = Boolean(firebaseUser?.providerData.some((p) => p.providerId === 'password'));
  const needsEmailVerify = Boolean(firebaseUser && isPasswordUser && !firebaseUser.emailVerified);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!invite) return;
    setError('');
    setInfo('');

    if (!password || password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    if (authTab === 'register') {
      if (!fullName.trim()) {
        setError('Please enter your full name.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
    }

    setBusy(true);
    try {
      if (authTab === 'signin') {
        await signInEmail(invitedEmail, password);
        setInfo('Signed in! Review the invitation details below and click Accept Invitation to join.');
      } else {
        await registerEmail(fullName.trim(), invitedEmail, password);
        setInfo(
          'Account created! A verification email has been sent. You can verify now or click Accept Invitation to join the team.'
        );
      }
      setPassword('');
      setConfirmPassword('');
    } catch (err) {
      setError(mapAuthErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleAccept = async () => {
    if (!invite || !firebaseUser) return;
    setError('');
    setAccepting(true);
    try {
      const accepted = await acceptStaffInvitation({
        invite,
        userUid: firebaseUser.uid,
        userEmail: firebaseUser.email || '',
        userDisplayName:
          profile?.displayName || firebaseUser.displayName || fullName.trim() || invite.displayName,
      });
      setInvite(accepted);
      await onAccepted(accepted);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not accept invitation.';
      setError(msg);
      toast(msg, 'error');
      // Refresh live status in case invite was revoked/expired/used in another tab
      const latest = await getStaffInvitationByToken(token);
      if (latest) setInvite(latest);
    } finally {
      setAccepting(false);
    }
  };

  const handleSwitchAccount = async () => {
    setError('');
    setInfo('');
    await logout();
  };

  const handleResendVerify = async () => {
    setResendingVerify(true);
    try {
      await resendVerificationEmail();
      setInfo('Verification email sent. Check your inbox and spam folder.');
    } catch {
      setError('Could not resend verification email right now.');
    } finally {
      setResendingVerify(false);
    }
  };

  const handleCheckVerify = async () => {
    if (!firebaseUser) return;
    setCheckingVerify(true);
    try {
      await firebaseUser.reload();
      if (firebaseUser.emailVerified) {
        await firebaseUser.getIdToken(true);
        setInfo('Email verified successfully!');
      } else {
        setInfo('Email not verified yet. Please click the link sent to your inbox.');
      }
    } catch {
      setError('Could not check verification status.');
    } finally {
      setCheckingVerify(false);
    }
  };

  const renderStatusBadge = (status: 'pending' | 'accepted' | 'expired' | 'revoked') => {
    const styles: Record<typeof status, string> = {
      pending: 'bg-[#FEF7E0] text-[#9C6500] border-[#F6DF9A]',
      accepted: 'bg-[#ECF8EC] text-[#1F7A3E] border-[#B0E69E]',
      expired: 'bg-[#FEF0E3] text-[#B45309] border-[#F5CBA7]',
      revoked: 'bg-[#FDECEC] text-[#B42318] border-[#F8B4B4]',
    };
    const labels: Record<typeof status, string> = {
      pending: 'Pending Acceptance',
      accepted: 'Accepted',
      expired: 'Expired',
      revoked: 'Revoked',
    };
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-bold ${styles[status]}`}
      >
        {status === 'pending' && <Clock className="h-3.5 w-3.5" />}
        {status === 'accepted' && <CheckCircle2 className="h-3.5 w-3.5" />}
        {status === 'expired' && <AlertCircle className="h-3.5 w-3.5" />}
        {status === 'revoked' && <XCircle className="h-3.5 w-3.5" />}
        {labels[status]}
      </span>
    );
  };

  return (
    <div className="min-h-screen bg-[#ECEBFF] flex flex-col">
      {/* Pastel lavender top band matching RestaurantOS visual identity */}
      <div className="bg-[#DCD8FC] px-4 sm:px-8 pt-5 pb-28">
        <header className="mx-auto flex w-full max-w-4xl items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#7E75E6] text-white shadow-soft">
              <Store className="h-5 w-5" />
            </div>
            <div className="leading-tight">
              <p className="font-display text-base font-extrabold tracking-tight text-[#1B1B2F] sm:text-lg">
                AiViQo RestaurantOS
              </p>
              <p className="text-[10px] font-semibold text-[#4E46C6]">
                {PRODUCTION_APP_URL.replace(/^https?:\/\//, '')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onExit}
            className="inline-flex h-10 items-center rounded-full bg-white/80 px-4 text-xs font-bold text-[#1B1B2F] shadow-xs transition-colors hover:bg-white whitespace-nowrap"
          >
            {firebaseUser ? 'Open Workspace' : 'Sign In'}
          </button>
        </header>
      </div>

      {/* Main Centered Invitation Card overlapping the lavender wash */}
      <main className="mx-auto -mt-20 w-full max-w-2xl flex-1 px-4 pb-14 sm:px-6">
        <div className="overflow-hidden rounded-[32px] bg-white shadow-dock">
          {loading ? (
            <div className="p-8 sm:p-10 space-y-5" aria-busy="true" aria-label="Validating invitation">
              <div className="skeleton-shimmer h-6 w-32 rounded-full" />
              <div className="skeleton-shimmer h-9 w-4/5 rounded-2xl" />
              <div className="skeleton-shimmer h-28 w-full rounded-2xl" />
              <div className="skeleton-shimmer h-12 w-full rounded-full" />
            </div>
          ) : !invite || !effectiveStatus ? (
            <div className="p-8 sm:p-10 text-center space-y-5">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-[#FDECEC] text-[#B42318]">
                <XCircle className="h-8 w-8" />
              </div>
              <div className="space-y-2">
                <h1 className="font-display text-2xl font-extrabold text-[#1B1B2F]">
                  Invitation link not found
                </h1>
                <p className="mx-auto max-w-md text-sm text-[#5F627A] leading-relaxed">
                  This invitation link is invalid, incomplete, or has been removed. Please double-check the full link or ask your restaurant administrator to send a new invitation.
                </p>
              </div>
              <button
                type="button"
                onClick={onExit}
                className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-full bg-[#7E75E6] px-6 text-sm font-bold text-white shadow-soft hover:bg-[#6A60D8]"
              >
                Go to AiViQo RestaurantOS
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <div className="p-6 sm:p-9 space-y-6">
              {/* Top Heading & Status */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EAE7FD] px-3 py-1 text-[11px] font-bold text-[#4E46C6]">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Team Invitation
                  </span>
                  {renderStatusBadge(effectiveStatus)}
                </div>

                <div>
                  <h1 className="font-display text-2xl font-extrabold tracking-tight text-[#1B1B2F] sm:text-3xl">
                    You&apos;ve been invited to join RestaurantOS
                  </h1>
                  <p className="mt-2 text-sm text-[#5F627A] leading-relaxed">
                    <strong className="font-bold text-[#1B1B2F]">{invite.restaurantName}</strong> has invited you to join its restaurant management team.
                  </p>
                </div>
              </div>

              {/* Structured Invitation Summary Card */}
              <div className="rounded-[24px] border border-[#EAE8F5] bg-[#F5F4FC] p-5 space-y-3.5">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="rounded-2xl bg-white p-3.5 shadow-xs">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[#8A8DA4]">
                      Restaurant
                    </p>
                    <p className="mt-1 font-display text-sm font-extrabold text-[#1B1B2F]">
                      {invite.restaurantName}
                    </p>
                  </div>
                  <div className="rounded-2xl bg-white p-3.5 shadow-xs">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[#8A8DA4]">
                      Assigned Role
                    </p>
                    <p className="mt-1 inline-flex items-center gap-1.5 font-display text-sm font-extrabold text-[#4E46C6]">
                      {invite.role === 'delivery' ? (
                        <Bike className="h-4 w-4" />
                      ) : (
                        <ShieldCheck className="h-4 w-4" />
                      )}
                      {getRoleLabel(invite.role)}
                    </p>
                  </div>
                </div>

                <div className="flex flex-col gap-2 border-t border-[#E6E4F2] pt-3 text-xs text-[#5F627A] sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-2 min-w-0">
                    <Mail className="h-3.5 w-3.5 shrink-0 text-[#7E75E6]" />
                    <span className="truncate">
                      Invited email:{' '}
                      <strong className="font-mono font-bold text-[#1B1B2F]">
                        {invite.invitedEmail}
                      </strong>
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <Calendar className="h-3.5 w-3.5 text-[#7E75E6]" />
                    <span>
                      {effectiveStatus === 'accepted' && invite.acceptedAt
                        ? `Joined ${formatShortDate(invite.acceptedAt)}`
                        : `Expires ${formatShortDate(invite.expiresAt)}`}
                    </span>
                  </div>
                </div>

                {invite.invitedByName && (
                  <p className="text-[11px] text-[#6B6E85]">
                    Invited by <strong className="text-[#1B1B2F]">{invite.invitedByName}</strong>
                    {invite.role === 'delivery' && invite.deliveryZones
                      ? ` · Delivery zones: ${invite.deliveryZones}`
                      : ''}
                  </p>
                )}
              </div>

              {error && (
                <div className="flex items-start gap-2.5 rounded-2xl bg-[#FDECEC] p-3.5 text-xs font-semibold text-[#B42318]">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span className="leading-relaxed">{error}</span>
                </div>
              )}

              {info && (
                <div className="flex items-start gap-2.5 rounded-2xl bg-[#ECF8EC] p-3.5 text-xs font-semibold text-[#1F7A3E]">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                  <span className="leading-relaxed">{info}</span>
                </div>
              )}

              {/* Status-Specific Action Panels */}
              {effectiveStatus === 'revoked' && (
                <div className="rounded-2xl bg-[#FDECEC] p-4 text-center space-y-3">
                  <p className="text-xs font-semibold text-[#B42318]">
                    This invitation was revoked by the restaurant administrator and can no longer be accepted. Please contact {invite.restaurantName} if you still need access.
                  </p>
                  <button
                    type="button"
                    onClick={onExit}
                    className="inline-flex min-h-[42px] items-center justify-center rounded-full bg-white px-5 text-xs font-bold text-[#1B1B2F] shadow-xs hover:bg-[#F5F4FC]"
                  >
                    Return to RestaurantOS
                  </button>
                </div>
              )}

              {effectiveStatus === 'expired' && (
                <div className="rounded-2xl bg-[#FEF0E3] p-4 text-center space-y-3">
                  <p className="text-xs font-semibold text-[#9A3412]">
                    This invitation link expired on {formatShortDate(invite.expiresAt)}. Ask your manager at {invite.restaurantName} to renew or resend the invitation from Staff &amp; Roles.
                  </p>
                  <button
                    type="button"
                    onClick={onExit}
                    className="inline-flex min-h-[42px] items-center justify-center rounded-full bg-white px-5 text-xs font-bold text-[#1B1B2F] shadow-xs hover:bg-[#F5F4FC]"
                  >
                    Return to RestaurantOS
                  </button>
                </div>
              )}

              {effectiveStatus === 'accepted' && (
                <div className="rounded-2xl bg-[#ECF8EC] p-5 text-center space-y-3">
                  <p className="text-xs font-semibold text-[#1B4332]">
                    This invitation has already been accepted and cannot be reused.
                    {emailMatches
                      ? ` You are signed in as ${firebaseUser?.email} and can open your workspace.`
                      : ' Sign in with the invited email address to open your restaurant dashboard.'}
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      emailMatches ? onGoToApp(invite.restaurantId, invite.role) : onExit()
                    }
                    className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-full bg-[#1F7A3E] px-6 text-sm font-bold text-white shadow-soft hover:bg-[#176230]"
                  >
                    {emailMatches ? `Open ${invite.restaurantName}` : 'Go to Sign In'}
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              )}

              {effectiveStatus === 'pending' && (
                <>
                  {!firebaseUser ? (
                    <div className="space-y-4">
                      <div className="rounded-2xl bg-[#ECF8EC] px-4 py-3 text-xs text-[#1B4332]">
                        <strong>Next step:</strong> Sign in with{' '}
                        <span className="font-mono font-bold">{invite.invitedEmail}</span> or create your account below. Access is granted only after you explicitly click <strong>Accept Invitation</strong>.
                      </div>

                      {/* Segmented Sign In / Create Account tabs */}
                      <div className="flex border-b border-[#EAE9F4]">
                        <button
                          type="button"
                          onClick={() => {
                            setAuthTab('register');
                            setError('');
                            setInfo('');
                          }}
                          className={`flex-1 border-b-2 pb-2.5 text-xs font-bold transition-colors sm:text-sm ${
                            authTab === 'register'
                              ? 'border-[#7E75E6] text-[#1B1B2F]'
                              : 'border-transparent text-[#5F627A] hover:text-[#1B1B2F]'
                          }`}
                        >
                          Create New Account
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setAuthTab('signin');
                            setError('');
                            setInfo('');
                          }}
                          className={`flex-1 border-b-2 pb-2.5 text-xs font-bold transition-colors sm:text-sm ${
                            authTab === 'signin'
                              ? 'border-[#7E75E6] text-[#1B1B2F]'
                              : 'border-transparent text-[#5F627A] hover:text-[#1B1B2F]'
                          }`}
                        >
                          I Already Have an Account
                        </button>
                      </div>

                      <form onSubmit={handleAuthSubmit} className="space-y-3.5" noValidate>
                        {authTab === 'register' && (
                          <label className="block">
                            <span className="text-xs font-bold text-[#1B1B2F]">Full Name *</span>
                            <div className="relative mt-1.5">
                              <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5F627A]" />
                              <input
                                type="text"
                                required
                                autoComplete="name"
                                value={fullName}
                                onChange={(e) => setFullName(e.target.value)}
                                placeholder="Your full name"
                                className="min-h-[46px] w-full rounded-2xl border border-[#EAE9F4] bg-[#F5F4FC] pl-10 pr-4 text-sm text-[#1B1B2F] focus:border-[#7E75E6] focus:bg-white focus:outline-none"
                              />
                            </div>
                          </label>
                        )}

                        <label className="block">
                          <span className="text-xs font-bold text-[#1B1B2F]">
                            Email Address (locked to invitation)
                          </span>
                          <div className="relative mt-1.5">
                            <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7E75E6]" />
                            <input
                              type="email"
                              readOnly
                              value={invite.invitedEmail}
                              className="min-h-[46px] w-full rounded-2xl border border-[#DCD8FC] bg-[#EFEDFD] pl-10 pr-4 font-mono text-xs font-bold text-[#1B1B2F] cursor-not-allowed"
                            />
                          </div>
                        </label>

                        <label className="block">
                          <span className="text-xs font-bold text-[#1B1B2F]">Password *</span>
                          <div className="relative mt-1.5">
                            <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5F627A]" />
                            <input
                              type={showPassword ? 'text' : 'password'}
                              required
                              autoComplete={authTab === 'signin' ? 'current-password' : 'new-password'}
                              value={password}
                              onChange={(e) => setPassword(e.target.value)}
                              placeholder={
                                authTab === 'register'
                                  ? 'Create a password (min 6 chars)'
                                  : 'Enter your account password'
                              }
                              className="min-h-[46px] w-full rounded-2xl border border-[#EAE9F4] bg-[#F5F4FC] pl-10 pr-12 text-sm text-[#1B1B2F] focus:border-[#7E75E6] focus:bg-white focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => setShowPassword((v) => !v)}
                              aria-label={showPassword ? 'Hide password' : 'Show password'}
                              className="absolute right-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full text-[#5F627A] hover:bg-[#EAE7FD]"
                            >
                              {showPassword ? (
                                <EyeOff className="h-4 w-4" />
                              ) : (
                                <Eye className="h-4 w-4" />
                              )}
                            </button>
                          </div>
                        </label>

                        {authTab === 'register' && (
                          <label className="block">
                            <span className="text-xs font-bold text-[#1B1B2F]">
                              Confirm Password *
                            </span>
                            <div className="relative mt-1.5">
                              <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5F627A]" />
                              <input
                                type={showPassword ? 'text' : 'password'}
                                required
                                autoComplete="new-password"
                                value={confirmPassword}
                                onChange={(e) => setConfirmPassword(e.target.value)}
                                placeholder="Re-enter your password"
                                className="min-h-[46px] w-full rounded-2xl border border-[#EAE9F4] bg-[#F5F4FC] pl-10 pr-4 text-sm text-[#1B1B2F] focus:border-[#7E75E6] focus:bg-white focus:outline-none"
                              />
                            </div>
                          </label>
                        )}

                        <button
                          type="submit"
                          disabled={busy}
                          className="btn-press inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-[#EE6C9C] px-6 text-sm font-bold text-white shadow-soft hover:bg-[#DF598A] disabled:opacity-60"
                        >
                          {busy
                            ? 'Please wait...'
                            : authTab === 'register'
                            ? 'Create Account & Continue'
                            : 'Sign In & Continue'}
                          <ArrowRight className="h-4 w-4" />
                        </button>
                      </form>

                      <div className="flex items-center gap-3 text-xs text-[#8E91A8]">
                        <div className="h-px flex-1 bg-[#EAE9F4]" />
                        <span>or</span>
                        <div className="h-px flex-1 bg-[#EAE9F4]" />
                      </div>

                      <button
                        type="button"
                        onClick={signInGoogle}
                        disabled={busy}
                        className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full border border-[#EAE9F4] bg-white px-5 text-xs font-bold text-[#1B1B2F] hover:bg-[#F5F4FC]"
                      >
                        Continue with Google ({invite.invitedEmail})
                      </button>
                    </div>
                  ) : !emailMatches ? (
                    <div className="space-y-4">
                      <div className="rounded-2xl border border-[#F8B4B4] bg-[#FDECEC] p-4 text-xs text-[#B42318] space-y-1.5">
                        <p className="font-bold">Email address mismatch</p>
                        <p className="leading-relaxed">
                          You are currently signed in as{' '}
                          <strong className="font-mono">{firebaseUser.email}</strong>, but this invitation is exclusively bound to{' '}
                          <strong className="font-mono">{invite.invitedEmail}</strong>. You cannot accept this invitation using a different account.
                        </p>
                      </div>
                      <div className="flex flex-col gap-2 sm:flex-row">
                        <button
                          type="button"
                          onClick={handleSwitchAccount}
                          className="btn-press inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-full bg-[#7E75E6] px-5 text-sm font-bold text-white shadow-soft hover:bg-[#6A60D8]"
                        >
                          <LogOut className="h-4 w-4" />
                          Sign Out &amp; Use {invite.invitedEmail}
                        </button>
                        <button
                          type="button"
                          onClick={onExit}
                          className="min-h-[46px] rounded-full border border-[#EAE8F5] px-5 text-xs font-bold text-[#5F627A] hover:bg-[#F5F4FC]"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      <div className="flex items-center gap-3 rounded-2xl border border-[#B0E69E] bg-[#ECF8EC] p-4 text-xs text-[#1B4332]">
                        <CheckCircle2 className="h-5 w-5 shrink-0 text-[#1F7A3E]" />
                        <p className="leading-relaxed">
                          Signed in as{' '}
                          <strong className="font-mono">{firebaseUser.email}</strong>. Your email matches this invitation — click below to activate your{' '}
                          <strong>{getRoleLabel(invite.role)}</strong> role at{' '}
                          <strong>{invite.restaurantName}</strong>.
                        </p>
                      </div>

                      {needsEmailVerify && (
                        <div className="rounded-2xl bg-[#FEF0E3] p-3.5 text-xs text-[#7D3A08] space-y-2">
                          <p className="flex items-center gap-1.5 font-bold">
                            <MailWarning className="h-4 w-4 shrink-0 text-[#E87A2A]" />
                            Please verify your email address
                          </p>
                          <p className="leading-relaxed">
                            We sent a verification link to <strong>{firebaseUser.email}</strong>. Verifying secures your account and unlocks full role controls.
                          </p>
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              disabled={resendingVerify}
                              onClick={handleResendVerify}
                              className="rounded-full bg-white px-3 py-1 text-[11px] font-bold text-[#7D3A08] shadow-xs hover:bg-[#FDEED4]"
                            >
                              {resendingVerify ? 'Sending...' : 'Resend email'}
                            </button>
                            <button
                              type="button"
                              disabled={checkingVerify}
                              onClick={handleCheckVerify}
                              className="inline-flex items-center gap-1 rounded-full bg-[#E87A2A] px-3 py-1 text-[11px] font-bold text-white hover:bg-[#CC661E]"
                            >
                              <RefreshCw
                                className={`h-3 w-3 ${checkingVerify ? 'animate-spin' : ''}`}
                              />
                              I&apos;ve verified
                            </button>
                          </div>
                        </div>
                      )}

                      <div className="flex flex-col gap-2.5 sm:flex-row">
                        <button
                          type="button"
                          disabled={accepting}
                          onClick={handleAccept}
                          className="btn-press inline-flex min-h-[50px] flex-1 items-center justify-center gap-2 rounded-full bg-[#7E75E6] px-6 text-sm font-bold text-white shadow-soft hover:bg-[#6A60D8] disabled:opacity-60"
                        >
                          {accepting ? 'Activating Membership...' : 'Accept Invitation'}
                          <ArrowRight className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          disabled={accepting}
                          onClick={onExit}
                          className="min-h-[50px] rounded-full border border-[#EAE8F5] px-6 text-xs font-bold text-[#5F627A] hover:bg-[#F5F4FC]"
                        >
                          Decline
                        </button>
                      </div>

                      <div className="flex items-center justify-between pt-1 text-[11px] text-[#8A8DA4]">
                        <span>Single-use encrypted invitation · Never auto-accepted</span>
                        <button
                          type="button"
                          onClick={handleSwitchAccount}
                          className="font-semibold text-[#5F627A] hover:text-[#1B1B2F] underline"
                        >
                          Switch account
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      </main>
    </div>
  );
};
