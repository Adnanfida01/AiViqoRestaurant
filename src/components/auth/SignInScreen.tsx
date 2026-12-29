import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Flame,
  Lock,
  Mail,
  QrCode,
  Store,
  User,
} from 'lucide-react';
import { mapAuthErrorMessage, useApp } from '../../context/AppContext';
import { DEMO_IMAGES } from '../../lib/demoSeed';
import { FoodImage } from '../ui/FoodImage';

type AuthMode = 'signin' | 'register' | 'forgot';

interface SignInScreenProps {
  onOpenPublicMenu: () => void;
}

export const SignInScreen: React.FC<SignInScreenProps> = ({ onOpenPublicMenu }) => {
  const { signInEmail, registerEmail, sendResetPassword, signInGoogle } = useApp();

  const [mode, setMode] = useState<AuthMode>('signin');
  const [name, setName] = useState('');
  const [restaurantName, setRestaurantName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setError('');
    setSuccess('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    const cleanEmail = email.trim();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError('Please enter a valid email address.');
      return;
    }

    if (mode === 'forgot') {
      setBusy(true);
      try {
        await sendResetPassword(cleanEmail);
        setSuccess('Password reset email sent. Check your inbox (and spam folder) for the link.');
      } catch (err) {
        setError(mapAuthErrorMessage(err));
      } finally {
        setBusy(false);
      }
      return;
    }

    if (!password || password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    if (mode === 'register') {
      if (!name.trim()) {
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
      if (mode === 'signin') {
        await signInEmail(cleanEmail, password);
      } else {
        await registerEmail(name.trim(), cleanEmail, password, restaurantName.trim());
      }
    } catch (err) {
      setError(mapAuthErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#ECEBFF] flex flex-col">
      {/* Pastel lavender top strip matching design reference */}
      <div className="bg-[#DCD8FC] px-4 sm:px-8 pt-5 pb-28">
        <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#7E75E6] text-white shadow-soft">
              <Store className="h-5 w-5" />
            </div>
            <span className="font-display text-lg font-extrabold tracking-tight text-[#1B1B2F] whitespace-nowrap">
              AiViQo RestaurantOS
            </span>
          </div>
          <button
            type="button"
            onClick={onOpenPublicMenu}
            className="inline-flex h-10 items-center gap-2 rounded-full bg-[#CCC6FC] px-4 text-xs font-bold text-[#1B1B2F] transition-colors hover:bg-white whitespace-nowrap"
          >
            <QrCode className="h-4 w-4" />
            Digital Menu
          </button>
        </header>
      </div>

      {/* Main split card overlapping the lavender wash */}
      <main className="mx-auto -mt-20 grid w-full max-w-6xl flex-1 grid-cols-1 items-start gap-6 px-4 pb-12 sm:px-8 lg:grid-cols-12">
        {/* Auth Card (clean white rounded-[32px] sheet) */}
        <section className="rounded-[32px] bg-white p-6 shadow-dock sm:p-9 lg:col-span-6">
          {mode !== 'forgot' ? (
            <div className="mb-6 flex border-b border-[#EAE9F4]">
              <button
                type="button"
                onClick={() => switchMode('signin')}
                className={`flex-1 pb-3 text-sm font-bold border-b-2 transition-colors ${
                  mode === 'signin'
                    ? 'border-[#7E75E6] text-[#1B1B2F]'
                    : 'border-transparent text-[#5F627A] hover:text-[#1B1B2F]'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => switchMode('register')}
                className={`flex-1 pb-3 text-sm font-bold border-b-2 transition-colors ${
                  mode === 'register'
                    ? 'border-[#7E75E6] text-[#1B1B2F]'
                    : 'border-transparent text-[#5F627A] hover:text-[#1B1B2F]'
                }`}
              >
                Create Account
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => switchMode('signin')}
              className="mb-5 inline-flex items-center gap-2 rounded-full bg-[#F5F4FC] px-3.5 py-2 text-xs font-bold text-[#1B1B2F] hover:bg-[#DCD8FC]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Sign In
            </button>
          )}

          <div className="mb-6">
            <h1 className="font-display text-2xl font-extrabold tracking-tight text-[#1B1B2F] sm:text-3xl">
              {mode === 'signin' && 'Welcome back'}
              {mode === 'register' && 'Create your restaurant account'}
              {mode === 'forgot' && 'Reset your password'}
            </h1>
            <p className="mt-1.5 text-sm text-[#5F627A]">
              {mode === 'signin' && 'Sign in with your email and password to manage orders, POS, kitchen, and inventory.'}
              {mode === 'register' && 'Register with your name, email, and password to launch your workspace.'}
              {mode === 'forgot' && 'Enter the email address associated with your account and we will send a reset link.'}
            </p>
          </div>

          {error && (
            <div className="mb-5 flex items-start gap-2.5 rounded-2xl bg-[#FDECEC] p-3.5 text-xs font-semibold text-[#B42318]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span className="leading-relaxed">{error}</span>
            </div>
          )}

          {success && (
            <div className="mb-5 flex items-start gap-2.5 rounded-2xl bg-[#ECF8EC] p-3.5 text-xs font-semibold text-[#1F7A3E]">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              <span className="leading-relaxed">{success}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            {mode === 'register' && (
              <>
                <label className="block">
                  <span className="text-xs font-bold text-[#1B1B2F]">Full Name *</span>
                  <div className="relative mt-1.5">
                    <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5F627A]" />
                    <input
                      type="text"
                      required
                      autoComplete="name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Ayesha Malik"
                      className="min-h-[46px] w-full rounded-2xl border border-[#EAE9F4] bg-[#F5F4FC] pl-10 pr-4 text-sm text-[#1B1B2F] placeholder:text-[#8E91A8] focus:border-[#7E75E6] focus:bg-white focus:outline-none"
                    />
                  </div>
                </label>

                <label className="block">
                  <span className="text-xs font-bold text-[#1B1B2F]">Restaurant Name (optional)</span>
                  <div className="relative mt-1.5">
                    <Store className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5F627A]" />
                    <input
                      type="text"
                      value={restaurantName}
                      onChange={(e) => setRestaurantName(e.target.value)}
                      placeholder="The Olive Kitchen"
                      className="min-h-[46px] w-full rounded-2xl border border-[#EAE9F4] bg-[#F5F4FC] pl-10 pr-4 text-sm text-[#1B1B2F] placeholder:text-[#8E91A8] focus:border-[#7E75E6] focus:bg-white focus:outline-none"
                    />
                  </div>
                </label>
              </>
            )}

            <label className="block">
              <span className="text-xs font-bold text-[#1B1B2F]">Email Address *</span>
              <div className="relative mt-1.5">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5F627A]" />
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@restaurant.com"
                  className="min-h-[46px] w-full rounded-2xl border border-[#EAE9F4] bg-[#F5F4FC] pl-10 pr-4 text-sm text-[#1B1B2F] placeholder:text-[#8E91A8] focus:border-[#7E75E6] focus:bg-white focus:outline-none"
                />
              </div>
            </label>

            {mode !== 'forgot' && (
              <label className="block">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#1B1B2F]">Password *</span>
                  {mode === 'signin' && (
                    <button
                      type="button"
                      onClick={() => switchMode('forgot')}
                      className="text-xs font-semibold text-[#7E75E6] hover:underline"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <div className="relative mt-1.5">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5F627A]" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={mode === 'register' ? 'Minimum 6 characters' : 'Enter your password'}
                    className="min-h-[46px] w-full rounded-2xl border border-[#EAE9F4] bg-[#F5F4FC] pl-10 pr-12 text-sm text-[#1B1B2F] placeholder:text-[#8E91A8] focus:border-[#7E75E6] focus:bg-white focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full text-[#5F627A] hover:bg-[#EAE7FD] hover:text-[#1B1B2F]"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </label>
            )}

            {mode === 'register' && (
              <label className="block">
                <span className="text-xs font-bold text-[#1B1B2F]">Confirm Password *</span>
                <div className="relative mt-1.5">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5F627A]" />
                  <input
                    type={showConfirm ? 'text' : 'password'}
                    required
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter your password"
                    className="min-h-[46px] w-full rounded-2xl border border-[#EAE9F4] bg-[#F5F4FC] pl-10 pr-12 text-sm text-[#1B1B2F] placeholder:text-[#8E91A8] focus:border-[#7E75E6] focus:bg-white focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirm((v) => !v)}
                    aria-label={showConfirm ? 'Hide confirm password' : 'Show confirm password'}
                    className="absolute right-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full text-[#5F627A] hover:bg-[#EAE7FD] hover:text-[#1B1B2F]"
                  >
                    {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </label>
            )}

            <button
              type="submit"
              disabled={busy}
              className="mt-2 inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-full bg-[#EE6C9C] px-6 text-sm font-bold text-white shadow-soft transition-transform hover:bg-[#DF598A] active:scale-[0.99] disabled:opacity-60"
            >
              {busy
                ? 'Please wait...'
                : mode === 'signin'
                ? 'Sign In'
                : mode === 'register'
                ? 'Create Account'
                : 'Send Reset Link'}
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          {mode !== 'forgot' && (
            <>
              <div className="my-5 flex items-center gap-3 text-xs text-[#8E91A8]">
                <div className="h-px flex-1 bg-[#EAE9F4]" />
                <span>or</span>
                <div className="h-px flex-1 bg-[#EAE9F4]" />
              </div>
              <button
                type="button"
                onClick={signInGoogle}
                disabled={busy}
                className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-full border border-[#EAE9F4] bg-white px-5 text-sm font-bold text-[#1B1B2F] transition-colors hover:bg-[#F5F4FC]"
              >
                Continue with Google
              </button>
            </>
          )}
        </section>

        {/* Visual Showcase matching the exact 3-card aesthetic from the reference */}
        <section className="space-y-4 lg:col-span-6">
          {/* Violet curved-gauge preview card */}
          <div className="rounded-[28px] bg-[#7E75E6] p-6 text-white shadow-dock">
            <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-4">
                <div className="relative flex h-28 w-28 shrink-0 items-center justify-center">
                  <svg viewBox="0 0 120 120" className="h-full w-full -rotate-[220deg]">
                    <circle
                      cx="60"
                      cy="60"
                      r="46"
                      fill="none"
                      stroke="rgba(255,255,255,0.28)"
                      strokeWidth="12"
                      strokeDasharray="208 289"
                      strokeLinecap="round"
                    />
                    <circle
                      cx="60"
                      cy="60"
                      r="46"
                      fill="none"
                      stroke="#FFFFFF"
                      strokeWidth="12"
                      strokeDasharray="152 289"
                      strokeLinecap="round"
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                    <span className="font-display text-2xl font-extrabold">POS</span>
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#FDEED4]">
                      <Flame className="h-3 w-3 text-[#F9C66B]" /> Live KDS
                    </span>
                  </div>
                </div>
                <div>
                  <p className="font-display text-xl font-extrabold leading-snug">
                    One workspace for every table and order.
                  </p>
                  <p className="mt-1 text-xs text-white/80">
                    POS · Kitchen Display · Digital QR Menu · Inventory
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* 2x2 Reference Photo Tiles including the warm tangerine botanical tile */}
          <div className="grid grid-cols-2 gap-3.5">
            <div className="relative overflow-hidden rounded-[22px] bg-white shadow-soft aspect-[4/3]">
              <FoodImage src={DEMO_IMAGES.salmon} alt="Salmon with Herb & Garlic" className="h-full w-full" />
              <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/25 to-black/10 flex flex-col items-center justify-center p-3 text-center">
                <p className="font-display text-sm font-bold text-white leading-tight">Salmon with Herb &amp; Garlic</p>
                <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[11px] font-bold text-[#1B1B2F]">
                  <Flame className="h-3 w-3 text-[#E87A2A]" /> Rs 2,890
                </span>
              </div>
            </div>

            <div className="relative overflow-hidden rounded-[22px] bg-white shadow-soft aspect-[4/3]">
              <FoodImage src={DEMO_IMAGES.carbonara} alt="Spaghetti alla Carbonara" className="h-full w-full" />
              <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/25 to-black/10 flex flex-col items-center justify-center p-3 text-center">
                <p className="font-display text-sm font-bold text-white leading-tight">Spaghetti alla Carbonara</p>
                <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[11px] font-bold text-[#1B1B2F]">
                  <Flame className="h-3 w-3 text-[#E87A2A]" /> Rs 1,690
                </span>
              </div>
            </div>

            <div className="relative overflow-hidden rounded-[22px] bg-white shadow-soft aspect-[4/3]">
              <FoodImage src={DEMO_IMAGES.burger} alt="Double Smash Burger" className="h-full w-full" />
              <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/25 to-black/10 flex flex-col items-center justify-center p-3 text-center">
                <p className="font-display text-sm font-bold text-white leading-tight">Double Smash Burger</p>
                <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[11px] font-bold text-[#1B1B2F]">
                  <Flame className="h-3 w-3 text-[#E87A2A]" /> Rs 1,450
                </span>
              </div>
            </div>

            {/* Warm Tangerine Botanical Card matching Olive Garden tile */}
            <div className="relative overflow-hidden rounded-[22px] bg-[#E87A2A] p-4 shadow-soft aspect-[4/3] flex flex-col items-center justify-center text-center">
              <svg
                viewBox="0 0 180 140"
                className="pointer-events-none absolute inset-0 h-full w-full opacity-25"
                aria-hidden="true"
              >
                <path d="M-10 40 C30 10, 60 30, 50 75 C20 80, -5 65, -10 40Z" fill="#B74E0B" />
                <path d="M135 -10 C175 15, 190 55, 155 85 C120 65, 115 20, 135 -10Z" fill="#B74E0B" />
                <path d="M95 145 C115 100, 160 95, 185 130 C160 155, 115 160, 95 145Z" fill="#B74E0B" />
                <circle cx="30" cy="120" r="24" fill="#F2944A" />
              </svg>
              <p className="relative font-display text-base font-extrabold text-white">The Olive Kitchen</p>
              <span className="relative mt-2 inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 text-[11px] font-bold text-[#1B1B2F]">
                <QrCode className="h-3 w-3 text-[#E87A2A]" /> Live QR Menu
              </span>
            </div>
          </div>

          {/* 3 Pastel Ring Feature Cards echoing middle screen */}
          <div className="grid grid-cols-3 gap-3">
            {[
              { label: 'POS & Orders', pct: 'Fast', bg: 'bg-[#FAEBF2]', stroke: '#E86B9D', dash: '126 150.8' },
              { label: 'Live Kitchen', pct: 'Sync', bg: 'bg-[#ECF8EC]', stroke: '#68D258', dash: '132 150.8' },
              { label: 'Inventory', pct: 'Auto', bg: 'bg-[#FEF0E3]', stroke: '#F08A2E', dash: '120 150.8' },
            ].map((item) => (
              <div key={item.label} className={`flex flex-col items-center rounded-[24px] ${item.bg} p-4`}>
                <div className="relative h-14 w-14">
                  <svg viewBox="0 0 60 60" className="h-full w-full -rotate-90">
                    <circle cx="30" cy="30" r="24" fill="none" stroke="#FFFFFF" strokeWidth="5" />
                    <circle
                      cx="30"
                      cy="30"
                      r="24"
                      fill="none"
                      stroke={item.stroke}
                      strokeWidth="5"
                      strokeDasharray={item.dash}
                      strokeLinecap="round"
                    />
                  </svg>
                  <span className="absolute inset-0 flex items-center justify-center text-[11px] font-extrabold text-[#1B1B2F]">
                    {item.pct}
                  </span>
                </div>
                <span className="mt-2 text-xs font-bold text-[#1B1B2F]">{item.label}</span>
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
};
