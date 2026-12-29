export type UserRole = 'super_admin' | 'owner' | 'manager' | 'cashier' | 'kitchen';
export type TenantRole = Exclude<UserRole, 'super_admin'>;
export type AccountStatus = 'active' | 'inactive';
export type RestaurantStatus = 'active' | 'suspended';
export type SubscriptionPlan = 'starter' | 'growth' | 'enterprise';

export type OrderSource = 'pos' | 'qr_menu';
export type OrderType = 'dine_in' | 'takeaway' | 'delivery';
export type PaymentMethod = 'cash' | 'card' | 'easypaisa' | 'jazzcash' | 'bank';
export type PaymentStatus = 'unpaid' | 'paid' | 'refunded';
export type OrderStatus =
  | 'pending'
  | 'confirmed'
  | 'preparing'
  | 'ready'
  | 'out_for_delivery'
  | 'completed'
  | 'cancelled';

export type ExpenseCategory =
  | 'rent'
  | 'electricity'
  | 'gas'
  | 'salaries'
  | 'supplies'
  | 'maintenance'
  | 'marketing'
  | 'other';

export type ReservationStatus =
  | 'pending'
  | 'confirmed'
  | 'seated'
  | 'completed'
  | 'cancelled'
  | 'no_show';

export type StockMovementType =
  | 'opening'
  | 'purchase'
  | 'order_deduction'
  | 'reversal'
  | 'adjustment';

export type LoyaltyTxType = 'earn' | 'redeem' | 'adjust';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  restaurantId?: string;
  status: AccountStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Restaurant {
  id: string;
  name: string;
  slug: string;
  logoUrl?: string;
  coverUrl?: string;
  address?: string;
  phone?: string;
  currency: string;
  timezone?: string;
  taxRate?: number;
  serviceChargeRate?: number;
  onlineOrderingEnabled?: boolean;
  reservationsEnabled?: boolean;
  operatingHours?: string;
  secondaryLanguage?: string;
  subscriptionPlan?: SubscriptionPlan;
  status: RestaurantStatus;
  isDemo?: boolean;
  ownerUid: string;
  loyaltyEarnPer100?: number;
  loyaltyRedeemValue?: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface RestaurantMember {
  uid: string;
  email: string;
  displayName: string;
  role: TenantRole;
  status: AccountStatus;
  restaurantId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MenuCategory {
  id: string;
  restaurantId: string;
  name: string;
  nameUr?: string;
  sortOrder: number;
  active: boolean;
  imageUrl?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ProductVariant {
  id: string;
  name: string;
  priceDelta: number;
}

export interface ProductAddon {
  id: string;
  name: string;
  price: number;
}

export interface RecipeItem {
  ingredientId: string;
  name: string;
  qty: number;
  unit: string;
}

export interface MenuProduct {
  id: string;
  restaurantId: string;
  categoryId: string;
  name: string;
  nameUr?: string;
  description?: string;
  price: number;
  imageUrl?: string;
  available: boolean;
  prepTimeMin?: number;
  servings?: number;
  calories?: number;
  proteinG?: number;
  carbsG?: number;
  fatG?: number;
  variants?: ProductVariant[];
  addons?: ProductAddon[];
  recipe?: RecipeItem[];
  sortOrder: number;
  isDemo?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DiningTable {
  id: string;
  restaurantId: string;
  code: string;
  label: string;
  capacity: number;
  zone?: string;
  status: 'available' | 'occupied' | 'reserved';
  qrSlug: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface OrderItemSnapshot {
  productId: string;
  productName: string;
  productNameUr?: string;
  unitPrice: number;
  qty: number;
  variantName?: string;
  variantDelta?: number;
  addons?: { name: string; price: number }[];
  lineTotal: number;
  notes?: string;
}

export interface OrderHistoryEvent {
  status: OrderStatus;
  at: string;
  actor: string;
  note?: string;
}

export interface Order {
  id: string;
  orderNumber: string;
  restaurantId: string;
  source: OrderSource;
  orderType: OrderType;
  tableId?: string;
  tableCode?: string;
  customerId?: string;
  customerName?: string;
  customerPhone?: string;
  customerAddress?: string;
  items: OrderItemSnapshot[];
  subtotal: number;
  discountAmount?: number;
  discountReason?: string;
  taxRate?: number;
  taxAmount: number;
  total: number;
  paymentMethod?: PaymentMethod;
  paymentStatus: PaymentStatus;
  status: OrderStatus;
  notes?: string;
  inventoryDeducted?: boolean;
  loyaltyPointsAwarded?: boolean;
  loyaltyPointsRedeemed?: number;
  orderedAt: string;
  history?: OrderHistoryEvent[];
  trackingToken?: string;
  createdByUid?: string;
  isDemo?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface OrderTrackingDoc {
  token: string;
  restaurantId: string;
  restaurantName: string;
  restaurantSlug: string;
  restaurantPhone?: string;
  currency: string;
  orderId: string;
  orderNumber: string;
  orderType: OrderType;
  tableCode?: string;
  items: OrderItemSnapshot[];
  subtotal: number;
  discountAmount?: number;
  taxRate?: number;
  taxAmount: number;
  total: number;
  paymentMethod?: PaymentMethod;
  paymentStatus: PaymentStatus;
  status: OrderStatus;
  notes?: string;
  orderedAt: string;
  history?: OrderHistoryEvent[];
  updatedAt?: unknown;
}

export interface GuestOrderSummary {
  token: string;
  orderNumber: string;
  restaurantSlug: string;
  restaurantName: string;
  orderType: OrderType;
  tableCode?: string;
  itemCount: number;
  total: number;
  currency: string;
  orderedAt: string;
  lastKnownStatus: OrderStatus;
}

export interface Ingredient {
  id: string;
  restaurantId: string;
  name: string;
  unit: string;
  currentStock: number;
  lowStockThreshold: number;
  costPerUnit: number;
  supplier?: string;
  isDemo?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface StockMovement {
  id: string;
  restaurantId: string;
  ingredientId: string;
  ingredientName: string;
  type: StockMovementType;
  qtyChange: number;
  unit: string;
  balanceAfter: number;
  referenceOrderId?: string;
  note?: string;
  createdByUid: string;
  createdAt?: unknown;
}

export interface Expense {
  id: string;
  restaurantId: string;
  category: ExpenseCategory;
  amount: number;
  expenseDate: string;
  description: string;
  receiptRef?: string;
  createdByUid: string;
  createdByName?: string;
  isDemo?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Reservation {
  id: string;
  restaurantId: string;
  tableId: string;
  tableCode: string;
  customerName: string;
  customerPhone: string;
  date: string;
  timeSlot: string;
  durationMin?: number;
  partySize: number;
  specialRequests?: string;
  status: ReservationStatus;
  createdByUid?: string;
  isDemo?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Customer {
  id: string;
  restaurantId: string;
  name: string;
  phone: string;
  email?: string;
  notes?: string;
  totalSpent: number;
  ordersCount: number;
  loyaltyPoints: number;
  lastOrderAt?: string;
  isDemo?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface LoyaltyTransaction {
  id: string;
  restaurantId: string;
  customerId: string;
  customerName: string;
  orderId?: string;
  type: LoyaltyTxType;
  points: number;
  balanceAfter: number;
  note?: string;
  createdByUid: string;
  createdAt?: unknown;
}

export interface AuditLog {
  id: string;
  restaurantId: string;
  actorUid: string;
  actorName: string;
  action: string;
  entityType: string;
  entityId?: string;
  summary: string;
  createdAt?: unknown;
}

export interface PublicMenu {
  slug: string;
  restaurantId: string;
  name: string;
  coverUrl?: string;
  address?: string;
  phone?: string;
  currency: string;
  taxRate?: number;
  operatingHours?: string;
  onlineOrderingEnabled: boolean;
  categories: Pick<MenuCategory, 'id' | 'name' | 'nameUr' | 'sortOrder' | 'active' | 'imageUrl'>[];
  products: Pick<
    MenuProduct,
    | 'id'
    | 'categoryId'
    | 'name'
    | 'nameUr'
    | 'description'
    | 'price'
    | 'imageUrl'
    | 'available'
    | 'prepTimeMin'
    | 'servings'
    | 'calories'
    | 'proteinG'
    | 'carbsG'
    | 'fatG'
    | 'variants'
    | 'addons'
    | 'sortOrder'
  >[];
  tables: Pick<DiningTable, 'id' | 'code' | 'label' | 'qrSlug' | 'capacity'>[];
  updatedAt?: unknown;
}

export type AppSection =
  | 'dashboard'
  | 'pos'
  | 'orders'
  | 'kitchen'
  | 'menu'
  | 'qr_menu'
  | 'inventory'
  | 'expenses'
  | 'reports'
  | 'reservations'
  | 'customers'
  | 'loyalty'
  | 'staff'
  | 'settings'
  | 'super_admin';

export const ALLOWED_ORDER_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  pending: ['confirmed', 'preparing', 'cancelled'],
  confirmed: ['preparing', 'ready', 'cancelled'],
  preparing: ['ready', 'cancelled'],
  ready: ['out_for_delivery', 'completed', 'cancelled'],
  out_for_delivery: ['completed', 'cancelled'],
  completed: [],
  cancelled: [],
};
