import {
  collection,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db } from './firebase';
import { daysAgoIso, todayIsoDate } from './utils';
import type { PublicMenu } from '../types/restaurant';

export const DEMO_RESTAURANT_ID = 'the-olive-kitchen';
export const DEMO_RESTAURANT_SLUG = 'the-olive-kitchen';

export const DEMO_IMAGES = {
  cover: '/src/assets/images/olive_kitchen_cover_1798551911792.jpg',
  karahi: '/src/assets/images/dish_chicken_karahi_1798551911267.jpg',
  salmon: '/src/assets/images/dish_herb_salmon_1798551911591.jpg',
  burger: '/src/assets/images/dish_gourmet_burger_1798551911102.jpg',
  carbonara: '/src/assets/images/dish_carbonara_pasta_1798551911513.jpg',
  mintSalad: '/src/assets/images/dish_mint_lemonade_1798551913343.jpg',
};

const CATEGORIES = [
  { id: 'cat-mains', name: 'Signature Mains', nameUr: 'خاص کھانے', sortOrder: 1, imageUrl: DEMO_IMAGES.karahi },
  { id: 'cat-pasta', name: 'Pasta & Seafood', nameUr: 'پاستا اور سی فوڈ', sortOrder: 2, imageUrl: DEMO_IMAGES.carbonara },
  { id: 'cat-burgers', name: 'Craft Burgers', nameUr: 'برگر', sortOrder: 3, imageUrl: DEMO_IMAGES.burger },
  { id: 'cat-drinks', name: 'Drinks & Salads', nameUr: 'مشروبات اور سلاد', sortOrder: 4, imageUrl: DEMO_IMAGES.mintSalad },
];

const INGREDIENTS = [
  { id: 'ing-chicken', name: 'Free-Range Chicken', unit: 'kg', currentStock: 18.5, lowStockThreshold: 6, costPerUnit: 680, supplier: 'K&N Fresh Farms' },
  { id: 'ing-salmon', name: 'Atlantic Salmon Fillet', unit: 'kg', currentStock: 4.2, lowStockThreshold: 5, costPerUnit: 3900, supplier: 'Karachi Cold Chain' },
  { id: 'ing-bun', name: 'Brioche Burger Bun', unit: 'pcs', currentStock: 64, lowStockThreshold: 20, costPerUnit: 55, supplier: 'Crust Bakery Lahore' },
  { id: 'ing-patty', name: 'Aged Beef Patty', unit: 'pcs', currentStock: 14, lowStockThreshold: 18, costPerUnit: 290, supplier: 'Prime Cuts PK' },
  { id: 'ing-cheese', name: 'Aged Cheddar Slice', unit: 'slice', currentStock: 92, lowStockThreshold: 25, costPerUnit: 45, supplier: 'Dairy Pure' },
  { id: 'ing-pasta', name: 'Artisan Spaghetti', unit: 'kg', currentStock: 9.0, lowStockThreshold: 3, costPerUnit: 620, supplier: 'Milano Imports' },
  { id: 'ing-mint', name: 'Fresh Garden Mint', unit: 'bunch', currentStock: 8, lowStockThreshold: 10, costPerUnit: 60, supplier: 'Sabzi Mandi Direct' },
  { id: 'ing-olive-oil', name: 'Extra Virgin Olive Oil', unit: 'ltr', currentStock: 11.5, lowStockThreshold: 3, costPerUnit: 2400, supplier: 'Mediterranean Pantry' },
];

const PRODUCTS = [
  {
    id: 'prod-karahi',
    categoryId: 'cat-mains',
    name: 'Olive Special Chicken Karahi',
    nameUr: 'اولیو اسپیشل چکن کڑاہی',
    description: 'Slow-cooked free-range chicken in charred tomato, cracked black pepper, fresh ginger, and green chilies.',
    price: 2150,
    imageUrl: DEMO_IMAGES.karahi,
    prepTimeMin: 22,
    servings: 2,
    calories: 640,
    proteinG: 48,
    carbsG: 14,
    fatG: 42,
    variants: [
      { id: 'v-half', name: 'Half (500g)', priceDelta: 0 },
      { id: 'v-full', name: 'Full (1kg)', priceDelta: 1750 },
    ],
    addons: [
      { id: 'a-naan', name: 'Garlic Butter Naan', price: 180 },
      { id: 'a-raita', name: 'Mint Zeera Raita', price: 150 },
    ],
    recipe: [
      { ingredientId: 'ing-chicken', name: 'Free-Range Chicken', qty: 0.5, unit: 'kg' },
      { ingredientId: 'ing-olive-oil', name: 'Extra Virgin Olive Oil', qty: 0.06, unit: 'ltr' },
    ],
    sortOrder: 1,
  },
  {
    id: 'prod-salmon',
    categoryId: 'cat-pasta',
    name: 'Salmon with Herb & Garlic',
    nameUr: 'ہرب اور لہسن سالمن',
    description: 'Pan-seared salmon fillet with velvety dill-garlic reduction, charred lemon, and grilled asparagus.',
    price: 2890,
    imageUrl: DEMO_IMAGES.salmon,
    prepTimeMin: 16,
    servings: 1,
    calories: 485,
    proteinG: 42,
    carbsG: 9,
    fatG: 31,
    variants: [
      { id: 'v-std', name: 'Regular Fillet', priceDelta: 0 },
      { id: 'v-lg', name: 'Chef Cut (+80g)', priceDelta: 650 },
    ],
    addons: [
      { id: 'a-mash', name: 'Truffle Potato Mash', price: 380 },
      { id: 'a-greens', name: 'Charred Broccolini', price: 290 },
    ],
    recipe: [
      { ingredientId: 'ing-salmon', name: 'Atlantic Salmon Fillet', qty: 0.22, unit: 'kg' },
      { ingredientId: 'ing-olive-oil', name: 'Extra Virgin Olive Oil', qty: 0.03, unit: 'ltr' },
    ],
    sortOrder: 2,
  },
  {
    id: 'prod-carbonara',
    categoryId: 'cat-pasta',
    name: 'Spaghetti alla Carbonara',
    nameUr: 'اسپیگیٹی کاربونارا',
    description: 'Silky egg yolk and pecorino emulsion tossed with bronze-die spaghetti and freshly cracked Tellicherry pepper.',
    price: 1690,
    imageUrl: DEMO_IMAGES.carbonara,
    prepTimeMin: 12,
    servings: 1,
    calories: 540,
    proteinG: 22,
    carbsG: 62,
    fatG: 23,
    variants: [
      { id: 'v-classic', name: 'Classic', priceDelta: 0 },
      { id: 'v-chicken', name: 'With Grilled Chicken', priceDelta: 350 },
    ],
    addons: [
      { id: 'a-parm', name: 'Extra Shaved Pecorino', price: 220 },
      { id: 'a-bread', name: 'Herb Focaccia Slice', price: 190 },
    ],
    recipe: [
      { ingredientId: 'ing-pasta', name: 'Artisan Spaghetti', qty: 0.14, unit: 'kg' },
      { ingredientId: 'ing-cheese', name: 'Aged Cheddar Slice', qty: 1, unit: 'slice' },
    ],
    sortOrder: 3,
  },
  {
    id: 'prod-burger',
    categoryId: 'cat-burgers',
    name: 'Double Smash Brioche Burger',
    nameUr: 'ڈبل اسمیش برگر',
    description: 'Two seared aged beef patties layered with melted cheddar, caramelized onions, house aioli, and rosemary fries.',
    price: 1450,
    imageUrl: DEMO_IMAGES.burger,
    prepTimeMin: 14,
    servings: 1,
    calories: 720,
    proteinG: 39,
    carbsG: 48,
    fatG: 41,
    variants: [
      { id: 'v-single', name: 'Single Patty', priceDelta: -250 },
      { id: 'v-double', name: 'Double Smash', priceDelta: 0 },
    ],
    addons: [
      { id: 'a-cheese', name: 'Extra Cheddar Slice', price: 140 },
      { id: 'a-jalapeno', name: 'Pickled Jalapeños', price: 90 },
    ],
    recipe: [
      { ingredientId: 'ing-bun', name: 'Brioche Burger Bun', qty: 1, unit: 'pcs' },
      { ingredientId: 'ing-patty', name: 'Aged Beef Patty', qty: 2, unit: 'pcs' },
      { ingredientId: 'ing-cheese', name: 'Aged Cheddar Slice', qty: 2, unit: 'slice' },
    ],
    sortOrder: 4,
  },
  {
    id: 'prod-mint-salad',
    categoryId: 'cat-drinks',
    name: 'Garden Avocado Bowl & Mint Cooler',
    nameUr: 'ایووکاڈو سلاد اور منٹ کولر',
    description: 'Heirloom cherry tomatoes, sliced avocado, crumbled feta, fresh mint lemon drizzle, paired with chilled mint cooler.',
    price: 980,
    imageUrl: DEMO_IMAGES.mintSalad,
    prepTimeMin: 8,
    servings: 1,
    calories: 273,
    proteinG: 9,
    carbsG: 24,
    fatG: 16,
    variants: [
      { id: 'v-combo', name: 'Salad + Mint Cooler', priceDelta: 0 },
      { id: 'v-salad', name: 'Salad Only', priceDelta: -240 },
    ],
    addons: [
      { id: 'a-feta', name: 'Extra Feta Crumble', price: 180 },
      { id: 'a-seeds', name: 'Toasted Pine Nuts', price: 240 },
    ],
    recipe: [
      { ingredientId: 'ing-mint', name: 'Fresh Garden Mint', qty: 1, unit: 'bunch' },
      { ingredientId: 'ing-olive-oil', name: 'Extra Virgin Olive Oil', qty: 0.02, unit: 'ltr' },
    ],
    sortOrder: 5,
  },
  {
    id: 'prod-mint-margarita',
    categoryId: 'cat-drinks',
    name: 'Chilled Mint Margarita',
    nameUr: 'منٹ مارگریٹا',
    description: 'Crushed garden mint, fresh lime juice, black salt rim, and sparkling soda.',
    price: 420,
    imageUrl: DEMO_IMAGES.mintSalad,
    prepTimeMin: 4,
    servings: 1,
    calories: 110,
    proteinG: 1,
    carbsG: 26,
    fatG: 0,
    variants: [
      { id: 'v-reg', name: 'Regular Glass', priceDelta: 0 },
      { id: 'v-pitcher', name: 'Table Pitcher', priceDelta: 980 },
    ],
    addons: [{ id: 'a-ginger', name: 'Fresh Ginger Shot', price: 70 }],
    recipe: [{ ingredientId: 'ing-mint', name: 'Fresh Garden Mint', qty: 0.5, unit: 'bunch' }],
    sortOrder: 6,
  },
];

const TABLES = [
  { id: 'tbl-1', code: 'T-01', label: 'Window Olive Table', capacity: 2, zone: 'Main Hall', status: 'available' as const, qrSlug: 't-01' },
  { id: 'tbl-2', code: 'T-02', label: 'Garden Courtyard 2', capacity: 4, zone: 'Courtyard', status: 'occupied' as const, qrSlug: 't-02' },
  { id: 'tbl-3', code: 'T-03', label: 'Family Booth', capacity: 6, zone: 'Main Hall', status: 'reserved' as const, qrSlug: 't-03' },
  { id: 'tbl-4', code: 'T-04', label: 'Terrace Corner', capacity: 4, zone: 'Terrace', status: 'available' as const, qrSlug: 't-04' },
  { id: 'tbl-5', code: 'T-05', label: 'Chef Counter', capacity: 2, zone: 'Kitchen Bar', status: 'available' as const, qrSlug: 't-05' },
  { id: 'tbl-6', code: 'T-06', label: 'Private Olive Alcove', capacity: 8, zone: 'Private', status: 'available' as const, qrSlug: 't-06' },
];

export async function seedOliveKitchenDemo(ownerUid: string, ownerEmail: string, ownerName: string): Promise<void> {
  const rid = DEMO_RESTAURANT_ID;
  const now = serverTimestamp();

  // Clear existing demo orders/expenses/reservations if re-seeding
  const subcollectionsToClear = [
    'categories',
    'products',
    'tables',
    'ingredients',
    'stockMovements',
    'orders',
    'expenses',
    'reservations',
    'customers',
    'loyaltyTransactions',
    'auditLogs',
  ];

  const batch1 = writeBatch(db);

  // Clean existing docs safely (small bounded demo collections)
  for (const sub of subcollectionsToClear) {
    try {
      const snap = await getDocs(
        query(collection(db, 'restaurants', rid, sub), where('restaurantId', '==', rid), limit(200))
      );
      snap.forEach((d) => {
        batch1.delete(d.ref);
      });
    } catch {
      // Tenant or subcollection may not exist yet on first seed
    }
  }

  // Restaurant tenant root
  batch1.set(doc(db, 'restaurants', rid), {
    id: rid,
    name: 'The Olive Kitchen',
    slug: DEMO_RESTAURANT_SLUG,
    logoUrl: DEMO_IMAGES.karahi,
    coverUrl: DEMO_IMAGES.cover,
    address: '42-B MM Alam Road, Gulberg III, Lahore',
    phone: '+92 300 5550192',
    currency: 'PKR',
    timezone: 'Asia/Karachi',
    taxRate: 16,
    serviceChargeRate: 0,
    onlineOrderingEnabled: true,
    reservationsEnabled: true,
    operatingHours: '12:00 PM – 11:30 PM Daily',
    secondaryLanguage: 'Urdu',
    subscriptionPlan: 'growth',
    status: 'active',
    isDemo: true,
    ownerUid,
    loyaltyEarnPer100: 5,
    loyaltyRedeemValue: 2,
    createdAt: now,
    updatedAt: now,
  });

  // Owner + demo staff members
  const staff = [
    { uid: ownerUid, email: ownerEmail, displayName: ownerName || 'Ayesha Malik', role: 'owner' as const },
    { uid: 'staff-manager-demo', email: 'hassan@olivekitchen.pk', displayName: 'Hassan Raza', role: 'manager' as const },
    { uid: 'staff-cashier-demo', email: 'zainab@olivekitchen.pk', displayName: 'Zainab Tariq', role: 'cashier' as const },
    { uid: 'staff-kitchen-demo', email: 'bilal@olivekitchen.pk', displayName: 'Chef Bilal Ahmed', role: 'kitchen' as const },
  ];
  for (const s of staff) {
    batch1.set(doc(db, 'restaurants', rid, 'members', s.uid), {
      ...s,
      restaurantId: rid,
      status: 'active',
      createdAt: now,
      updatedAt: now,
    });
  }

  // Categories
  for (const cat of CATEGORIES) {
    batch1.set(doc(db, 'restaurants', rid, 'categories', cat.id), {
      ...cat,
      restaurantId: rid,
      active: true,
      createdAt: now,
      updatedAt: now,
    });
  }

  // Ingredients + Opening Stock Movements
  for (const ing of INGREDIENTS) {
    batch1.set(doc(db, 'restaurants', rid, 'ingredients', ing.id), {
      ...ing,
      restaurantId: rid,
      isDemo: true,
      createdAt: now,
      updatedAt: now,
    });
    const mvId = `mv-open-${ing.id}`;
    batch1.set(doc(db, 'restaurants', rid, 'stockMovements', mvId), {
      id: mvId,
      restaurantId: rid,
      ingredientId: ing.id,
      ingredientName: ing.name,
      type: 'opening',
      qtyChange: ing.currentStock,
      unit: ing.unit,
      balanceAfter: ing.currentStock,
      note: 'Opening demo inventory balance',
      createdByUid: ownerUid,
      createdAt: now,
    });
  }

  // Products
  for (const prod of PRODUCTS) {
    batch1.set(doc(db, 'restaurants', rid, 'products', prod.id), {
      ...prod,
      restaurantId: rid,
      available: true,
      isDemo: true,
      createdAt: now,
      updatedAt: now,
    });
  }

  // Tables
  for (const tbl of TABLES) {
    batch1.set(doc(db, 'restaurants', rid, 'tables', tbl.id), {
      ...tbl,
      restaurantId: rid,
      createdAt: now,
      updatedAt: now,
    });
  }

  // Public QR Menu Projection (zero PII)
  const publicMenu: PublicMenu = {
    slug: DEMO_RESTAURANT_SLUG,
    restaurantId: rid,
    name: 'The Olive Kitchen',
    coverUrl: DEMO_IMAGES.cover,
    address: '42-B MM Alam Road, Gulberg III, Lahore',
    phone: '+92 300 5550192',
    currency: 'PKR',
    taxRate: 16,
    operatingHours: '12:00 PM – 11:30 PM Daily',
    onlineOrderingEnabled: true,
    categories: CATEGORIES.map((c) => ({ ...c, active: true })),
    products: PRODUCTS.map((p) => ({
      id: p.id,
      categoryId: p.categoryId,
      name: p.name,
      nameUr: p.nameUr,
      description: p.description,
      price: p.price,
      imageUrl: p.imageUrl,
      available: true,
      prepTimeMin: p.prepTimeMin,
      servings: p.servings,
      calories: p.calories,
      proteinG: p.proteinG,
      carbsG: p.carbsG,
      fatG: p.fatG,
      variants: p.variants,
      addons: p.addons,
      sortOrder: p.sortOrder,
    })),
    tables: TABLES.map((t) => ({
      id: t.id,
      code: t.code,
      label: t.label,
      qrSlug: t.qrSlug,
      capacity: t.capacity,
    })),
    updatedAt: now,
  };
  batch1.set(doc(db, 'public_menus', DEMO_RESTAURANT_SLUG), publicMenu);

  await batch1.commit();

  // Second batch for customers, orders, expenses, reservations, loyalty, audit logs
  const batch2 = writeBatch(db);

  const customers = [
    { id: 'cust-1', name: 'Sana Siddiqui', phone: '0300-4455123', email: 'sana@example.pk', notes: 'Prefers spice level medium; window seating.', totalSpent: 14820, ordersCount: 4, loyaltyPoints: 620, lastOrderAt: daysAgoIso(0, 14) },
    { id: 'cust-2', name: 'Omar Farooq', phone: '0321-7788234', email: 'omar@example.pk', notes: 'Frequent takeaway lunch customer.', totalSpent: 9350, ordersCount: 3, loyaltyPoints: 340, lastOrderAt: daysAgoIso(1, 13) },
    { id: 'cust-3', name: 'Hina Kamran', phone: '0333-9900456', email: '', notes: 'Birthday table preference: T-06.', totalSpent: 19600, ordersCount: 5, loyaltyPoints: 890, lastOrderAt: daysAgoIso(2, 20) },
    { id: 'cust-4', name: 'Usman Qureshi', phone: '0345-2211678', email: 'usman@example.pk', notes: 'Allergic to peanuts.', totalSpent: 5420, ordersCount: 2, loyaltyPoints: 210, lastOrderAt: daysAgoIso(4, 19) },
  ];
  for (const c of customers) {
    batch2.set(doc(db, 'restaurants', rid, 'customers', c.id), {
      ...c,
      restaurantId: rid,
      isDemo: true,
      createdAt: now,
      updatedAt: now,
    });
  }

  batch2.set(doc(db, 'restaurants', rid, 'loyaltyTransactions', 'ltx-1'), {
    id: 'ltx-1',
    restaurantId: rid,
    customerId: 'cust-1',
    customerName: 'Sana Siddiqui',
    orderId: 'ord-1001',
    type: 'earn',
    points: 245,
    balanceAfter: 620,
    note: 'Earned on order #OK-1001',
    createdByUid: ownerUid,
    createdAt: now,
  });

  const sampleOrders = [
    {
      id: 'ord-1001',
      orderNumber: 'OK-1001',
      source: 'pos',
      orderType: 'dine_in',
      tableId: 'tbl-2',
      tableCode: 'T-02',
      customerId: 'cust-1',
      customerName: 'Sana Siddiqui',
      customerPhone: '0300-4455123',
      items: [
        { productId: 'prod-karahi', productName: 'Olive Special Chicken Karahi', unitPrice: 2150, qty: 1, variantName: 'Half (500g)', variantDelta: 0, lineTotal: 2150 },
        { productId: 'prod-salmon', productName: 'Salmon with Herb & Garlic', unitPrice: 2890, qty: 1, lineTotal: 2890 },
      ],
      subtotal: 5040,
      discountAmount: 200,
      discountReason: 'Loyalty welcome',
      taxRate: 16,
      taxAmount: 774,
      total: 5614,
      paymentMethod: 'card',
      paymentStatus: 'paid',
      status: 'completed',
      notes: 'Less oil on karahi please',
      inventoryDeducted: true,
      loyaltyPointsAwarded: true,
      orderedAt: daysAgoIso(0, 12),
    },
    {
      id: 'ord-1002',
      orderNumber: 'OK-1002',
      source: 'qr_menu',
      orderType: 'dine_in',
      tableId: 'tbl-1',
      tableCode: 'T-01',
      customerName: 'Walk-in Diner',
      customerPhone: '0301-2233445',
      items: [
        { productId: 'prod-carbonara', productName: 'Spaghetti alla Carbonara', unitPrice: 1690, qty: 1, lineTotal: 1690 },
        { productId: 'prod-mint-margarita', productName: 'Chilled Mint Margarita', unitPrice: 420, qty: 2, lineTotal: 840 },
      ],
      subtotal: 2530,
      discountAmount: 0,
      taxRate: 16,
      taxAmount: 405,
      total: 2935,
      paymentMethod: 'easypaisa',
      paymentStatus: 'unpaid',
      status: 'preparing',
      notes: 'Extra cracked pepper on pasta',
      inventoryDeducted: false,
      loyaltyPointsAwarded: false,
      orderedAt: daysAgoIso(0, 13),
    },
    {
      id: 'ord-1003',
      orderNumber: 'OK-1003',
      source: 'pos',
      orderType: 'takeaway',
      customerId: 'cust-2',
      customerName: 'Omar Farooq',
      customerPhone: '0321-7788234',
      items: [
        { productId: 'prod-burger', productName: 'Double Smash Brioche Burger', unitPrice: 1450, qty: 2, lineTotal: 2900 },
        { productId: 'prod-mint-salad', productName: 'Garden Avocado Bowl & Mint Cooler', unitPrice: 980, qty: 1, lineTotal: 980 },
      ],
      subtotal: 3880,
      discountAmount: 0,
      taxRate: 16,
      taxAmount: 621,
      total: 4501,
      paymentMethod: 'cash',
      paymentStatus: 'paid',
      status: 'ready',
      inventoryDeducted: true,
      loyaltyPointsAwarded: false,
      orderedAt: daysAgoIso(0, 14),
    },
    {
      id: 'ord-1004',
      orderNumber: 'OK-1004',
      source: 'qr_menu',
      orderType: 'delivery',
      customerName: 'Mariam Javed',
      customerPhone: '0302-9988112',
      customerAddress: 'House 14, Street 6, Cavalary Ground, Lahore',
      items: [
        { productId: 'prod-karahi', productName: 'Olive Special Chicken Karahi', unitPrice: 2150, qty: 1, variantName: 'Full (1kg)', variantDelta: 1750, lineTotal: 3900 },
      ],
      subtotal: 3900,
      discountAmount: 0,
      taxRate: 16,
      taxAmount: 624,
      total: 4524,
      paymentMethod: 'jazzcash',
      paymentStatus: 'unpaid',
      status: 'pending',
      notes: 'Ring bell at main gate',
      inventoryDeducted: false,
      loyaltyPointsAwarded: false,
      orderedAt: new Date(Date.now() - 4 * 60000).toISOString(),
    },
    {
      id: 'ord-1005',
      orderNumber: 'OK-1005',
      source: 'pos',
      orderType: 'dine_in',
      tableId: 'tbl-3',
      tableCode: 'T-03',
      customerId: 'cust-3',
      customerName: 'Hina Kamran',
      customerPhone: '0333-9900456',
      items: [
        { productId: 'prod-salmon', productName: 'Salmon with Herb & Garlic', unitPrice: 2890, qty: 2, lineTotal: 5780 },
        { productId: 'prod-mint-salad', productName: 'Garden Avocado Bowl & Mint Cooler', unitPrice: 980, qty: 2, lineTotal: 1960 },
      ],
      subtotal: 7740,
      discountAmount: 340,
      discountReason: 'VIP guest',
      taxRate: 16,
      taxAmount: 1184,
      total: 8584,
      paymentMethod: 'card',
      paymentStatus: 'paid',
      status: 'completed',
      inventoryDeducted: true,
      loyaltyPointsAwarded: true,
      orderedAt: daysAgoIso(1, 20),
    },
    {
      id: 'ord-1006',
      orderNumber: 'OK-1006',
      source: 'pos',
      orderType: 'takeaway',
      customerId: 'cust-4',
      customerName: 'Usman Qureshi',
      customerPhone: '0345-2211678',
      items: [
        { productId: 'prod-carbonara', productName: 'Spaghetti alla Carbonara', unitPrice: 1690, qty: 2, lineTotal: 3380 },
        { productId: 'prod-burger', productName: 'Double Smash Brioche Burger', unitPrice: 1450, qty: 1, lineTotal: 1450 },
      ],
      subtotal: 4830,
      discountAmount: 0,
      taxRate: 16,
      taxAmount: 773,
      total: 5603,
      paymentMethod: 'cash',
      paymentStatus: 'paid',
      status: 'completed',
      inventoryDeducted: true,
      loyaltyPointsAwarded: false,
      orderedAt: daysAgoIso(2, 19),
    },
    {
      id: 'ord-1007',
      orderNumber: 'OK-1007',
      source: 'pos',
      orderType: 'delivery',
      customerName: 'Tariq Mahmood',
      customerPhone: '0320-1122990',
      customerAddress: 'Block G, DHA Phase 5, Lahore',
      items: [
        { productId: 'prod-karahi', productName: 'Olive Special Chicken Karahi', unitPrice: 2150, qty: 2, lineTotal: 4300 },
        { productId: 'prod-mint-margarita', productName: 'Chilled Mint Margarita', unitPrice: 420, qty: 4, lineTotal: 1680 },
      ],
      subtotal: 5980,
      discountAmount: 0,
      taxRate: 16,
      taxAmount: 957,
      total: 6937,
      paymentMethod: 'bank',
      paymentStatus: 'paid',
      status: 'completed',
      inventoryDeducted: true,
      loyaltyPointsAwarded: false,
      orderedAt: daysAgoIso(4, 21),
    },
    {
      id: 'ord-1008',
      orderNumber: 'OK-1008',
      source: 'pos',
      orderType: 'dine_in',
      tableId: 'tbl-4',
      tableCode: 'T-04',
      customerName: 'Nadia Hussain',
      customerPhone: '0312-6677889',
      items: [
        { productId: 'prod-burger', productName: 'Double Smash Brioche Burger', unitPrice: 1450, qty: 2, lineTotal: 2900 },
        { productId: 'prod-mint-margarita', productName: 'Chilled Mint Margarita', unitPrice: 420, qty: 2, lineTotal: 840 },
      ],
      subtotal: 3740,
      discountAmount: 0,
      taxRate: 16,
      taxAmount: 598,
      total: 4338,
      paymentMethod: 'card',
      paymentStatus: 'paid',
      status: 'completed',
      inventoryDeducted: true,
      loyaltyPointsAwarded: false,
      orderedAt: daysAgoIso(6, 18),
    },
  ];

  for (const o of sampleOrders) {
    batch2.set(doc(db, 'restaurants', rid, 'orders', o.id), {
      ...o,
      restaurantId: rid,
      history: [{ status: o.status, at: o.orderedAt, actor: ownerName || 'Ayesha Malik', note: 'Demo record' }],
      createdByUid: ownerUid,
      isDemo: true,
      createdAt: now,
      updatedAt: now,
    });
  }

  const expenses = [
    { id: 'exp-1', category: 'supplies', amount: 18500, expenseDate: todayIsoDate(), description: 'Weekly chicken, produce, and olive oil restock', receiptRef: 'INV-4421' },
    { id: 'exp-2', category: 'electricity', amount: 14200, expenseDate: daysAgoIso(2).slice(0, 10), description: 'LESCO commercial electricity bill installment', receiptRef: 'LESCO-092' },
    { id: 'exp-3', category: 'gas', amount: 4800, expenseDate: daysAgoIso(3).slice(0, 10), description: 'Kitchen LPG cylinder refill (2x)', receiptRef: 'GAS-119' },
    { id: 'exp-4', category: 'marketing', amount: 6500, expenseDate: daysAgoIso(5).slice(0, 10), description: 'Instagram weekend brunch promotion', receiptRef: 'MKT-204' },
    { id: 'exp-5', category: 'maintenance', amount: 3200, expenseDate: daysAgoIso(6).slice(0, 10), description: 'Espresso grinder calibration and filter service', receiptRef: 'MNT-078' },
  ];
  for (const e of expenses) {
    batch2.set(doc(db, 'restaurants', rid, 'expenses', e.id), {
      ...e,
      restaurantId: rid,
      createdByUid: ownerUid,
      createdByName: ownerName || 'Ayesha Malik',
      isDemo: true,
      createdAt: now,
      updatedAt: now,
    });
  }

  const today = todayIsoDate();
  const reservations = [
    { id: 'res-1', tableId: 'tbl-3', tableCode: 'T-03', customerName: 'Hina Kamran', customerPhone: '0333-9900456', date: today, timeSlot: '19:30', durationMin: 90, partySize: 6, specialRequests: 'Anniversary dessert candle', status: 'confirmed' },
    { id: 'res-2', tableId: 'tbl-1', tableCode: 'T-01', customerName: 'Danish Ali', customerPhone: '0300-8811223', date: today, timeSlot: '20:00', durationMin: 60, partySize: 2, specialRequests: 'Window table if possible', status: 'pending' },
    { id: 'res-3', tableId: 'tbl-6', tableCode: 'T-06', customerName: 'Salman Akhtar', customerPhone: '0321-4433221', date: today, timeSlot: '21:00', durationMin: 120, partySize: 8, specialRequests: 'Corporate dinner — separate bill for drinks', status: 'confirmed' },
  ];
  for (const r of reservations) {
    batch2.set(doc(db, 'restaurants', rid, 'reservations', r.id), {
      ...r,
      restaurantId: rid,
      createdByUid: ownerUid,
      isDemo: true,
      createdAt: now,
      updatedAt: now,
    });
  }

  batch2.set(doc(db, 'restaurants', rid, 'auditLogs', 'log-seed-1'), {
    id: 'log-seed-1',
    restaurantId: rid,
    actorUid: ownerUid,
    actorName: ownerName || 'Ayesha Malik',
    action: 'demo_seed',
    entityType: 'restaurant',
    entityId: rid,
    summary: 'Initialized The Olive Kitchen demo environment (PKR, EN/UR)',
    createdAt: now,
  });

  await batch2.commit();
}
