import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../lib/firebase';
import { DEMO_RESTAURANT_ID, seedOliveKitchenDemo } from '../lib/demoSeed';
import { createNewRestaurantTenant } from '../lib/restaurantService';
import type {
  AppNotification,
  AuditLog,
  Customer,
  DiningTable,
  Expense,
  Ingredient,
  LoyaltyTransaction,
  MenuCategory,
  MenuProduct,
  Order,
  Reservation,
  Restaurant,
  RestaurantMember,
  StaffInvitation,
  StockMovement,
  UserProfile,
  UserRole,
} from '../types/restaurant';

export interface ToastMsg {
  id: string;
  tone: 'success' | 'error' | 'info';
  text: string;
}

interface AppContextValue {
  authReady: boolean;
  firebaseUser: User | null;
  profile: UserProfile | null;
  activeRole: UserRole;
  isSuperAdmin: boolean;
  restaurants: Restaurant[];
  activeRestaurantId: string | null;
  activeRestaurant: Restaurant | null;
  setActiveRestaurantId: (id: string) => void;
  language: 'en' | 'ur';
  setLanguage: (l: 'en' | 'ur') => void;

  // Live synced data for active restaurant
  categories: MenuCategory[];
  products: MenuProduct[];
  tables: DiningTable[];
  orders: Order[];
  ingredients: Ingredient[];
  stockMovements: StockMovement[];
  expenses: Expense[];
  reservations: Reservation[];
  customers: Customer[];
  loyaltyTransactions: LoyaltyTransaction[];
  members: RestaurantMember[];
  invitations: StaffInvitation[];
  auditLogs: AuditLog[];
  notifications: AppNotification[];
  focusedOrderId: string | null;
  setFocusedOrderId: (id: string | null) => void;
  notificationPermission: NotificationPermission | 'unsupported';
  requestNotificationPermission: () => Promise<NotificationPermission | 'unsupported'>;
  dataLoading: boolean;
  seeding: boolean;

  // Auth & workspace actions
  signInEmail: (email: string, password: string) => Promise<void>;
  registerEmail: (name: string, email: string, password: string, restaurantName?: string) => Promise<void>;
  sendResetPassword: (email: string) => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  signInGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  resetDemoData: () => Promise<void>;
  createFirstRestaurant: (name: string, currency?: string) => Promise<void>;
  refreshRestaurants: () => Promise<void>;
  toast: (text: string, tone?: ToastMsg['tone']) => void;
  toasts: ToastMsg[];
  dismissToast: (id: string) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export const SUPER_ADMIN_EMAIL = 'predatorgamer451@gmail.com';

export function mapAuthErrorMessage(err: unknown): string {
  const code = (err as { code?: string })?.code || '';
  switch (code) {
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/user-disabled':
      return 'This account has been disabled. Contact support.';
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'Incorrect email or password. Please try again.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Try signing in instead.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters long.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment and try again.';
    case 'auth/operation-not-allowed':
      return 'Email/Password sign-in is not yet enabled in Firebase Console (Authentication → Sign-in method → Email/Password). Enable it for project launchsite-e4971 and retry.';
    case 'auth/network-request-failed':
      return 'Network error. Please check your connection and try again.';
    case 'auth/popup-closed-by-user':
      return 'Sign-in window was closed before completing.';
    default:
      return err instanceof Error ? err.message : 'Authentication failed. Please try again.';
  }
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [tokenEmailVerified, setTokenEmailVerified] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [activeRestaurantId, setActiveRestaurantId] = useState<string | null>(null);
  const [language, setLanguage] = useState<'en' | 'ur'>('en');

  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [products, setProducts] = useState<MenuProduct[]>([]);
  const [tables, setTables] = useState<DiningTable[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [ingredients, setIngredients] = useState<Ingredient[]>([]);
  const [stockMovements, setStockMovements] = useState<StockMovement[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loyaltyTransactions, setLoyaltyTransactions] = useState<LoyaltyTransaction[]>([]);
  const [members, setMembers] = useState<RestaurantMember[]>([]);
  const [invitations, setInvitations] = useState<StaffInvitation[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [focusedOrderId, setFocusedOrderId] = useState<string | null>(null);
  const [notificationPermission, setNotificationPermission] = useState<NotificationPermission | 'unsupported'>(() =>
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported'
  );
  const seenNotifIdsRef = useRef<Set<string>>(new Set());
  const notifBootstrappedRef = useRef<boolean>(false);
  const [memberRoleOverride, setMemberRoleOverride] = useState<UserRole | null>(null);
  const [dataLoading, setDataLoading] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [toasts, setToasts] = useState<ToastMsg[]>([]);

  const toast = useCallback((text: string, tone: ToastMsg['tone'] = 'info') => {
    const id = Math.random().toString(36).slice(2, 9);
    setToasts((prev) => [...prev.slice(-3), { id, tone, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const requestNotificationPermission = useCallback(async (): Promise<NotificationPermission | 'unsupported'> => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setNotificationPermission('unsupported');
      return 'unsupported';
    }
    try {
      const result = await Notification.requestPermission();
      setNotificationPermission(result);
      return result;
    } catch {
      return Notification.permission;
    }
  }, []);

  const isSuperAdmin =
    !!firebaseUser &&
    tokenEmailVerified &&
    firebaseUser.email?.toLowerCase() === SUPER_ADMIN_EMAIL.toLowerCase();

  const refreshRestaurants = useCallback(async () => {
    if (!firebaseUser) return;
    try {
      let tokenResult = await firebaseUser.getIdTokenResult();
      if (firebaseUser.emailVerified && !tokenResult.claims.email_verified) {
        tokenResult = await firebaseUser.getIdTokenResult(true);
      }
      const verifiedClaim = Boolean(tokenResult.claims.email_verified);
      setTokenEmailVerified(verifiedClaim);
      const superVerified =
        verifiedClaim &&
        firebaseUser.email?.toLowerCase() === SUPER_ADMIN_EMAIL.toLowerCase();
      let snap;
      if (superVerified) {
        try {
          snap = await getDocs(query(collection(db, 'restaurants'), limit(30)));
        } catch {
          snap = await getDocs(
            query(collection(db, 'restaurants'), where('ownerUid', '==', firebaseUser.uid), limit(20))
          );
        }
      } else {
        snap = await getDocs(
          query(collection(db, 'restaurants'), where('ownerUid', '==', firebaseUser.uid), limit(20))
        );
      }
      const list = snap.docs.map((d) => d.data() as Restaurant);
      // Also check invited restaurant membership stored on /users/{uid}.restaurantId
      const uSnap = await getDoc(doc(db, 'users', firebaseUser.uid));
      const linkedRid = uSnap.exists() ? (uSnap.data() as UserProfile).restaurantId : undefined;
      if (linkedRid && !list.some((r) => r.id === linkedRid)) {
        try {
          const mSnap = await getDoc(doc(db, 'restaurants', linkedRid, 'members', firebaseUser.uid));
          if (mSnap.exists() && (mSnap.data() as RestaurantMember).status === 'active') {
            const rDoc = await getDoc(doc(db, 'restaurants', linkedRid));
            if (rDoc.exists()) {
              list.push(rDoc.data() as Restaurant);
            }
          }
        } catch {
          // non-member or inaccessible
        }
      }
      setRestaurants(list);
      if (list.length > 0 && (!activeRestaurantId || !list.some((r) => r.id === activeRestaurantId))) {
        setActiveRestaurantId(list[0].id);
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'restaurants');
    }
  }, [firebaseUser, activeRestaurantId]);

  // Auth listener & profile hydration
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (!user) {
        setTokenEmailVerified(false);
        setProfile(null);
        setRestaurants([]);
        setActiveRestaurantId(null);
        setAuthReady(true);
        return;
      }
      try {
        // Ensure superVerified matches the server-side JWT email_verified claim
        let tokenResult = await user.getIdTokenResult();
        if (user.emailVerified && !tokenResult.claims.email_verified) {
          tokenResult = await user.getIdTokenResult(true);
        }
        const verifiedClaim = Boolean(tokenResult.claims.email_verified);
        setTokenEmailVerified(verifiedClaim);
        const superVerified =
          verifiedClaim &&
          user.email?.toLowerCase() === SUPER_ADMIN_EMAIL.toLowerCase();

        const uRef = doc(db, 'users', user.uid);
        const uSnap = await getDoc(uRef);

        if (uSnap.exists()) {
          setProfile(uSnap.data() as UserProfile);
        } else {
          const newProfile: UserProfile = {
            uid: user.uid,
            email: user.email || '',
            displayName: user.displayName || user.email?.split('@')[0] || 'Restaurant Owner',
            role: superVerified ? 'super_admin' : 'owner',
            status: 'active',
            restaurantId: superVerified ? DEMO_RESTAURANT_ID : '',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          await setDoc(uRef, newProfile);
          setProfile(newProfile);
        }

        // Load accessible restaurants (with ownerUid fallback if token claims are stale)
        let rSnap;
        if (superVerified) {
          try {
            rSnap = await getDocs(query(collection(db, 'restaurants'), limit(30)));
          } catch (listErr) {
            console.warn('Super-admin restaurant list fell back to owner query:', listErr);
            rSnap = await getDocs(
              query(collection(db, 'restaurants'), where('ownerUid', '==', user.uid), limit(20))
            );
          }
        } else {
          rSnap = await getDocs(
            query(collection(db, 'restaurants'), where('ownerUid', '==', user.uid), limit(20))
          );
        }
        const list = rSnap.docs.map((d) => d.data() as Restaurant);

        // Also check invited restaurant membership linked on user profile
        const hydratedProfile = uSnap.exists() ? (uSnap.data() as UserProfile) : null;
        const linkedRid = hydratedProfile?.restaurantId;
        if (linkedRid && !list.some((r) => r.id === linkedRid)) {
          try {
            const mSnap = await getDoc(doc(db, 'restaurants', linkedRid, 'members', user.uid));
            if (mSnap.exists() && (mSnap.data() as RestaurantMember).status === 'active') {
              const rDoc = await getDoc(doc(db, 'restaurants', linkedRid));
              if (rDoc.exists()) {
                list.push(rDoc.data() as Restaurant);
              }
            }
          } catch {
            // ignore if not a member
          }
        }

        if (list.length === 0 && superVerified) {
          setSeeding(true);
          try {
            await seedOliveKitchenDemo(
              user.uid,
              user.email || SUPER_ADMIN_EMAIL,
              user.displayName || 'Ayesha Malik'
            );
            const seededSnap = await getDocs(query(collection(db, 'restaurants'), limit(30)));
            const seededList = seededSnap.docs.map((d) => d.data() as Restaurant);
            setRestaurants(seededList);
            setActiveRestaurantId(DEMO_RESTAURANT_ID);
            toast('The Olive Kitchen workspace is ready.', 'success');
          } finally {
            setSeeding(false);
          }
        } else {
          setRestaurants(list);
          if (list.length > 0) setActiveRestaurantId(list[0].id);
        }
      } catch (err) {
        console.error('Auth hydration error:', err);
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('offline') || msg.includes('not found') || msg.includes('NOT_FOUND')) {
          toast(
            'Firestore database "(default)" was not found in project launchsite-e4971. Create it in Firebase Console → Build → Firestore Database.',
            'error'
          );
        } else {
          toast('Could not load workspace data. Please retry.', 'error');
        }
      } finally {
        setAuthReady(true);
      }
    });
    return unsub;
  }, [toast]);

  // Live Firestore subscriptions for the active restaurant (bounded limits & delivery rider isolation!)
  useEffect(() => {
    if (!authReady || !firebaseUser || !activeRestaurantId) return;
    let cancelled = false;
    setDataLoading(true);
    const rid = activeRestaurantId;
    const unsubs: (() => void)[] = [];

    const setupListeners = async () => {
      let resolvedRole: UserRole = isSuperAdmin ? 'super_admin' : profile?.role || 'owner';
      if (!isSuperAdmin) {
        try {
          const mSnap = await getDoc(doc(db, 'restaurants', rid, 'members', firebaseUser.uid));
          if (mSnap.exists()) {
            resolvedRole = (mSnap.data() as RestaurantMember).role;
          }
        } catch {
          // fallback to profile role
        }
      }
      if (cancelled) return;
      setMemberRoleOverride(resolvedRole);

      const sub = <T,>(
        subName: string,
        maxDocs: number,
        setter: React.Dispatch<React.SetStateAction<T[]>>,
        onReady?: () => void
      ) => {
        const path = `restaurants/${rid}/${subName}`;
        const q = query(collection(db, path), where('restaurantId', '==', rid), limit(maxDocs));
        const u = onSnapshot(
          q,
          (snap) => {
            setter(snap.docs.map((d) => d.data() as T));
            if (onReady) onReady();
          },
          (err) => {
            console.warn(`Listener skipped on ${path}:`, err.message);
            if (onReady) onReady();
          }
        );
        unsubs.push(u);
      };

      // Orders query scopes delivery riders strictly to their own assigned deliveries
      const ordersQuery =
        resolvedRole === 'delivery'
          ? query(
              collection(db, `restaurants/${rid}/orders`),
              where('restaurantId', '==', rid),
              where('deliveryStaffUid', '==', firebaseUser.uid),
              limit(100)
            )
          : query(
              collection(db, `restaurants/${rid}/orders`),
              where('restaurantId', '==', rid),
              limit(150)
            );
      unsubs.push(
        onSnapshot(
          ordersQuery,
          (snap) => {
            setOrders(snap.docs.map((d) => d.data() as Order));
            setDataLoading(false);
          },
          (err) => {
            console.warn(`Listener skipped on restaurants/${rid}/orders:`, err.message);
            setDataLoading(false);
          }
        )
      );

      sub<MenuCategory>('categories', 40, setCategories);
      sub<MenuProduct>('products', 120, setProducts);
      sub<DiningTable>('tables', 60, setTables);
      sub<RestaurantMember>('members', 50, setMembers);

      if (resolvedRole !== 'delivery') {
        sub<Ingredient>('ingredients', 100, setIngredients);
        sub<StockMovement>('stockMovements', 120, setStockMovements);
        sub<Reservation>('reservations', 100, setReservations);
        sub<Customer>('customers', 120, setCustomers);
        sub<LoyaltyTransaction>('loyaltyTransactions', 120, setLoyaltyTransactions);
      }

      if (resolvedRole === 'super_admin' || resolvedRole === 'owner' || resolvedRole === 'manager') {
        sub<Expense>('expenses', 100, setExpenses);
        sub<AuditLog>('auditLogs', 60, setAuditLogs);
        unsubs.push(
          onSnapshot(
            query(collection(db, 'staff_invitations'), where('restaurantId', '==', rid), limit(50)),
            (snap) => setInvitations(snap.docs.map((d) => d.data() as StaffInvitation)),
            (err) => console.warn('Invitations listener skipped:', err.message)
          )
        );
      } else {
        setInvitations([]);
      }

      // Real-time notifications (managers see all restaurant notifications; riders/staff see strictly their own)
      notifBootstrappedRef.current = false;
      seenNotifIdsRef.current = new Set();
      const notifQuery =
        resolvedRole === 'super_admin' || resolvedRole === 'owner' || resolvedRole === 'manager'
          ? query(collection(db, `restaurants/${rid}/notifications`), where('restaurantId', '==', rid), limit(60))
          : query(
              collection(db, `restaurants/${rid}/notifications`),
              where('restaurantId', '==', rid),
              where('recipientUid', '==', firebaseUser.uid),
              limit(60)
            );
      unsubs.push(
        onSnapshot(
          notifQuery,
          (snap) => {
            const list = snap.docs
              .map((d) => d.data() as AppNotification)
              .sort((a, b) => (b.createdAtIso || '').localeCompare(a.createdAtIso || ''));
            setNotifications(list);

            // Trigger in-app toast & optional browser notification only for brand-new unread notifications after initial load
            if (!notifBootstrappedRef.current) {
              list.forEach((n) => seenNotifIdsRef.current.add(n.id));
              notifBootstrappedRef.current = true;
              return;
            }
            for (const n of list) {
              if (seenNotifIdsRef.current.has(n.id)) continue;
              seenNotifIdsRef.current.add(n.id);
              if (!n.read && n.recipientUid === firebaseUser.uid) {
                toast(`${n.title}: #${n.orderNumber}`, 'info');
                if (
                  typeof window !== 'undefined' &&
                  'Notification' in window &&
                  Notification.permission === 'granted'
                ) {
                  try {
                    const browserNotif = new Notification(n.title, {
                      body: n.message,
                      tag: n.id,
                    });
                    browserNotif.onclick = () => {
                      window.focus();
                      setFocusedOrderId(n.orderId);
                      browserNotif.close();
                    };
                  } catch {
                    // ignore environments restricting Notification constructor
                  }
                }
              }
            }
          },
          (err) => console.warn(`Listener skipped on restaurants/${rid}/notifications:`, err.message)
        )
      );
    };

    setupListeners();

    return () => {
      cancelled = true;
      unsubs.forEach((u) => u());
    };
  }, [authReady, firebaseUser, activeRestaurantId, isSuperAdmin, profile?.role, toast]);

  const signInEmail = useCallback(async (email: string, password: string) => {
    await signInWithEmailAndPassword(auth, email.trim(), password);
    toast('Signed in successfully.', 'success');
  }, [toast]);

  const registerEmail = useCallback(
    async (name: string, email: string, password: string, restaurantName?: string) => {
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      await updateProfile(cred.user, { displayName: name.trim() });
      try {
        await sendEmailVerification(cred.user);
      } catch {
        // non-blocking
      }
      if (restaurantName && restaurantName.trim()) {
        try {
          const rid = await createNewRestaurantTenant({
            name: restaurantName.trim(),
            slug: restaurantName.trim(),
            currency: 'PKR',
            phone: '',
            address: '',
            ownerUid: cred.user.uid,
            ownerEmail: cred.user.email || email.trim(),
            ownerName: name.trim(),
            subscriptionPlan: 'starter',
          });
          setActiveRestaurantId(rid);
        } catch (err) {
          console.warn('Tenant onboarding deferred:', err);
        }
      }
      toast('Account created! Verification email sent.', 'success');
    },
    [toast]
  );

  const sendResetPassword = useCallback(async (email: string) => {
    await sendPasswordResetEmail(auth, email.trim());
    toast('Password reset link sent to your email.', 'success');
  }, [toast]);

  const resendVerificationEmail = useCallback(async () => {
    if (!auth.currentUser) return;
    await sendEmailVerification(auth.currentUser);
    toast('Verification email resent.', 'success');
  }, [toast]);

  const signInGoogle = useCallback(async () => {
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      console.error(err);
      toast(mapAuthErrorMessage(err), 'error');
    }
  }, [toast]);

  const logout = useCallback(async () => {
    try {
      window.sessionStorage.removeItem('aiviqo_booted');
    } catch {
      // ignore storage errors
    }
    await signOut(auth);
    toast('Signed out.', 'info');
  }, [toast]);

  const createFirstRestaurant = useCallback(
    async (name: string, currency = 'PKR') => {
      if (!firebaseUser) return;
      setSeeding(true);
      try {
        const id = await createNewRestaurantTenant({
          name: name.trim(),
          slug: name.trim(),
          currency,
          phone: '',
          address: '',
          ownerUid: firebaseUser.uid,
          ownerEmail: firebaseUser.email || '',
          ownerName: profile?.displayName || firebaseUser.displayName || 'Owner',
          subscriptionPlan: 'starter',
        });
        await refreshRestaurants();
        setActiveRestaurantId(id);
        toast(`${name.trim()} workspace created.`, 'success');
      } finally {
        setSeeding(false);
      }
    },
    [firebaseUser, profile, refreshRestaurants, toast]
  );

  const resetDemoData = useCallback(async () => {
    if (!firebaseUser) return;
    setSeeding(true);
    try {
      const targetId =
        activeRestaurantId && (activeRestaurantId === DEMO_RESTAURANT_ID || isSuperAdmin)
          ? DEMO_RESTAURANT_ID
          : activeRestaurantId || DEMO_RESTAURANT_ID;
      const summary = await seedOliveKitchenDemo(
        firebaseUser.uid,
        firebaseUser.email || SUPER_ADMIN_EMAIL,
        profile?.displayName || firebaseUser.displayName || 'Showcase Owner',
        targetId
      );
      await refreshRestaurants();
      setActiveRestaurantId(summary.restaurantId);
      toast(
        `${summary.restaurantName} ready: ${summary.products} items, ${summary.ingredients} ingredients, ${summary.orders} orders, ${summary.customers} customers.`,
        'success'
      );
    } catch (err) {
      console.error(err);
      toast('Failed to populate showcase demo data. Check Firestore permissions and retry.', 'error');
    } finally {
      setSeeding(false);
    }
  }, [firebaseUser, activeRestaurantId, isSuperAdmin, profile, refreshRestaurants, toast]);

  const activeRestaurant = restaurants.find((r) => r.id === activeRestaurantId) || null;
  const activeRole: UserRole = isSuperAdmin
    ? 'super_admin'
    : memberRoleOverride || members.find((m) => m.uid === firebaseUser?.uid)?.role || profile?.role || 'owner';

  return (
    <AppContext.Provider
      value={{
        authReady,
        firebaseUser,
        profile,
        activeRole,
        isSuperAdmin,
        restaurants,
        activeRestaurantId,
        activeRestaurant,
        setActiveRestaurantId,
        language,
        setLanguage,
        categories,
        products,
        tables,
        orders,
        ingredients,
        stockMovements,
        expenses,
        reservations,
        customers,
        loyaltyTransactions,
        members,
        invitations,
        auditLogs,
        notifications,
        focusedOrderId,
        setFocusedOrderId,
        notificationPermission,
        requestNotificationPermission,
        dataLoading,
        seeding,
        signInEmail,
        registerEmail,
        sendResetPassword,
        resendVerificationEmail,
        signInGoogle,
        logout,
        resetDemoData,
        createFirstRestaurant,
        refreshRestaurants,
        toast,
        toasts,
        dismissToast,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
