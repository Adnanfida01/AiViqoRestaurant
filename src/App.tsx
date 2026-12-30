import React, { Suspense, useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Bell,
  BookOpen,
  Bookmark,
  Building2,
  CalendarDays,
  ChefHat,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Gift,
  LayoutDashboard,
  LogOut,
  MailWarning,
  Menu,
  Package,
  Plus,
  QrCode,
  Receipt,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Truck,
  Users,
  X,
} from 'lucide-react';
import { AppProvider, useApp } from './context/AppContext';
import { InviteAcceptancePage } from './components/auth/InviteAcceptancePage';
import { SignInScreen } from './components/auth/SignInScreen';
import { DashboardView } from './components/dashboard/DashboardView';
import { PosView } from './components/pos/PosView';
import { OrdersView } from './components/orders/OrdersView';
import { KitchenView } from './components/kitchen/KitchenView';
import { PublicMenuPage } from './components/qr/PublicMenuPage';
import { BrandSplash } from './components/ui/BrandSplash';
import { ErrorBoundary } from './components/ui/ErrorBoundary';
import { SectionFallback } from './components/ui/Skeleton';
import { extractInviteTokenFromLocation, getDefaultSectionForRole } from './lib/appUrl';
import { DEMO_RESTAURANT_SLUG } from './lib/demoSeed';
import { markAllNotificationsRead, markNotificationRead } from './lib/restaurantService';
import { formatTime, getRoleLabel } from './lib/utils';
import type { AppSection, StaffInvitation, UserRole } from './types/restaurant';

// Lazy-load secondary views to trim initial bundle size
const MenuManagementView = React.lazy(() =>
  import('./components/menu/MenuManagementView').then((m) => ({ default: m.MenuManagementView }))
);
const QrManagerView = React.lazy(() =>
  import('./components/qr/QrManagerView').then((m) => ({ default: m.QrManagerView }))
);
const InventoryView = React.lazy(() =>
  import('./components/inventory/InventoryView').then((m) => ({ default: m.InventoryView }))
);
const ExpensesView = React.lazy(() =>
  import('./components/expenses/ExpensesView').then((m) => ({ default: m.ExpensesView }))
);
const ReportsView = React.lazy(() =>
  import('./components/reports/ReportsView').then((m) => ({ default: m.ReportsView }))
);
const ReservationsView = React.lazy(() =>
  import('./components/reservations/ReservationsView').then((m) => ({ default: m.ReservationsView }))
);
const CustomersView = React.lazy(() =>
  import('./components/customers/CustomersView').then((m) => ({ default: m.CustomersView }))
);
const LoyaltyView = React.lazy(() =>
  import('./components/loyalty/LoyaltyView').then((m) => ({ default: m.LoyaltyView }))
);
const StaffView = React.lazy(() =>
  import('./components/staff/StaffView').then((m) => ({ default: m.StaffView }))
);
const SettingsView = React.lazy(() =>
  import('./components/settings/SettingsView').then((m) => ({ default: m.SettingsView }))
);
const SuperAdminView = React.lazy(() =>
  import('./components/admin/SuperAdminView').then((m) => ({ default: m.SuperAdminView }))
);
const DeliveryView = React.lazy(() =>
  import('./components/delivery/DeliveryView').then((m) => ({ default: m.DeliveryView }))
);

interface NavItem {
  id: AppSection;
  label: string;
  group: 'Operations' | 'Growth' | 'System';
  icon: React.ComponentType<{ className?: string }>;
  roles: UserRole[];
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', group: 'Operations', icon: LayoutDashboard, roles: ['super_admin', 'owner', 'manager', 'cashier'] },
  { id: 'pos', label: 'Point of Sale', group: 'Operations', icon: CreditCard, roles: ['super_admin', 'owner', 'manager', 'cashier', 'waiter'] },
  { id: 'orders', label: 'Orders', group: 'Operations', icon: ShoppingBag, roles: ['super_admin', 'owner', 'manager', 'cashier', 'kitchen', 'waiter'] },
  { id: 'kitchen', label: 'Kitchen Display', group: 'Operations', icon: ChefHat, roles: ['super_admin', 'owner', 'manager', 'kitchen'] },
  { id: 'delivery', label: 'Deliveries', group: 'Operations', icon: Truck, roles: ['super_admin', 'owner', 'manager', 'delivery'] },
  { id: 'menu', label: 'Menu Manager', group: 'Operations', icon: BookOpen, roles: ['super_admin', 'owner', 'manager'] },
  { id: 'qr_menu', label: 'QR Menu', group: 'Operations', icon: QrCode, roles: ['super_admin', 'owner', 'manager'] },
  { id: 'inventory', label: 'Inventory', group: 'Growth', icon: Package, roles: ['super_admin', 'owner', 'manager', 'inventory_manager'] },
  { id: 'expenses', label: 'Expenses', group: 'Growth', icon: Receipt, roles: ['super_admin', 'owner', 'manager'] },
  { id: 'reports', label: 'Reports', group: 'Growth', icon: BarChart3, roles: ['super_admin', 'owner', 'manager'] },
  { id: 'reservations', label: 'Reservations', group: 'Growth', icon: CalendarDays, roles: ['super_admin', 'owner', 'manager', 'cashier', 'waiter'] },
  { id: 'customers', label: 'Customers', group: 'Growth', icon: Users, roles: ['super_admin', 'owner', 'manager', 'cashier'] },
  { id: 'loyalty', label: 'Loyalty', group: 'Growth', icon: Gift, roles: ['super_admin', 'owner', 'manager'] },
  { id: 'staff', label: 'Staff & Roles', group: 'System', icon: ShieldCheck, roles: ['super_admin', 'owner', 'manager'] },
  { id: 'settings', label: 'Settings', group: 'System', icon: Settings, roles: ['super_admin', 'owner'] },
  { id: 'super_admin', label: 'Super Admin', group: 'System', icon: Building2, roles: ['super_admin'] },
];

const MINT_SECTIONS: AppSection[] = ['pos', 'menu', 'qr_menu'];

function toLocalIso(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function shiftIsoDate(iso: string, deltaDays: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + deltaDays);
  return toLocalIso(dt);
}

function formatStepperLabel(iso: string): string {
  const todayIso = toLocalIso(new Date());
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  const dayPart = dt.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  if (iso === todayIso) return `Today, ${dayPart}`;
  if (iso === shiftIsoDate(todayIso, -1)) return `Yesterday, ${dayPart}`;
  if (iso === shiftIsoDate(todayIso, 1)) return `Tomorrow, ${dayPart}`;
  return dt.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
}

function getInitials(name?: string | null): string {
  if (!name) return 'AQ';
  const parts = name.trim().split(/\s+/).slice(0, 2);
  return parts.map((p) => p[0]?.toUpperCase() || '').join('') || 'AQ';
}

const ToastShelf: React.FC = () => {
  const { toasts, dismissToast } = useApp();
  if (toasts.length === 0) return null;
  return (
    <div className="fixed bottom-24 right-4 z-[60] flex flex-col gap-2 sm:bottom-6 sm:right-6">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`animate-toast-in flex max-w-sm items-center justify-between gap-3 rounded-2xl px-4 py-3 text-xs font-semibold shadow-dock ${
            t.tone === 'success'
              ? 'bg-[#1F7A3E] text-white'
              : t.tone === 'error'
              ? 'bg-[#B42318] text-white'
              : 'bg-[#1B1B2F] text-white'
          }`}
        >
          <span>{t.text}</span>
          <button type="button" onClick={() => dismissToast(t.id)} aria-label="Dismiss notification">
            <X className="h-3.5 w-3.5 opacity-80" />
          </button>
        </div>
      ))}
    </div>
  );
};

const MainShell: React.FC = () => {
  const {
    authReady,
    firebaseUser,
    profile,
    activeRole,
    restaurants,
    activeRestaurantId,
    activeRestaurant,
    setActiveRestaurantId,
    language,
    setLanguage,
    orders,
    notifications,
    setFocusedOrderId,
    logout,
    resetDemoData,
    createFirstRestaurant,
    refreshRestaurants,
    resendVerificationEmail,
    seeding,
    toast,
  } = useApp();

  const [section, setSection] = useState<AppSection>('dashboard');
  const [mobileDrawer, setMobileDrawer] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [selectedDateIso, setSelectedDateIso] = useState<string>(() => toLocalIso(new Date()));

  // First-time restaurant onboarding form state
  const [newRestName, setNewRestName] = useState('');
  const [newRestCurrency, setNewRestCurrency] = useState('PKR');
  const [creatingRest, setCreatingRest] = useState(false);
  const [resendingVerify, setResendingVerify] = useState(false);
  const [checkingVerify, setCheckingVerify] = useState(false);
  const [verifyBannerDismissed, setVerifyBannerDismissed] = useState(false);

  // Staff Invitation URL (/invite/<token> or legacy /?invite=<token>) handling
  const [pendingInviteToken, setPendingInviteToken] = useState<string | null>(() =>
    extractInviteTokenFromLocation()
  );

  useEffect(() => {
    const onPopInvite = () => {
      setPendingInviteToken(extractInviteTokenFromLocation());
    };
    window.addEventListener('popstate', onPopInvite);
    return () => window.removeEventListener('popstate', onPopInvite);
  }, []);

  const clearInviteRoute = () => {
    setPendingInviteToken(null);
    try {
      const sp = new URLSearchParams(window.location.search);
      sp.delete('invite');
      const next = sp.toString();
      window.history.replaceState({}, '', next ? `/?${next}` : '/');
    } catch {
      // ignore
    }
  };

  const handleInviteAccepted = async (invite: StaffInvitation) => {
    await refreshRestaurants();
    setActiveRestaurantId(invite.restaurantId);
    setSection(getDefaultSectionForRole(invite.role));
    toast(`Welcome to ${invite.restaurantName}! Your ${getRoleLabel(invite.role)} access is active.`, 'success');
    clearInviteRoute();
  };

  const handleInviteGoToApp = (restaurantId?: string, role?: string) => {
    if (restaurantId) setActiveRestaurantId(restaurantId);
    if (role) setSection(getDefaultSectionForRole(role));
    clearInviteRoute();
  };

  // Session-once branded splash screen (never replays on dashboard refresh or internal nav)
  const [showSplash, setShowSplash] = useState<boolean>(() => {
    try {
      return window.sessionStorage.getItem('aiviqo_booted') !== '1';
    } catch {
      return false;
    }
  });
  const [splashFading, setSplashFading] = useState(false);

  // Public QR Menu route state driven by URL query params (?menu=slug&table=qrSlug&track=token)
  const [publicMenuState, setPublicMenuState] = useState<{
    slug: string;
    table?: string;
    track?: string;
  } | null>(() => {
    const sp = new URLSearchParams(window.location.search);
    const slug = sp.get('menu');
    if (slug) {
      return {
        slug,
        table: sp.get('table') || undefined,
        track: sp.get('track') || undefined,
      };
    }
    return null;
  });

  useEffect(() => {
    if (!showSplash || !authReady) return;
    const fadeTimer = window.setTimeout(() => setSplashFading(true), 450);
    const hideTimer = window.setTimeout(() => {
      try {
        window.sessionStorage.setItem('aiviqo_booted', '1');
      } catch {
        // ignore storage errors
      }
      setShowSplash(false);
    }, 760);
    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(hideTimer);
    };
  }, [showSplash, authReady]);

  useEffect(() => {
    const onPop = () => {
      const sp = new URLSearchParams(window.location.search);
      const slug = sp.get('menu');
      setPublicMenuState(
        slug
          ? {
              slug,
              table: sp.get('table') || undefined,
              track: sp.get('track') || undefined,
            }
          : null
      );
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const openPublicMenu = (slug: string, tableSlug?: string, trackToken?: string) => {
    const sp = new URLSearchParams();
    sp.set('menu', slug);
    if (tableSlug) sp.set('table', tableSlug);
    if (trackToken) sp.set('track', trackToken);
    window.history.pushState({}, '', `/?${sp.toString()}`);
    setPublicMenuState({ slug, table: tableSlug, track: trackToken });
  };

  const exitPublicMenu = () => {
    window.history.pushState({}, '', '/');
    setPublicMenuState(null);
  };

  const allowedNav = useMemo(
    () => NAV_ITEMS.filter((item) => item.roles.includes(activeRole)),
    [activeRole]
  );

  // Keep user on an authorized section if role changes
  useEffect(() => {
    if (allowedNav.length > 0 && !allowedNav.some((i) => i.id === section)) {
      setSection(allowedNav[0].id);
    }
  }, [allowedNav, section]);

  const pendingKitchenCount = useMemo(
    () => orders.filter((o) => ['pending', 'confirmed', 'preparing'].includes(o.status)).length,
    [orders]
  );

  const myUnreadNotifications = useMemo(
    () =>
      notifications.filter((n) => !n.read && (!firebaseUser || n.recipientUid === firebaseUser.uid)),
    [notifications, firebaseUser]
  );
  const bellBadgeCount = activeRole === 'delivery' ? myUnreadNotifications.length : myUnreadNotifications.length || pendingKitchenCount;

  const isMintSection = MINT_SECTIONS.includes(section);
  const sectionMeta = NAV_ITEMS.find((i) => i.id === section);
  const isPasswordUser = Boolean(firebaseUser?.providerData.some((p) => p.providerId === 'password'));
  const needsEmailVerify = Boolean(firebaseUser && isPasswordUser && !firebaseUser.emailVerified && !verifyBannerDismissed);

  const handleCreateFirstRestaurant = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newRestName.trim();
    if (!trimmed) {
      toast('Please enter your restaurant name.', 'error');
      return;
    }
    setCreatingRest(true);
    try {
      await createFirstRestaurant(trimmed, newRestCurrency);
      setNewRestName('');
    } finally {
      setCreatingRest(false);
    }
  };

  const handleResendVerify = async () => {
    setResendingVerify(true);
    try {
      await resendVerificationEmail();
    } finally {
      setResendingVerify(false);
    }
  };

  const handleRefreshVerify = async () => {
    if (!firebaseUser) return;
    setCheckingVerify(true);
    try {
      await firebaseUser.reload();
      if (firebaseUser.emailVerified) {
        await firebaseUser.getIdToken(true);
        toast('Email verified. Thank you!', 'success');
        setVerifyBannerDismissed(true);
      } else {
        toast('Email is not verified yet. Check your inbox and spam folder.', 'info');
      }
    } catch {
      toast('Could not refresh verification status right now.', 'error');
    } finally {
      setCheckingVerify(false);
    }
  };

  if (publicMenuState) {
    return (
      <PublicMenuPage
        slug={publicMenuState.slug}
        tableSlug={publicMenuState.table}
        initialTrackToken={publicMenuState.track}
        onExit={exitPublicMenu}
      />
    );
  }

  if (!authReady) {
    return <BrandSplash label="Preparing your workspace" />;
  }

  // Dedicated Staff Invitation Route (/invite/<token> or /?invite=<token>)
  // Rendered before SignInScreen & onboarding so new and existing users land directly here.
  if (pendingInviteToken) {
    return (
      <>
        <InviteAcceptancePage
          token={pendingInviteToken}
          onAccepted={handleInviteAccepted}
          onGoToApp={handleInviteGoToApp}
          onExit={clearInviteRoute}
        />
        <ToastShelf />
      </>
    );
  }

  if (!firebaseUser) {
    return <SignInScreen onOpenPublicMenu={() => openPublicMenu(DEMO_RESTAURANT_SLUG)} />;
  }

  if (!activeRestaurant) {
    return (
      <div className="min-h-screen bg-[#ECEBFF] flex flex-col">
        <div className="bg-[#DCD8FC] px-6 py-5">
          <div className="mx-auto flex max-w-2xl items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#7E75E6] font-display text-sm font-extrabold text-white shadow-soft">
                {getInitials(profile?.displayName || firebaseUser.displayName || firebaseUser.email)}
              </div>
              <div>
                <p className="font-display text-sm font-extrabold text-[#1B1B2F]">AiViQo RestaurantOS</p>
                <p className="text-[11px] font-medium text-[#5F627A]">{firebaseUser.email}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={logout}
              className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[#CCC6FC] px-4 text-xs font-bold text-[#1B1B2F] transition-colors hover:bg-white"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign out
            </button>
          </div>
        </div>

        <div className="flex flex-1 items-center justify-center p-5">
          <div className="w-full max-w-lg rounded-[32px] bg-white p-7 shadow-dock sm:p-9">
            <div className="inline-flex rounded-full bg-[#EAE7FD] px-3 py-1 text-[11px] font-bold text-[#5349C8]">
              Workspace Setup
            </div>
            <h1 className="mt-3 font-display text-2xl font-extrabold text-[#1B1B2F] sm:text-3xl">
              Launch your restaurant
            </h1>
            <p className="mt-2 text-xs leading-relaxed text-[#5F627A]">
              Create your own live restaurant workspace in seconds, or explore all modules with The Olive Kitchen demo dataset.
            </p>

            <form onSubmit={handleCreateFirstRestaurant} className="mt-6 space-y-4">
              <label className="block">
                <span className="text-xs font-bold text-[#1B1B2F]">Restaurant Name *</span>
                <input
                  type="text"
                  required
                  value={newRestName}
                  onChange={(e) => setNewRestName(e.target.value)}
                  placeholder="e.g. Saffron Courtyard Bistro"
                  className="mt-1.5 min-h-[46px] w-full rounded-2xl border border-[#EAE8F5] bg-[#F5F4FC] px-4 text-sm text-[#1B1B2F] placeholder:text-[#8A8DA4] focus:border-[#7E75E6] focus:bg-white focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="text-xs font-bold text-[#1B1B2F]">Currency</span>
                <select
                  value={newRestCurrency}
                  onChange={(e) => setNewRestCurrency(e.target.value)}
                  className="mt-1.5 min-h-[46px] w-full rounded-2xl border border-[#EAE8F5] bg-[#F5F4FC] px-4 text-sm font-medium text-[#1B1B2F] focus:border-[#7E75E6] focus:bg-white focus:outline-none"
                >
                  <option value="PKR">PKR — Pakistani Rupee</option>
                  <option value="USD">USD — US Dollar</option>
                  <option value="GBP">GBP — British Pound</option>
                  <option value="EUR">EUR — Euro</option>
                  <option value="AED">AED — UAE Dirham</option>
                  <option value="SAR">SAR — Saudi Riyal</option>
                </select>
              </label>

              <button
                type="submit"
                disabled={creatingRest || seeding}
                className="min-h-[48px] w-full rounded-full bg-[#7E75E6] text-sm font-bold text-white shadow-soft transition-colors hover:bg-[#6D63D9] disabled:opacity-60"
              >
                {creatingRest ? 'Creating Workspace...' : 'Create My Restaurant'}
              </button>
            </form>

            <div className="my-5 flex items-center gap-3 text-[11px] font-medium text-[#8A8DA4]">
              <div className="h-px flex-1 bg-[#EAE8F5]" />
              <span>or explore demo data</span>
              <div className="h-px flex-1 bg-[#EAE8F5]" />
            </div>

            <button
              type="button"
              disabled={seeding || creatingRest}
              onClick={resetDemoData}
              className="min-h-[44px] w-full rounded-full bg-[#ECF8EC] text-xs font-bold text-[#1F7A3E] transition-colors hover:bg-[#C8F3B9] disabled:opacity-60"
            >
              {seeding ? 'Setting up The Olive Kitchen...' : 'Initialize The Olive Kitchen Demo'}
            </button>
          </div>
        </div>

        <ToastShelf />
      </div>
    );
  }

  const navigate = (next: AppSection) => {
    setSection(next);
    setMobileDrawer(false);
  };

  const renderSidebarContent = () => (
    <div className="flex h-full flex-col justify-between p-4">
      <div className="space-y-5 overflow-y-auto pr-0.5">
        {/* Brand Block */}
        <div className="px-1 pt-1">
          <div className="flex items-center gap-2.5">
            <div
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl font-display text-sm font-extrabold text-white shadow-soft ${
                isMintSection ? 'bg-[#3FA836]' : 'bg-[#7E75E6]'
              }`}
            >
              AQ
            </div>
            <div className="min-w-0">
              <p className="truncate font-display text-sm font-extrabold tracking-tight text-[#1B1B2F]">
                AiViQo OS
              </p>
              <p className="truncate text-[11px] font-medium text-[#5F627A]">
                {activeRestaurant.name}
              </p>
            </div>
          </div>

          {restaurants.length > 1 && (
            <select
              value={activeRestaurantId || ''}
              onChange={(e) => setActiveRestaurantId(e.target.value)}
              aria-label="Switch restaurant workspace"
              className="mt-3 min-h-[38px] w-full rounded-2xl border border-[#EAE8F5] bg-[#F5F4FC] px-3 text-xs font-semibold text-[#1B1B2F]"
            >
              {restaurants.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Grouped Navigation matching Reference Pastel Active Circles */}
        {(['Operations', 'Growth', 'System'] as const).map((group) => {
          const items = allowedNav.filter((i) => i.group === group);
          if (items.length === 0) return null;
          return (
            <div key={group} className="space-y-1">
              <p className="px-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-[#8A8DA4]">
                {group}
              </p>
              {items.map((item) => {
                const Icon = item.icon;
                const active = section === item.id;
                const activeIsMint = MINT_SECTIONS.includes(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigate(item.id)}
                    className={`group flex min-h-[42px] w-full items-center justify-between gap-2 rounded-full px-2 text-xs font-semibold transition-all whitespace-nowrap ${
                      active
                        ? activeIsMint
                          ? 'bg-[#ECF8EC] text-[#1F7A3E]'
                          : 'bg-[#EAE7FD] text-[#4E46C6]'
                        : 'text-[#5F627A] hover:bg-[#F5F4FC] hover:text-[#1B1B2F]'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 truncate">
                      <span
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors ${
                          active
                            ? activeIsMint
                              ? 'bg-[#C8F3B9] text-[#1F7A3E]'
                              : 'bg-[#CFC9FC] text-[#4E46C6]'
                            : 'bg-transparent text-[#5F627A] group-hover:bg-white'
                        }`}
                      >
                        <Icon className="h-4 w-4" />
                      </span>
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.id === 'kitchen' && pendingKitchenCount > 0 && (
                      <span className="mr-1.5 inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#FEF0E3] px-1.5 font-mono text-[10px] font-bold text-[#C25713] tabular-nums">
                        {pendingKitchenCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          );
        })}
      </div>

      {/* Bottom Profile + Sign Out */}
      <div className="mt-4 space-y-2 border-t border-[#F0EFF9] pt-3">
        <button
          type="button"
          onClick={() => setLanguage(language === 'en' ? 'ur' : 'en')}
          className="flex min-h-[36px] w-full items-center justify-center rounded-full bg-[#F5F4FC] text-[11px] font-bold text-[#1B1B2F] transition-colors hover:bg-[#DCD8FC]"
        >
          {language === 'en' ? 'Switch to اردو (UR)' : 'Switch to English'}
        </button>

        <div className="flex items-center justify-between gap-2 rounded-2xl bg-[#F5F4FC] p-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#DCD8FC] font-display text-xs font-extrabold text-[#4E46C6]">
              {getInitials(profile?.displayName || firebaseUser.displayName || firebaseUser.email)}
            </div>
            <div className="min-w-0">
              <p className="truncate text-xs font-bold text-[#1B1B2F]">
                {profile?.displayName || firebaseUser.displayName || 'User'}
              </p>
              <p className="truncate text-[10px] font-medium text-[#5F627A]">
                {getRoleLabel(activeRole)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={logout}
            title="Sign out"
            aria-label="Sign out"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white text-[#5F627A] shadow-xs transition-colors hover:bg-[#FAEBF2] hover:text-[#B42318]"
          >
            <LogOut className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );

  // Mobile floating dock quick items (mirrors reference bottom pill bar)
  const dockQuickItems: { id: AppSection; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'dashboard', label: 'Home', icon: LayoutDashboard },
    { id: 'orders', label: 'Orders', icon: ShoppingBag },
    { id: 'menu', label: 'Menu', icon: BookOpen },
    { id: 'kitchen', label: 'Kitchen', icon: ChefHat },
  ];

  return (
    <div className="min-h-screen bg-[#ECEBFF] flex lg:gap-4 lg:p-4">
      {/* Desktop Floating Rounded White Navigation Rail */}
      <aside className="hidden lg:block w-[252px] shrink-0 rounded-[28px] bg-white shadow-soft sticky top-4 h-[calc(100vh-2rem)] overflow-hidden">
        {renderSidebarContent()}
      </aside>

      {/* Mobile / Tablet Slide Drawer */}
      {mobileDrawer && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="h-full w-72 max-w-[82vw] rounded-r-[28px] bg-white shadow-2xl">
            {renderSidebarContent()}
          </div>
          <div className="flex-1 bg-[#1B1B2F]/40 backdrop-blur-[2px]" onClick={() => setMobileDrawer(false)} />
        </div>
      )}

      {/* Main Content Workspace with Context-Aware Pastel Top Band */}
      <div className="flex-1 min-w-0 flex flex-col lg:rounded-[32px] lg:overflow-hidden lg:bg-[#F5F4FC] lg:shadow-soft">
        {/* Pastel Header Band: Lavender (#DCD8FC) on Dashboard/Ops, Mint (#C8F3B9) on Menu/POS/QR */}
        <header
          className={`sticky top-0 z-30 transition-colors duration-300 ${
            isMintSection ? 'bg-[#C8F3B9]' : 'bg-[#DCD8FC]'
          }`}
        >
          <div className="mx-auto flex h-16 max-w-[1320px] items-center justify-between gap-2 px-4 sm:h-[74px] sm:px-6">
            {/* Left: Drawer Trigger / Avatar / Title */}
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setMobileDrawer(true)}
                aria-label="Open navigation menu"
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#1B1B2F] lg:hidden ${
                  isMintSection ? 'bg-[#B0E69E]' : 'bg-[#CCC6FC]'
                }`}
              >
                <Menu className="h-4 w-4" />
              </button>

              <div className="hidden sm:flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white font-display text-xs font-extrabold text-[#1B1B2F] shadow-xs">
                {getInitials(profile?.displayName || firebaseUser.displayName || activeRestaurant.name)}
              </div>

              <div className="min-w-0">
                <p className="truncate font-display text-base font-extrabold text-[#1B1B2F] sm:text-lg">
                  {sectionMeta?.label || activeRestaurant.name}
                </p>
                <p className="hidden sm:block truncate text-[11px] font-medium text-[#3F435E]">
                  {activeRestaurant.name} · {activeRestaurant.currency}
                </p>
              </div>
            </div>

            {/* Center: Interactive Date Stepper matching Left Reference Screen (< 📅 Today, 18 Apr >) */}
            <div
              className={`hidden md:flex items-center gap-1 rounded-full px-1.5 py-1 ${
                isMintSection ? 'bg-[#B0E69E]/75' : 'bg-[#CCC6FC]/75'
              }`}
            >
              <button
                type="button"
                onClick={() => setSelectedDateIso((prev) => shiftIsoDate(prev, -1))}
                aria-label="Previous day"
                className="flex h-8 w-8 items-center justify-center rounded-full text-[#1B1B2F] transition-colors hover:bg-white/70"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setSelectedDateIso(toLocalIso(new Date()))}
                title="Jump to today"
                className="inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-bold text-[#1B1B2F] transition-colors hover:bg-white/70 whitespace-nowrap"
              >
                <CalendarDays className="h-3.5 w-3.5" />
                {formatStepperLabel(selectedDateIso)}
              </button>
              <button
                type="button"
                onClick={() => setSelectedDateIso((prev) => shiftIsoDate(prev, 1))}
                aria-label="Next day"
                className="flex h-8 w-8 items-center justify-center rounded-full text-[#1B1B2F] transition-colors hover:bg-white/70"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            {/* Right: Soft Tinted Circular Action Buttons matching Reference */}
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => navigate('pos')}
                title="Quick Point of Sale"
                aria-label="Open Point of Sale"
                className={`hidden sm:flex h-10 w-10 items-center justify-center rounded-full text-[#1B1B2F] transition-colors hover:bg-white ${
                  isMintSection ? 'bg-[#B0E69E]' : 'bg-[#CCC6FC]'
                }`}
              >
                <Search className="h-4 w-4" />
              </button>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setNotifOpen((v) => !v)}
                  title="Notifications"
                  aria-label="Open Notifications"
                  className={`relative flex h-10 w-10 items-center justify-center rounded-full text-[#1B1B2F] transition-colors hover:bg-white ${
                    isMintSection ? 'bg-[#B0E69E]' : 'bg-[#CCC6FC]'
                  }`}
                >
                  <Bell className="h-4 w-4" />
                  {bellBadgeCount > 0 && (
                    <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#EE6C9C] px-1 font-mono text-[9px] font-bold text-white ring-2 ring-white tabular-nums">
                      {bellBadgeCount}
                    </span>
                  )}
                </button>

                {notifOpen && (
                  <>
                    <div className="fixed inset-0 z-40" onClick={() => setNotifOpen(false)} />
                    <div className="absolute right-0 top-12 z-50 w-80 max-w-[calc(100vw-2rem)] rounded-3xl border border-[#EAE9F4] bg-white p-3 shadow-dock">
                      <div className="flex items-center justify-between px-2 pb-2 border-b border-[#F2F1FA]">
                        <p className="font-display text-xs font-extrabold text-[#1B1B2F]">Notifications</p>
                        {myUnreadNotifications.length > 0 && activeRestaurant && (
                          <button
                            type="button"
                            onClick={() => markAllNotificationsRead(activeRestaurant.id, myUnreadNotifications)}
                            className="text-[10px] font-bold text-[#4E46C6] hover:underline"
                          >
                            Mark all read
                          </button>
                        )}
                      </div>
                      <div className="mt-2 max-h-72 space-y-1.5 overflow-y-auto">
                        {notifications.length === 0 ? (
                          <div className="px-3 py-5 text-center text-xs text-[#5F627A]">
                            <p>No alerts yet.</p>
                            {activeRole !== 'delivery' && pendingKitchenCount > 0 && (
                              <button
                                type="button"
                                onClick={() => {
                                  setNotifOpen(false);
                                  navigate('kitchen');
                                }}
                                className="mt-2 inline-flex rounded-xl bg-[#EAE7FD] px-3 py-1.5 text-[11px] font-bold text-[#4E46C6]"
                              >
                                Open Kitchen Queue ({pendingKitchenCount})
                              </button>
                            )}
                          </div>
                        ) : (
                          notifications.slice(0, 12).map((n) => (
                            <button
                              key={n.id}
                              type="button"
                              onClick={() => {
                                setNotifOpen(false);
                                if (activeRestaurant && !n.read) {
                                  markNotificationRead(activeRestaurant.id, n.id);
                                }
                                setFocusedOrderId(n.orderId);
                                navigate(activeRole === 'delivery' || n.type.startsWith('delivery_') ? 'delivery' : 'orders');
                              }}
                              className={`w-full rounded-2xl p-2.5 text-left transition-colors ${
                                n.read ? 'bg-white hover:bg-[#FAF9FE]' : 'bg-[#EAE7FD]/70 hover:bg-[#EAE7FD]'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <p className="text-xs font-bold text-[#1B1B2F]">{n.title}</p>
                                <span className="shrink-0 text-[10px] text-[#5F627A] tabular-nums">
                                  {formatTime(n.createdAtIso)}
                                </span>
                              </div>
                              <p className="mt-0.5 text-[11px] text-[#5F627A] line-clamp-2">{n.message}</p>
                            </button>
                          ))
                        )}
                      </div>
                    </div>
                  </>
                )}
              </div>

              <button
                type="button"
                onClick={() => openPublicMenu(activeRestaurant.slug)}
                title="Open Public QR Menu"
                aria-label="Open Public QR Menu"
                className={`flex h-10 w-10 items-center justify-center rounded-full text-[#1B1B2F] transition-colors hover:bg-white ${
                  isMintSection ? 'bg-[#B0E69E]' : 'bg-[#CCC6FC]'
                }`}
              >
                <Bookmark className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={() => setLanguage(language === 'en' ? 'ur' : 'en')}
                className="hidden xl:inline-flex h-10 items-center rounded-full bg-white px-3.5 text-[11px] font-bold text-[#1B1B2F] shadow-xs transition-colors hover:bg-[#F5F4FC] whitespace-nowrap"
              >
                {language === 'en' ? 'EN / اردو' : 'اردو Active'}
              </button>

              <button
                type="button"
                onClick={logout}
                title="Sign out"
                aria-label="Sign out"
                className="flex h-10 w-10 items-center justify-center rounded-full bg-white/85 text-[#1B1B2F] transition-colors hover:bg-[#FAEBF2] hover:text-[#B42318] lg:hidden"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Mobile compact date stepper strip */}
          <div className="flex items-center justify-center pb-3 md:hidden">
            <div
              className={`flex items-center gap-1 rounded-full px-1 py-0.5 ${
                isMintSection ? 'bg-[#B0E69E]/80' : 'bg-[#CCC6FC]/80'
              }`}
            >
              <button
                type="button"
                onClick={() => setSelectedDateIso((prev) => shiftIsoDate(prev, -1))}
                aria-label="Previous day"
                className="flex h-7 w-7 items-center justify-center rounded-full text-[#1B1B2F]"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setSelectedDateIso(toLocalIso(new Date()))}
                className="inline-flex h-7 items-center gap-1.5 px-2.5 text-[11px] font-bold text-[#1B1B2F] whitespace-nowrap"
              >
                <CalendarDays className="h-3.5 w-3.5" />
                {formatStepperLabel(selectedDateIso)}
              </button>
              <button
                type="button"
                onClick={() => setSelectedDateIso((prev) => shiftIsoDate(prev, 1))}
                aria-label="Next day"
                className="flex h-7 w-7 items-center justify-center rounded-full text-[#1B1B2F]"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </header>

        {/* Non-blocking Email Verification Banner */}
        {needsEmailVerify && (
          <div className="bg-[#FEF0E3] px-4 py-2.5 sm:px-6">
            <div className="mx-auto flex max-w-[1320px] flex-wrap items-center justify-between gap-2 text-xs text-[#7D3A08]">
              <div className="flex items-center gap-2 font-medium">
                <MailWarning className="h-4 w-4 shrink-0 text-[#E87A2A]" />
                <span>
                  Please verify <strong className="font-bold">{firebaseUser.email}</strong> to secure your account and unlock full admin controls.
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={resendingVerify}
                  onClick={handleResendVerify}
                  className="rounded-full bg-white px-3 py-1 text-[11px] font-bold text-[#7D3A08] shadow-xs hover:bg-[#FDEED4] disabled:opacity-60"
                >
                  {resendingVerify ? 'Sending...' : 'Resend email'}
                </button>
                <button
                  type="button"
                  disabled={checkingVerify}
                  onClick={handleRefreshVerify}
                  className="inline-flex items-center gap-1 rounded-full bg-[#E87A2A] px-3 py-1 text-[11px] font-bold text-white hover:bg-[#CC661E] disabled:opacity-60"
                >
                  <RefreshCw className={`h-3 w-3 ${checkingVerify ? 'animate-spin' : ''}`} />
                  I&apos;ve verified
                </button>
                <button
                  type="button"
                  onClick={() => setVerifyBannerDismissed(true)}
                  aria-label="Dismiss reminder"
                  className="rounded-full p-1 hover:bg-black/5"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Seamless Pastel Continuation behind top section edge */}
        <main
          className={`relative flex-1 transition-colors duration-300 ${
            isMintSection
              ? 'bg-gradient-to-b from-[#C8F3B9] via-[#C8F3B9] via-[84px] to-[#F5F4FC] to-[160px]'
              : 'bg-gradient-to-b from-[#DCD8FC] via-[#DCD8FC] via-[84px] to-[#F5F4FC] to-[160px]'
          }`}
        >
          <div
            key={section}
            className="animate-page-in mx-auto max-w-[1320px] px-4 pb-28 pt-2 sm:px-6 lg:pb-10"
          >
            <Suspense fallback={<SectionFallback />}>
              {section === 'dashboard' && <DashboardView onNavigate={navigate} selectedDateIso={selectedDateIso} />}
              {section === 'pos' && <PosView />}
              {section === 'orders' && <OrdersView />}
              {section === 'kitchen' && <KitchenView />}
              {section === 'delivery' && <DeliveryView />}
              {section === 'menu' && <MenuManagementView />}
              {section === 'qr_menu' && <QrManagerView onOpenPublicMenu={openPublicMenu} />}
              {section === 'inventory' && <InventoryView />}
              {section === 'expenses' && <ExpensesView />}
              {section === 'reports' && <ReportsView />}
              {section === 'reservations' && <ReservationsView />}
              {section === 'customers' && <CustomersView />}
              {section === 'loyalty' && <LoyaltyView />}
              {section === 'staff' && <StaffView />}
              {section === 'settings' && <SettingsView />}
              {section === 'super_admin' && <SuperAdminView />}
            </Suspense>
          </div>
        </main>
      </div>

      {/* Floating Pure-White Bottom Navigation Pill Dock (Mobile/Tablet) */}
      {(() => {
        const canAccessPos = allowedNav.some((n) => n.id === 'pos');
        const visibleDockLeft = dockQuickItems.slice(0, 2).filter((item) => allowedNav.some((n) => n.id === item.id));
        const visibleDockRight = dockQuickItems.slice(2, 4).filter((item) => allowedNav.some((n) => n.id === item.id));
        if (!canAccessPos && visibleDockLeft.length + visibleDockRight.length === 0) {
          return null;
        }
        return (
          <div className="pointer-events-none fixed bottom-4 inset-x-0 z-40 flex justify-center px-4 lg:hidden">
            <nav className="pointer-events-auto flex h-[64px] w-full max-w-[390px] items-center justify-around rounded-full bg-white px-2 shadow-dock">
              {visibleDockLeft.map((item) => {
                const Icon = item.icon;
                const active = section === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigate(item.id)}
                    aria-label={item.label}
                    className={`flex h-11 w-11 items-center justify-center rounded-full transition-all ${
                      active
                        ? isMintSection
                          ? 'bg-[#C8F3B9] text-[#1F7A3E]'
                          : 'bg-[#CFC9FC] text-[#4E46C6]'
                        : 'text-[#1B1B2F] hover:bg-[#F5F4FC]'
                    }`}
                  >
                    <Icon className="h-5 w-5" />
                  </button>
                );
              })}

              {/* Iconic Elevated Rose-Pink '+' FAB (only for roles with POS access) */}
              {canAccessPos && (
                <button
                  type="button"
                  onClick={() => navigate('pos')}
                  aria-label="New Order (Point of Sale)"
                  className="-mt-7 flex h-[58px] w-[58px] shrink-0 items-center justify-center rounded-full bg-[#EE6C9C] text-white shadow-dock ring-4 ring-white transition-transform active:scale-95 hover:bg-[#E1588B]"
                >
                  <Plus className="h-7 w-7 stroke-[2.2]" />
                </button>
              )}

              {visibleDockRight.map((item) => {
                const Icon = item.icon;
                const active = section === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigate(item.id)}
                    aria-label={item.label}
                    className={`relative flex h-11 w-11 items-center justify-center rounded-full transition-all ${
                      active
                        ? isMintSection
                          ? 'bg-[#C8F3B9] text-[#1F7A3E]'
                          : 'bg-[#CFC9FC] text-[#4E46C6]'
                        : 'text-[#1B1B2F] hover:bg-[#F5F4FC]'
                    }`}
                  >
                    <Icon className="h-5 w-5" />
                    {item.id === 'kitchen' && pendingKitchenCount > 0 && (
                      <span className="absolute right-1.5 top-1.5 h-2.5 w-2.5 rounded-full bg-[#E87A2A] ring-2 ring-white" />
                    )}
                  </button>
                );
              })}
            </nav>
          </div>
        );
      })()}

      <ToastShelf />
      {showSplash && <BrandSplash fading={splashFading} label="Welcome to AiViQo" />}
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <MainShell />
      </AppProvider>
    </ErrorBoundary>
  );
}
