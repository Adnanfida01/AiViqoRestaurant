import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  where,
  writeBatch,
  type DocumentReference,
} from 'firebase/firestore';
import { db } from './firebase';
import { calculateOrderTotals, daysAgoIso, todayIsoDate } from './utils';
import type {
  ExpenseCategory,
  OrderHistoryEvent,
  OrderItemSnapshot,
  OrderStatus,
  OrderType,
  PaymentMethod,
  PublicMenu,
  ReservationStatus,
} from '../types/restaurant';

export const DEMO_RESTAURANT_ID = 'the-olive-kitchen';
export const DEMO_RESTAURANT_SLUG = 'the-olive-kitchen';
export const DEMO_RESTAURANT_NAME = 'Olive & Ember Kitchen';

export const DEMO_IMAGES = {
  cover: '/src/assets/images/olive_kitchen_cover_1798551911792.jpg',
  starters: '/src/assets/images/olive_ember_starters_1798587629156.jpg',
  burger: '/src/assets/images/dish_gourmet_burger_1798551911102.jpg',
  karahi: '/src/assets/images/dish_chicken_karahi_1798551911267.jpg',
  salmon: '/src/assets/images/dish_herb_salmon_1798551911591.jpg',
  pizza: '/src/assets/images/olive_ember_pizza_1798587628897.jpg',
  pasta: '/src/assets/images/dish_carbonara_pasta_1798551911513.jpg',
  carbonara: '/src/assets/images/dish_carbonara_pasta_1798551911513.jpg',
  dessert: '/src/assets/images/olive_ember_dessert_1798587629469.jpg',
  drinks: '/src/assets/images/dish_mint_lemonade_1798551913343.jpg',
  mintSalad: '/src/assets/images/dish_mint_lemonade_1798551913343.jpg',
  juice: '/src/assets/images/olive_ember_juice_1798587627957.jpg',
};

const TAX_RATE = 16;
const LOYALTY_EARN_PER_100 = 5;

export interface DemoSeedSummary {
  restaurantId: string;
  restaurantName: string;
  categories: number;
  products: number;
  ingredients: number;
  stockMovements: number;
  tables: number;
  reservations: number;
  customers: number;
  orders: number;
  loyaltyTransactions: number;
  expenses: number;
  staffRoles: number;
  lowStockIngredients: number;
  trackingLinksCreated: number;
}

const CATEGORIES = [
  { id: 'cat-starters', name: 'Starters', nameUr: 'اسٹارٹرز', sortOrder: 1, imageUrl: DEMO_IMAGES.starters },
  { id: 'cat-burgers', name: 'Burgers & Sandwiches', nameUr: 'برگر اور سینڈوچ', sortOrder: 2, imageUrl: DEMO_IMAGES.burger },
  { id: 'cat-mains', name: 'Main Course', nameUr: 'مین کورس', sortOrder: 3, imageUrl: DEMO_IMAGES.karahi },
  { id: 'cat-pizza', name: 'Pizza', nameUr: 'پیزا', sortOrder: 4, imageUrl: DEMO_IMAGES.pizza },
  { id: 'cat-pasta', name: 'Pasta', nameUr: 'پاستا', sortOrder: 5, imageUrl: DEMO_IMAGES.pasta },
  { id: 'cat-desserts', name: 'Desserts', nameUr: 'ڈیزرٹس', sortOrder: 6, imageUrl: DEMO_IMAGES.dessert },
  { id: 'cat-beverages', name: 'Beverages', nameUr: 'مشروبات', sortOrder: 7, imageUrl: DEMO_IMAGES.drinks },
  { id: 'cat-juices', name: 'Fresh Juices', nameUr: 'تازہ جوس', sortOrder: 8, imageUrl: DEMO_IMAGES.juice },
];

interface IngredientSeed {
  id: string;
  name: string;
  unit: string;
  openingStock: number;
  purchaseQty?: number;
  adjustmentQty?: number;
  lowStockThreshold: number;
  costPerUnit: number;
  supplier: string;
}

const INGREDIENTS_SEED: IngredientSeed[] = [
  { id: 'ing-chicken', name: 'Chicken Breast', unit: 'kg', openingStock: 26, purchaseQty: 12, lowStockThreshold: 6, costPerUnit: 720, supplier: 'Demo Poultry Farms' },
  { id: 'ing-beef', name: 'Aged Beef Patty', unit: 'pcs', openingStock: 24, purchaseQty: 10, lowStockThreshold: 18, costPerUnit: 310, supplier: 'Prime Cuts Demo Co.' },
  { id: 'ing-salmon', name: 'Atlantic Salmon Fillet', unit: 'kg', openingStock: 8.5, lowStockThreshold: 3, costPerUnit: 3900, supplier: 'Coastal Cold Chain' },
  { id: 'ing-bun', name: 'Brioche Burger Buns', unit: 'pcs', openingStock: 80, purchaseQty: 24, lowStockThreshold: 20, costPerUnit: 58, supplier: 'Artisan Crust Bakery' },
  { id: 'ing-mozzarella', name: 'Fresh Mozzarella', unit: 'kg', openingStock: 5.5, adjustmentQty: -0.4, lowStockThreshold: 4, costPerUnit: 1850, supplier: 'Dairy Valley Demo' },
  { id: 'ing-cheddar', name: 'Aged Cheddar Slices', unit: 'slice', openingStock: 120, lowStockThreshold: 30, costPerUnit: 48, supplier: 'Dairy Valley Demo' },
  { id: 'ing-tomatoes', name: 'Roma Tomatoes', unit: 'kg', openingStock: 22, lowStockThreshold: 5, costPerUnit: 190, supplier: 'Green Market Direct' },
  { id: 'ing-lettuce', name: 'Iceberg Lettuce', unit: 'kg', openingStock: 9.5, lowStockThreshold: 3, costPerUnit: 260, supplier: 'Green Market Direct' },
  { id: 'ing-onions', name: 'Red Onions', unit: 'kg', openingStock: 18, lowStockThreshold: 4, costPerUnit: 145, supplier: 'Green Market Direct' },
  { id: 'ing-potatoes', name: 'Golden Potatoes', unit: 'kg', openingStock: 35, purchaseQty: 15, lowStockThreshold: 8, costPerUnit: 130, supplier: 'Green Market Direct' },
  { id: 'ing-flour', name: 'Tipo 00 Pizza Flour', unit: 'kg', openingStock: 28, lowStockThreshold: 6, costPerUnit: 240, supplier: 'Milano Pantry Demo' },
  { id: 'ing-pasta', name: 'Bronze-Die Pasta', unit: 'kg', openingStock: 14, lowStockThreshold: 3.5, costPerUnit: 640, supplier: 'Milano Pantry Demo' },
  { id: 'ing-rice', name: 'Basmati Aged Rice', unit: 'kg', openingStock: 25, lowStockThreshold: 6, costPerUnit: 360, supplier: 'Heritage Grain Co.' },
  { id: 'ing-oil', name: 'Cooking Oil', unit: 'ltr', openingStock: 30, lowStockThreshold: 8, costPerUnit: 560, supplier: 'PurePress Oils' },
  { id: 'ing-olive-oil', name: 'Extra Virgin Olive Oil', unit: 'ltr', openingStock: 12, lowStockThreshold: 3, costPerUnit: 2450, supplier: 'Milano Pantry Demo' },
  { id: 'ing-milk', name: 'Whole Milk', unit: 'ltr', openingStock: 24, lowStockThreshold: 6, costPerUnit: 230, supplier: 'Dairy Valley Demo' },
  { id: 'ing-cream', name: 'Heavy Cooking Cream', unit: 'ltr', openingStock: 11, lowStockThreshold: 3, costPerUnit: 890, supplier: 'Dairy Valley Demo' },
  { id: 'ing-coffee', name: 'Espresso Coffee Beans', unit: 'kg', openingStock: 3.2, adjustmentQty: -0.2, lowStockThreshold: 3, costPerUnit: 3400, supplier: 'RoastLab Demo' },
  { id: 'ing-sugar', name: 'Fine Cane Sugar', unit: 'kg', openingStock: 16, lowStockThreshold: 4, costPerUnit: 170, supplier: 'Heritage Grain Co.' },
  { id: 'ing-oranges', name: 'Fresh Valencia Oranges', unit: 'kg', openingStock: 7, lowStockThreshold: 6, costPerUnit: 290, supplier: 'Orchard Fresh Demo' },
  { id: 'ing-mint', name: 'Fresh Garden Mint', unit: 'bunch', openingStock: 11, lowStockThreshold: 10, costPerUnit: 65, supplier: 'Green Market Direct' },
  { id: 'ing-spices', name: 'House Ember Spice Blend', unit: 'kg', openingStock: 5.5, lowStockThreshold: 1.5, costPerUnit: 1400, supplier: 'Spice Craft Demo' },
  { id: 'ing-pizza-sauce', name: 'San Marzano Pizza Sauce', unit: 'ltr', openingStock: 12, lowStockThreshold: 3, costPerUnit: 780, supplier: 'Milano Pantry Demo' },
];

interface ProductSeed {
  id: string;
  categoryId: string;
  name: string;
  nameUr: string;
  description: string;
  price: number;
  imageUrl: string;
  prepTimeMin: number;
  servings: number;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  variants: { id: string; name: string; priceDelta: number }[];
  addons: { id: string; name: string; price: number }[];
  recipe: { ingredientId: string; name: string; qty: number; unit: string }[];
  sortOrder: number;
}

const PRODUCTS: ProductSeed[] = [
  // Starters (4)
  {
    id: 'prod-fries',
    categoryId: 'cat-starters',
    name: 'Truffle Parmesan Fries',
    nameUr: 'ٹرفل پارمیسن فرائز',
    description: 'Hand-cut crispy golden potatoes dusted with aged parmesan, herbs, and garlic aioli.',
    price: 680,
    imageUrl: DEMO_IMAGES.starters,
    prepTimeMin: 10,
    servings: 2,
    calories: 440,
    proteinG: 8,
    carbsG: 54,
    fatG: 22,
    variants: [
      { id: 'v-reg', name: 'Regular Basket', priceDelta: 0 },
      { id: 'v-share', name: 'Sharing Platter', priceDelta: 340 },
    ],
    addons: [{ id: 'a-aioli', name: 'Extra Garlic Aioli', price: 110 }],
    recipe: [
      { ingredientId: 'ing-potatoes', name: 'Golden Potatoes', qty: 0.35, unit: 'kg' },
      { ingredientId: 'ing-oil', name: 'Cooking Oil', qty: 0.08, unit: 'ltr' },
    ],
    sortOrder: 1,
  },
  {
    id: 'prod-wings',
    categoryId: 'cat-starters',
    name: 'Smoky Ember Chicken Wings',
    nameUr: 'اسموکی چکن ونگز',
    description: 'Six flame-glazed wings tossed in charred chili honey butter and toasted sesame.',
    price: 890,
    imageUrl: DEMO_IMAGES.starters,
    prepTimeMin: 14,
    servings: 2,
    calories: 510,
    proteinG: 34,
    carbsG: 18,
    fatG: 33,
    variants: [
      { id: 'v-6', name: '6 Pieces', priceDelta: 0 },
      { id: 'v-12', name: '12 Pieces', priceDelta: 790 },
    ],
    addons: [{ id: 'a-dip', name: 'Blue Cheese Dip', price: 150 }],
    recipe: [
      { ingredientId: 'ing-chicken', name: 'Chicken Breast', qty: 0.3, unit: 'kg' },
      { ingredientId: 'ing-spices', name: 'House Ember Spice Blend', qty: 0.02, unit: 'kg' },
    ],
    sortOrder: 2,
  },
  {
    id: 'prod-bruschetta',
    categoryId: 'cat-starters',
    name: 'Heirloom Tomato Bruschetta',
    nameUr: 'ٹماٹو بروشیتا',
    description: 'Charred sourdough topped with diced Roma tomatoes, fresh basil, garlic, and olive oil.',
    price: 620,
    imageUrl: DEMO_IMAGES.starters,
    prepTimeMin: 8,
    servings: 2,
    calories: 290,
    proteinG: 7,
    carbsG: 34,
    fatG: 14,
    variants: [{ id: 'v-4', name: '4 Slices', priceDelta: 0 }],
    addons: [{ id: 'a-mozz', name: 'Fresh Mozzarella Cap', price: 180 }],
    recipe: [
      { ingredientId: 'ing-tomatoes', name: 'Roma Tomatoes', qty: 0.2, unit: 'kg' },
      { ingredientId: 'ing-olive-oil', name: 'Extra Virgin Olive Oil', qty: 0.02, unit: 'ltr' },
    ],
    sortOrder: 3,
  },
  {
    id: 'prod-garlic-bread',
    categoryId: 'cat-starters',
    name: 'Cheesy Herb Garlic Bread',
    nameUr: 'چیز گارلک بریڈ',
    description: 'Stone-baked loaf brushed with roasted garlic butter, parsley, and bubbling mozzarella.',
    price: 560,
    imageUrl: DEMO_IMAGES.starters,
    prepTimeMin: 9,
    servings: 2,
    calories: 380,
    proteinG: 14,
    carbsG: 42,
    fatG: 17,
    variants: [{ id: 'v-std', name: 'Classic 4 pcs', priceDelta: 0 }],
    addons: [{ id: 'a-jal', name: 'Pickled Jalapeños', price: 80 }],
    recipe: [
      { ingredientId: 'ing-flour', name: 'Tipo 00 Pizza Flour', qty: 0.18, unit: 'kg' },
      { ingredientId: 'ing-mozzarella', name: 'Fresh Mozzarella', qty: 0.08, unit: 'kg' },
    ],
    sortOrder: 4,
  },

  // Burgers & Sandwiches (4)
  {
    id: 'prod-chicken-burger',
    categoryId: 'cat-burgers',
    name: 'Crispy Ember Chicken Burger',
    nameUr: 'کرسپی چکن برگر',
    description: 'Buttermilk-brined chicken breast, melted cheddar, crisp lettuce, tomato, and house aioli on brioche.',
    price: 1180,
    imageUrl: DEMO_IMAGES.burger,
    prepTimeMin: 12,
    servings: 1,
    calories: 640,
    proteinG: 36,
    carbsG: 50,
    fatG: 32,
    variants: [
      { id: 'v-std', name: 'Classic Crispy', priceDelta: 0 },
      { id: 'v-combo', name: 'With Fries & Drink', priceDelta: 420 },
    ],
    addons: [
      { id: 'a-cheese', name: 'Extra Cheddar Slice', price: 140 },
      { id: 'a-jal', name: 'Jalapeño Relish', price: 90 },
    ],
    recipe: [
      { ingredientId: 'ing-chicken', name: 'Chicken Breast', qty: 0.18, unit: 'kg' },
      { ingredientId: 'ing-bun', name: 'Brioche Burger Buns', qty: 1, unit: 'pcs' },
      { ingredientId: 'ing-cheddar', name: 'Aged Cheddar Slices', qty: 1, unit: 'slice' },
      { ingredientId: 'ing-lettuce', name: 'Iceberg Lettuce', qty: 0.05, unit: 'kg' },
    ],
    sortOrder: 5,
  },
  {
    id: 'prod-beef-burger',
    categoryId: 'cat-burgers',
    name: 'Double Smash Brioche Burger',
    nameUr: 'ڈبل اسمیش بیف برگر',
    description: 'Two seared aged beef patties with double cheddar, caramelized onions, and smoky house sauce.',
    price: 1480,
    imageUrl: DEMO_IMAGES.burger,
    prepTimeMin: 14,
    servings: 1,
    calories: 740,
    proteinG: 41,
    carbsG: 46,
    fatG: 43,
    variants: [
      { id: 'v-single', name: 'Single Patty', priceDelta: -260 },
      { id: 'v-double', name: 'Double Smash', priceDelta: 0 },
    ],
    addons: [{ id: 'a-cheese', name: 'Extra Cheddar Slice', price: 140 }],
    recipe: [
      { ingredientId: 'ing-beef', name: 'Aged Beef Patty', qty: 2, unit: 'pcs' },
      { ingredientId: 'ing-bun', name: 'Brioche Burger Buns', qty: 1, unit: 'pcs' },
      { ingredientId: 'ing-cheddar', name: 'Aged Cheddar Slices', qty: 2, unit: 'slice' },
      { ingredientId: 'ing-onions', name: 'Red Onions', qty: 0.06, unit: 'kg' },
    ],
    sortOrder: 6,
  },
  {
    id: 'prod-club-sandwich',
    categoryId: 'cat-burgers',
    name: 'Grilled Chicken Club Sandwich',
    nameUr: 'کلب سینڈوچ',
    description: 'Triple-decker toasted sandwich layered with herb grilled chicken, cheddar, tomato, and lettuce.',
    price: 980,
    imageUrl: DEMO_IMAGES.burger,
    prepTimeMin: 11,
    servings: 1,
    calories: 560,
    proteinG: 31,
    carbsG: 48,
    fatG: 26,
    variants: [{ id: 'v-std', name: 'With Side Fries', priceDelta: 0 }],
    addons: [{ id: 'a-egg', name: 'Fried Egg Layer', price: 110 }],
    recipe: [
      { ingredientId: 'ing-chicken', name: 'Chicken Breast', qty: 0.16, unit: 'kg' },
      { ingredientId: 'ing-lettuce', name: 'Iceberg Lettuce', qty: 0.05, unit: 'kg' },
      { ingredientId: 'ing-tomatoes', name: 'Roma Tomatoes', qty: 0.08, unit: 'kg' },
    ],
    sortOrder: 7,
  },
  {
    id: 'prod-panini',
    categoryId: 'cat-burgers',
    name: 'Peri-Peri Chicken Panini',
    nameUr: 'پیری پیری پانینی',
    description: 'Pressed artisan bread with spiced peri-peri chicken, roasted peppers, and melted mozzarella.',
    price: 1090,
    imageUrl: DEMO_IMAGES.burger,
    prepTimeMin: 10,
    servings: 1,
    calories: 520,
    proteinG: 30,
    carbsG: 44,
    fatG: 23,
    variants: [
      { id: 'v-mild', name: 'Mild Herb', priceDelta: 0 },
      { id: 'v-hot', name: 'Fiery Ember', priceDelta: 0 },
    ],
    addons: [{ id: 'a-mozz', name: 'Extra Mozzarella', price: 160 }],
    recipe: [
      { ingredientId: 'ing-chicken', name: 'Chicken Breast', qty: 0.15, unit: 'kg' },
      { ingredientId: 'ing-mozzarella', name: 'Fresh Mozzarella', qty: 0.06, unit: 'kg' },
    ],
    sortOrder: 8,
  },

  // Main Course (4)
  {
    id: 'prod-karahi',
    categoryId: 'cat-mains',
    name: 'Olive & Ember Chicken Karahi',
    nameUr: 'چکن کڑاہی',
    description: 'Slow-cooked chicken in charred Roma tomato, cracked black pepper, fresh ginger, and green chilies.',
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
      { ingredientId: 'ing-chicken', name: 'Chicken Breast', qty: 0.45, unit: 'kg' },
      { ingredientId: 'ing-tomatoes', name: 'Roma Tomatoes', qty: 0.25, unit: 'kg' },
      { ingredientId: 'ing-oil', name: 'Cooking Oil', qty: 0.07, unit: 'ltr' },
    ],
    sortOrder: 9,
  },
  {
    id: 'prod-salmon',
    categoryId: 'cat-mains',
    name: 'Herb-Crusted Grilled Salmon',
    nameUr: 'گرلڈ سالمن',
    description: 'Pan-seared Atlantic salmon fillet with dill-garlic butter reduction and charred lemon.',
    price: 2890,
    imageUrl: DEMO_IMAGES.salmon,
    prepTimeMin: 16,
    servings: 1,
    calories: 485,
    proteinG: 42,
    carbsG: 9,
    fatG: 31,
    variants: [
      { id: 'v-reg', name: 'Regular Fillet', priceDelta: 0 },
      { id: 'v-lg', name: 'Chef Cut (+80g)', priceDelta: 650 },
    ],
    addons: [{ id: 'a-mash', name: 'Truffle Potato Mash', price: 380 }],
    recipe: [
      { ingredientId: 'ing-salmon', name: 'Atlantic Salmon Fillet', qty: 0.22, unit: 'kg' },
      { ingredientId: 'ing-olive-oil', name: 'Extra Virgin Olive Oil', qty: 0.03, unit: 'ltr' },
    ],
    sortOrder: 10,
  },
  {
    id: 'prod-biryani',
    categoryId: 'cat-mains',
    name: 'Smoked Chicken Dum Rice Bowl',
    nameUr: 'اسموکڈ چکن بریانی',
    description: 'Fragrant aged basmati steamed with ember-spiced chicken, caramelized onions, and fresh mint.',
    price: 1320,
    imageUrl: DEMO_IMAGES.karahi,
    prepTimeMin: 18,
    servings: 1,
    calories: 610,
    proteinG: 32,
    carbsG: 72,
    fatG: 20,
    variants: [{ id: 'v-reg', name: 'Single Bowl', priceDelta: 0 }, { id: 'v-family', name: 'Family Platter', priceDelta: 1580 }],
    addons: [{ id: 'a-raita', name: 'Mint Zeera Raita', price: 150 }],
    recipe: [
      { ingredientId: 'ing-rice', name: 'Basmati Aged Rice', qty: 0.22, unit: 'kg' },
      { ingredientId: 'ing-chicken', name: 'Chicken Breast', qty: 0.2, unit: 'kg' },
      { ingredientId: 'ing-spices', name: 'House Ember Spice Blend', qty: 0.02, unit: 'kg' },
    ],
    sortOrder: 11,
  },
  {
    id: 'prod-grilled-chicken',
    categoryId: 'cat-mains',
    name: 'Ember Roasted Half Chicken',
    nameUr: 'گرلڈ ہاف چکن',
    description: 'Herb-marinated half chicken roasted over flame, served with golden potatoes and peppercorn jus.',
    price: 1650,
    imageUrl: DEMO_IMAGES.salmon,
    prepTimeMin: 20,
    servings: 1,
    calories: 560,
    proteinG: 46,
    carbsG: 24,
    fatG: 28,
    variants: [{ id: 'v-herb', name: 'Lemon Herb', priceDelta: 0 }, { id: 'v-spice', name: 'Spiced Ember', priceDelta: 0 }],
    addons: [{ id: 'a-rice', name: 'Herb Rice Side', price: 240 }],
    recipe: [
      { ingredientId: 'ing-chicken', name: 'Chicken Breast', qty: 0.35, unit: 'kg' },
      { ingredientId: 'ing-potatoes', name: 'Golden Potatoes', qty: 0.22, unit: 'kg' },
    ],
    sortOrder: 12,
  },

  // Pizza (4)
  {
    id: 'prod-margherita',
    categoryId: 'cat-pizza',
    name: 'Wood-Fired Margherita Pizza',
    nameUr: 'مارگریٹا پیزا',
    description: 'Blistered Neapolitan crust, San Marzano pizza sauce, fresh mozzarella, and basil leaves.',
    price: 1590,
    imageUrl: DEMO_IMAGES.pizza,
    prepTimeMin: 13,
    servings: 2,
    calories: 680,
    proteinG: 28,
    carbsG: 78,
    fatG: 26,
    variants: [
      { id: 'v-10', name: '10" Regular', priceDelta: 0 },
      { id: 'v-14', name: '14" Large', priceDelta: 650 },
    ],
    addons: [{ id: 'a-mozz', name: 'Extra Buffalo Mozzarella', price: 280 }],
    recipe: [
      { ingredientId: 'ing-flour', name: 'Tipo 00 Pizza Flour', qty: 0.26, unit: 'kg' },
      { ingredientId: 'ing-mozzarella', name: 'Fresh Mozzarella', qty: 0.14, unit: 'kg' },
      { ingredientId: 'ing-pizza-sauce', name: 'San Marzano Pizza Sauce', qty: 0.1, unit: 'ltr' },
    ],
    sortOrder: 13,
  },
  {
    id: 'prod-tikka-pizza',
    categoryId: 'cat-pizza',
    name: 'Smoky Chicken Tikka Pizza',
    nameUr: 'چکن تکہ پیزا',
    description: 'Charcoal-grilled chicken tikka, red onions, mozzarella, and house herb tomato base.',
    price: 1850,
    imageUrl: DEMO_IMAGES.pizza,
    prepTimeMin: 14,
    servings: 2,
    calories: 760,
    proteinG: 39,
    carbsG: 76,
    fatG: 31,
    variants: [
      { id: 'v-10', name: '10" Regular', priceDelta: 0 },
      { id: 'v-14', name: '14" Large', priceDelta: 720 },
    ],
    addons: [{ id: 'a-jal', name: 'Pickled Jalapeños', price: 110 }],
    recipe: [
      { ingredientId: 'ing-flour', name: 'Tipo 00 Pizza Flour', qty: 0.26, unit: 'kg' },
      { ingredientId: 'ing-chicken', name: 'Chicken Breast', qty: 0.16, unit: 'kg' },
      { ingredientId: 'ing-mozzarella', name: 'Fresh Mozzarella', qty: 0.12, unit: 'kg' },
      { ingredientId: 'ing-pizza-sauce', name: 'San Marzano Pizza Sauce', qty: 0.1, unit: 'ltr' },
    ],
    sortOrder: 14,
  },
  {
    id: 'prod-pepperoni-pizza',
    categoryId: 'cat-pizza',
    name: 'Beef Pepperoni Ember Pizza',
    nameUr: 'بیف پیپرونی پیزا',
    description: 'Crispy beef pepperoni cups, melted mozzarella, oregano, and chili-infused olive oil drizzle.',
    price: 1990,
    imageUrl: DEMO_IMAGES.pizza,
    prepTimeMin: 14,
    servings: 2,
    calories: 820,
    proteinG: 36,
    carbsG: 74,
    fatG: 38,
    variants: [
      { id: 'v-10', name: '10" Regular', priceDelta: 0 },
      { id: 'v-14', name: '14" Large', priceDelta: 750 },
    ],
    addons: [{ id: 'a-dip', name: 'Garlic Ranch Dip', price: 140 }],
    recipe: [
      { ingredientId: 'ing-flour', name: 'Tipo 00 Pizza Flour', qty: 0.26, unit: 'kg' },
      { ingredientId: 'ing-mozzarella', name: 'Fresh Mozzarella', qty: 0.14, unit: 'kg' },
      { ingredientId: 'ing-pizza-sauce', name: 'San Marzano Pizza Sauce', qty: 0.1, unit: 'ltr' },
    ],
    sortOrder: 15,
  },
  {
    id: 'prod-garden-pizza',
    categoryId: 'cat-pizza',
    name: 'Garden Harvest Veggie Pizza',
    nameUr: 'ویجی پیزا',
    description: 'Roasted Roma tomatoes, red onions, olives, fresh mozzarella, and aromatic oregano.',
    price: 1620,
    imageUrl: DEMO_IMAGES.pizza,
    prepTimeMin: 13,
    servings: 2,
    calories: 640,
    proteinG: 24,
    carbsG: 79,
    fatG: 24,
    variants: [
      { id: 'v-10', name: '10" Regular', priceDelta: 0 },
      { id: 'v-14', name: '14" Large', priceDelta: 620 },
    ],
    addons: [{ id: 'a-olives', name: 'Kalamata Olives', price: 180 }],
    recipe: [
      { ingredientId: 'ing-flour', name: 'Tipo 00 Pizza Flour', qty: 0.26, unit: 'kg' },
      { ingredientId: 'ing-mozzarella', name: 'Fresh Mozzarella', qty: 0.12, unit: 'kg' },
      { ingredientId: 'ing-onions', name: 'Red Onions', qty: 0.08, unit: 'kg' },
      { ingredientId: 'ing-pizza-sauce', name: 'San Marzano Pizza Sauce', qty: 0.1, unit: 'ltr' },
    ],
    sortOrder: 16,
  },

  // Pasta (4)
  {
    id: 'prod-alfredo',
    categoryId: 'cat-pasta',
    name: 'Creamy Chicken Alfredo Pasta',
    nameUr: 'چکن الفریڈو پاستا',
    description: 'Bronze-die fettuccine tossed in velvety cream sauce with grilled chicken and cracked pepper.',
    price: 1690,
    imageUrl: DEMO_IMAGES.pasta,
    prepTimeMin: 14,
    servings: 1,
    calories: 640,
    proteinG: 34,
    carbsG: 58,
    fatG: 31,
    variants: [
      { id: 'v-classic', name: 'Classic Serving', priceDelta: 0 },
      { id: 'v-baked', name: 'Cheese Baked (+Mozzarella)', priceDelta: 250 },
    ],
    addons: [{ id: 'a-bread', name: 'Garlic Focaccia', price: 190 }],
    recipe: [
      { ingredientId: 'ing-chicken', name: 'Chicken Breast', qty: 0.15, unit: 'kg' },
      { ingredientId: 'ing-pasta', name: 'Bronze-Die Pasta', qty: 0.14, unit: 'kg' },
      { ingredientId: 'ing-cream', name: 'Heavy Cooking Cream', qty: 0.12, unit: 'ltr' },
      { ingredientId: 'ing-spices', name: 'House Ember Spice Blend', qty: 0.01, unit: 'kg' },
    ],
    sortOrder: 17,
  },
  {
    id: 'prod-carbonara',
    categoryId: 'cat-pasta',
    name: 'Spaghetti alla Carbonara',
    nameUr: 'اسپیگیٹی کاربونارا',
    description: 'Silky cheese and pepper emulsion tossed with artisan spaghetti and toasted herb crumbs.',
    price: 1590,
    imageUrl: DEMO_IMAGES.pasta,
    prepTimeMin: 12,
    servings: 1,
    calories: 540,
    proteinG: 22,
    carbsG: 62,
    fatG: 23,
    variants: [
      { id: 'v-classic', name: 'Classic', priceDelta: 0 },
      { id: 'v-chx', name: 'Add Grilled Chicken', priceDelta: 320 },
    ],
    addons: [{ id: 'a-parm', name: 'Extra Shaved Cheese', price: 190 }],
    recipe: [
      { ingredientId: 'ing-pasta', name: 'Bronze-Die Pasta', qty: 0.14, unit: 'kg' },
      { ingredientId: 'ing-cream', name: 'Heavy Cooking Cream', qty: 0.08, unit: 'ltr' },
    ],
    sortOrder: 18,
  },
  {
    id: 'prod-arrabbiata',
    categoryId: 'cat-pasta',
    name: 'Spicy Tomato Arrabbiata',
    nameUr: 'پینی ارابیاتا',
    description: 'Penne simmered in roasted garlic, chili flakes, Roma tomato sauce, and extra virgin olive oil.',
    price: 1380,
    imageUrl: DEMO_IMAGES.pasta,
    prepTimeMin: 12,
    servings: 1,
    calories: 460,
    proteinG: 14,
    carbsG: 68,
    fatG: 14,
    variants: [{ id: 'v-med', name: 'Medium Spice', priceDelta: 0 }, { id: 'v-hot', name: 'Extra Chili', priceDelta: 0 }],
    addons: [{ id: 'a-chx', name: 'Grilled Chicken Strips', price: 320 }],
    recipe: [
      { ingredientId: 'ing-pasta', name: 'Bronze-Die Pasta', qty: 0.14, unit: 'kg' },
      { ingredientId: 'ing-tomatoes', name: 'Roma Tomatoes', qty: 0.18, unit: 'kg' },
    ],
    sortOrder: 19,
  },
  {
    id: 'prod-pesto-pasta',
    categoryId: 'cat-pasta',
    name: 'Garden Herb Pesto Penne',
    nameUr: 'ہرب پیسٹو پاستا',
    description: 'Aromatic basil-mint emulsion with extra virgin olive oil, toasted crumbs, and cream touch.',
    price: 1520,
    imageUrl: DEMO_IMAGES.pasta,
    prepTimeMin: 12,
    servings: 1,
    calories: 520,
    proteinG: 17,
    carbsG: 60,
    fatG: 24,
    variants: [{ id: 'v-std', name: 'Vegetarian', priceDelta: 0 }, { id: 'v-chx', name: 'With Chicken', priceDelta: 320 }],
    addons: [{ id: 'a-mozz', name: 'Mozzarella Pearls', price: 180 }],
    recipe: [
      { ingredientId: 'ing-pasta', name: 'Bronze-Die Pasta', qty: 0.14, unit: 'kg' },
      { ingredientId: 'ing-olive-oil', name: 'Extra Virgin Olive Oil', qty: 0.03, unit: 'ltr' },
    ],
    sortOrder: 20,
  },

  // Desserts (4)
  {
    id: 'prod-lava-cake',
    categoryId: 'cat-desserts',
    name: 'Molten Chocolate Lava Cake',
    nameUr: 'چاکلیٹ لاوا کیک',
    description: 'Warm dark chocolate cake with a flowing center, vanilla gelato scoop, and fresh berries.',
    price: 890,
    imageUrl: DEMO_IMAGES.dessert,
    prepTimeMin: 12,
    servings: 1,
    calories: 510,
    proteinG: 8,
    carbsG: 56,
    fatG: 28,
    variants: [{ id: 'v-std', name: 'With Vanilla Gelato', priceDelta: 0 }],
    addons: [{ id: 'a-berry', name: 'Extra Berry Compote', price: 150 }],
    recipe: [
      { ingredientId: 'ing-flour', name: 'Tipo 00 Pizza Flour', qty: 0.06, unit: 'kg' },
      { ingredientId: 'ing-sugar', name: 'Fine Cane Sugar', qty: 0.05, unit: 'kg' },
      { ingredientId: 'ing-cream', name: 'Heavy Cooking Cream', qty: 0.05, unit: 'ltr' },
    ],
    sortOrder: 21,
  },
  {
    id: 'prod-tiramisu',
    categoryId: 'cat-desserts',
    name: 'Classic Espresso Tiramisu',
    nameUr: 'تیرامیسو',
    description: 'Espresso-soaked sponge layered with whipped mascarpone cream and dark cocoa dusting.',
    price: 820,
    imageUrl: DEMO_IMAGES.dessert,
    prepTimeMin: 5,
    servings: 1,
    calories: 430,
    proteinG: 7,
    carbsG: 46,
    fatG: 24,
    variants: [{ id: 'v-slice', name: 'Single Slice', priceDelta: 0 }],
    addons: [],
    recipe: [
      { ingredientId: 'ing-coffee', name: 'Espresso Coffee Beans', qty: 0.02, unit: 'kg' },
      { ingredientId: 'ing-cream', name: 'Heavy Cooking Cream', qty: 0.08, unit: 'ltr' },
      { ingredientId: 'ing-sugar', name: 'Fine Cane Sugar', qty: 0.04, unit: 'kg' },
    ],
    sortOrder: 22,
  },
  {
    id: 'prod-cheesecake',
    categoryId: 'cat-desserts',
    name: 'Lotus Baked Cheesecake',
    nameUr: 'چیز کیک',
    description: 'Silky caramelized biscuit cheesecake on a buttery spiced crust.',
    price: 860,
    imageUrl: DEMO_IMAGES.dessert,
    prepTimeMin: 5,
    servings: 1,
    calories: 470,
    proteinG: 7,
    carbsG: 48,
    fatG: 27,
    variants: [{ id: 'v-slice', name: 'Slice', priceDelta: 0 }],
    addons: [{ id: 'a-ice', name: 'Gelato Scoop', price: 210 }],
    recipe: [
      { ingredientId: 'ing-cream', name: 'Heavy Cooking Cream', qty: 0.07, unit: 'ltr' },
      { ingredientId: 'ing-sugar', name: 'Fine Cane Sugar', qty: 0.04, unit: 'kg' },
    ],
    sortOrder: 23,
  },
  {
    id: 'prod-brownie',
    categoryId: 'cat-desserts',
    name: 'Sizzling Walnut Brownie',
    nameUr: 'سزلنگ براؤنی',
    description: 'Fudgy house brownie served hot with vanilla scoop and warm chocolate ganache.',
    price: 740,
    imageUrl: DEMO_IMAGES.dessert,
    prepTimeMin: 8,
    servings: 1,
    calories: 490,
    proteinG: 6,
    carbsG: 54,
    fatG: 26,
    variants: [{ id: 'v-std', name: 'Single Plate', priceDelta: 0 }],
    addons: [],
    recipe: [
      { ingredientId: 'ing-flour', name: 'Tipo 00 Pizza Flour', qty: 0.05, unit: 'kg' },
      { ingredientId: 'ing-sugar', name: 'Fine Cane Sugar', qty: 0.05, unit: 'kg' },
    ],
    sortOrder: 24,
  },

  // Beverages (4)
  {
    id: 'prod-mint-margarita',
    categoryId: 'cat-beverages',
    name: 'Chilled Mint Margarita',
    nameUr: 'منٹ مارگریٹا',
    description: 'Crushed garden mint, fresh lime juice, black salt rim, and sparkling soda.',
    price: 420,
    imageUrl: DEMO_IMAGES.drinks,
    prepTimeMin: 4,
    servings: 1,
    calories: 110,
    proteinG: 1,
    carbsG: 26,
    fatG: 0,
    variants: [
      { id: 'v-glass', name: 'Regular Glass', priceDelta: 0 },
      { id: 'v-pitcher', name: 'Table Pitcher', priceDelta: 960 },
    ],
    addons: [{ id: 'a-ginger', name: 'Fresh Ginger Shot', price: 70 }],
    recipe: [
      { ingredientId: 'ing-mint', name: 'Fresh Garden Mint', qty: 0.3, unit: 'bunch' },
      { ingredientId: 'ing-sugar', name: 'Fine Cane Sugar', qty: 0.02, unit: 'kg' },
    ],
    sortOrder: 25,
  },
  {
    id: 'prod-iced-latte',
    categoryId: 'cat-beverages',
    name: 'Spanish Iced Latte',
    nameUr: 'آئسڈ لاٹے',
    description: 'Double-shot house espresso poured over chilled whole milk and lightly sweetened cream.',
    price: 620,
    imageUrl: DEMO_IMAGES.juice,
    prepTimeMin: 5,
    servings: 1,
    calories: 190,
    proteinG: 6,
    carbsG: 22,
    fatG: 8,
    variants: [{ id: 'v-reg', name: '12 oz', priceDelta: 0 }, { id: 'v-lg', name: '16 oz', priceDelta: 140 }],
    addons: [{ id: 'a-shot', name: 'Extra Espresso Shot', price: 150 }],
    recipe: [
      { ingredientId: 'ing-coffee', name: 'Espresso Coffee Beans', qty: 0.022, unit: 'kg' },
      { ingredientId: 'ing-milk', name: 'Whole Milk', qty: 0.22, unit: 'ltr' },
      { ingredientId: 'ing-sugar', name: 'Fine Cane Sugar', qty: 0.015, unit: 'kg' },
    ],
    sortOrder: 26,
  },
  {
    id: 'prod-cappuccino',
    categoryId: 'cat-beverages',
    name: 'Artisan Cappuccino',
    nameUr: 'کیپوچینو',
    description: 'Velvety micro-foam steamed whole milk balanced with rich double espresso.',
    price: 540,
    imageUrl: DEMO_IMAGES.juice,
    prepTimeMin: 4,
    servings: 1,
    calories: 130,
    proteinG: 6,
    carbsG: 11,
    fatG: 6,
    variants: [{ id: 'v-hot', name: 'Hot Cup', priceDelta: 0 }],
    addons: [],
    recipe: [
      { ingredientId: 'ing-coffee', name: 'Espresso Coffee Beans', qty: 0.02, unit: 'kg' },
      { ingredientId: 'ing-milk', name: 'Whole Milk', qty: 0.18, unit: 'ltr' },
    ],
    sortOrder: 27,
  },
  {
    id: 'prod-sparkling-peach',
    categoryId: 'cat-beverages',
    name: 'Sparkling Peach Iced Tea',
    nameUr: 'پیچ آئسڈ ٹی',
    description: 'Cold-brewed black tea infused with orchard peach nectar, citrus peel, and crushed ice.',
    price: 480,
    imageUrl: DEMO_IMAGES.drinks,
    prepTimeMin: 3,
    servings: 1,
    calories: 120,
    proteinG: 0,
    carbsG: 28,
    fatG: 0,
    variants: [{ id: 'v-reg', name: 'Regular Glass', priceDelta: 0 }],
    addons: [],
    recipe: [{ ingredientId: 'ing-sugar', name: 'Fine Cane Sugar', qty: 0.02, unit: 'kg' }],
    sortOrder: 28,
  },

  // Fresh Juices (4)
  {
    id: 'prod-orange-juice',
    categoryId: 'cat-juices',
    name: 'Fresh Valencia Orange Juice',
    nameUr: 'تازہ اورنج جوس',
    description: 'Cold-pressed daily from sweet seasonal Valencia oranges with zero added sugar.',
    price: 490,
    imageUrl: DEMO_IMAGES.juice,
    prepTimeMin: 4,
    servings: 1,
    calories: 130,
    proteinG: 2,
    carbsG: 30,
    fatG: 0,
    variants: [{ id: 'v-350', name: '350 ml', priceDelta: 0 }, { id: 'v-500', name: '500 ml', priceDelta: 170 }],
    addons: [],
    recipe: [{ ingredientId: 'ing-oranges', name: 'Fresh Valencia Oranges', qty: 0.45, unit: 'kg' }],
    sortOrder: 29,
  },
  {
    id: 'prod-mint-lime',
    categoryId: 'cat-juices',
    name: 'Garden Mint & Lime Cooler',
    nameUr: 'منٹ لائم جوس',
    description: 'Chilled pressed lime juice shaken with crushed mint leaves and mountain spring water.',
    price: 390,
    imageUrl: DEMO_IMAGES.drinks,
    prepTimeMin: 3,
    servings: 1,
    calories: 95,
    proteinG: 0,
    carbsG: 23,
    fatG: 0,
    variants: [{ id: 'v-reg', name: 'Regular Glass', priceDelta: 0 }],
    addons: [],
    recipe: [
      { ingredientId: 'ing-mint', name: 'Fresh Garden Mint', qty: 0.25, unit: 'bunch' },
      { ingredientId: 'ing-sugar', name: 'Fine Cane Sugar', qty: 0.02, unit: 'kg' },
    ],
    sortOrder: 30,
  },
  {
    id: 'prod-citrus-sunrise',
    categoryId: 'cat-juices',
    name: 'Citrus Sunrise Refresher',
    nameUr: 'سائٹرس سن رائز',
    description: 'Layered fresh orange press, mint essence, and sparkling citrus splash over ice.',
    price: 520,
    imageUrl: DEMO_IMAGES.juice,
    prepTimeMin: 4,
    servings: 1,
    calories: 140,
    proteinG: 1,
    carbsG: 33,
    fatG: 0,
    variants: [{ id: 'v-reg', name: 'Regular Glass', priceDelta: 0 }],
    addons: [],
    recipe: [
      { ingredientId: 'ing-oranges', name: 'Fresh Valencia Oranges', qty: 0.35, unit: 'kg' },
      { ingredientId: 'ing-mint', name: 'Fresh Garden Mint', qty: 0.15, unit: 'bunch' },
    ],
    sortOrder: 31,
  },
  {
    id: 'prod-avocado-bowl',
    categoryId: 'cat-juices',
    name: 'Green Vitality Juice Blend',
    nameUr: 'گرین جوس',
    description: 'Crisp cucumber, fresh mint, green apple, and squeezed citrus pressed to order.',
    price: 590,
    imageUrl: DEMO_IMAGES.drinks,
    prepTimeMin: 5,
    servings: 1,
    calories: 115,
    proteinG: 2,
    carbsG: 26,
    fatG: 1,
    variants: [{ id: 'v-reg', name: 'Regular Glass', priceDelta: 0 }],
    addons: [{ id: 'a-ginger', name: 'Ginger Boost', price: 80 }],
    recipe: [
      { ingredientId: 'ing-mint', name: 'Fresh Garden Mint', qty: 0.25, unit: 'bunch' },
      { ingredientId: 'ing-oranges', name: 'Fresh Valencia Oranges', qty: 0.2, unit: 'kg' },
    ],
    sortOrder: 32,
  },
];

const TABLES = [
  { id: 'tbl-1', code: 'T-01', label: 'Window Olive Table', capacity: 2, zone: 'Main Hall', status: 'available' as const, qrSlug: 't-01' },
  { id: 'tbl-2', code: 'T-02', label: 'Courtyard Bistro 2', capacity: 2, zone: 'Courtyard', status: 'occupied' as const, qrSlug: 't-02' },
  { id: 'tbl-3', code: 'T-03', label: 'Ember Hearth Booth', capacity: 4, zone: 'Main Hall', status: 'occupied' as const, qrSlug: 't-03' },
  { id: 'tbl-4', code: 'T-04', label: 'Terrace Corner', capacity: 4, zone: 'Terrace', status: 'available' as const, qrSlug: 't-04' },
  { id: 'tbl-5', code: 'T-05', label: 'Garden Canopy 4', capacity: 4, zone: 'Courtyard', status: 'reserved' as const, qrSlug: 't-05' },
  { id: 'tbl-6', code: 'T-06', label: 'Family Olive Table', capacity: 6, zone: 'Main Hall', status: 'reserved' as const, qrSlug: 't-06' },
  { id: 'tbl-7', code: 'T-07', label: 'Terrace Lounge 6', capacity: 6, zone: 'Terrace', status: 'available' as const, qrSlug: 't-07' },
  { id: 'tbl-8', code: 'T-08', label: 'Chef Pass Counter', capacity: 2, zone: 'Kitchen Bar', status: 'available' as const, qrSlug: 't-08' },
  { id: 'tbl-9', code: 'T-09', label: 'Sunroom Table 4', capacity: 4, zone: 'Main Hall', status: 'available' as const, qrSlug: 't-09' },
  { id: 'tbl-10', code: 'T-10', label: 'Private Dining Alcove', capacity: 8, zone: 'Private', status: 'reserved' as const, qrSlug: 't-10' },
];

const CUSTOMERS_SEED = [
  { id: 'cust-01', name: 'Sana Siddiqui', phone: '0300-5550101', email: 'sana.demo@example.pk', notes: 'Prefers medium spice and window tables.' },
  { id: 'cust-02', name: 'Omar Farooq', phone: '0300-5550102', email: 'omar.demo@example.pk', notes: 'Frequent takeaway lunch regular.' },
  { id: 'cust-03', name: 'Hina Kamran', phone: '0300-5550103', email: 'hina.demo@example.pk', notes: 'Books family booth T-06 for weekends.' },
  { id: 'cust-04', name: 'Usman Qureshi', phone: '0300-5550104', email: 'usman.demo@example.pk', notes: 'No peanuts.' },
  { id: 'cust-05', name: 'Mariam Javed', phone: '0300-5550105', email: 'mariam.demo@example.pk', notes: 'Loves wood-fired pizza and iced latte.' },
  { id: 'cust-06', name: 'Tariq Mahmood', phone: '0300-5550106', email: 'tariq.demo@example.pk', notes: 'Corporate delivery orders.' },
  { id: 'cust-07', name: 'Nadia Hussain', phone: '0300-5550107', email: 'nadia.demo@example.pk', notes: 'Vegetarian pasta preferred.' },
  { id: 'cust-08', name: 'Bilal Tariq', phone: '0300-5550108', email: 'bilal.demo@example.pk', notes: 'Burger combo enthusiast.' },
  { id: 'cust-09', name: 'Ayesha Raza', phone: '0300-5550109', email: 'ayesha.demo@example.pk', notes: 'Enjoys afternoon espresso and cake.' },
  { id: 'cust-10', name: 'Salman Akhtar', phone: '0300-5550110', email: 'salman.demo@example.pk', notes: 'Hosts monthly client dinners.' },
  { id: 'cust-11', name: 'Zoya Malik', phone: '0300-5550111', email: 'zoya.demo@example.pk', notes: 'QR menu dine-in guest.' },
  { id: 'cust-12', name: 'Hamza Nawaz', phone: '0300-5550112', email: 'hamza.demo@example.pk', notes: 'Prefers terrace seating.' },
  { id: 'cust-13', name: 'Fariha Sheikh', phone: '0300-5550113', email: 'fariha.demo@example.pk', notes: 'Requests extra garlic aioli.' },
  { id: 'cust-14', name: 'Kamran Ashraf', phone: '0300-5550114', email: 'kamran.demo@example.pk', notes: 'Weekend family karahi order.' },
  { id: 'cust-15', name: 'Mehwish Butt', phone: '0300-5550115', email: 'mehwish.demo@example.pk', notes: 'Fresh juice fan.' },
  { id: 'cust-16', name: 'Danish Ali', phone: '0300-5550116', email: 'danish.demo@example.pk', notes: 'Window seat for two.' },
  { id: 'cust-17', name: 'Rabia Saeed', phone: '0300-5550117', email: 'rabia.demo@example.pk', notes: 'Frequent dessert add-on guest.' },
  { id: 'cust-18', name: 'Adil Rehman', phone: '0300-5550118', email: 'adil.demo@example.pk', notes: 'Takeaway evening orders.' },
];

interface OrderBlueprint {
  num: string;
  source: 'pos' | 'qr_menu';
  orderType: OrderType;
  status: OrderStatus;
  paymentStatus: 'unpaid' | 'paid' | 'refunded';
  paymentMethod?: PaymentMethod;
  customerId?: string;
  tableId?: string;
  discount?: number;
  discountReason?: string;
  notes?: string;
  daysAgo: number;
  hour: number;
  lines: { productId: string; qty: number; variantName?: string }[];
  trackingToken?: string;
}

const ORDERS_BLUEPRINT: OrderBlueprint[] = [
  // Pending (3) — includes 2 live QR orders with valid tracking tokens!
  {
    num: '1030', source: 'qr_menu', orderType: 'dine_in', status: 'pending', paymentStatus: 'unpaid',
    customerId: 'cust-11', tableId: 'tbl-2', daysAgo: 0, hour: 15, notes: 'Less ice in orange juice',
    trackingToken: 'a1b2c3d4e5f60718293a4b5c6d7e8f901122334455667788',
    lines: [{ productId: 'prod-margherita', qty: 1 }, { productId: 'prod-orange-juice', qty: 2 }],
  },
  {
    num: '1029', source: 'qr_menu', orderType: 'delivery', status: 'pending', paymentStatus: 'unpaid',
    customerId: 'cust-05', daysAgo: 0, hour: 15, notes: 'Call on arrival at gate',
    trackingToken: 'f0e1d2c3b4a5968778695a4b3c2d1e0f9988776655443322',
    lines: [{ productId: 'prod-tikka-pizza', qty: 1, variantName: '14" Large' }, { productId: 'prod-fries', qty: 1 }],
  },
  {
    num: '1028', source: 'pos', orderType: 'takeaway', status: 'pending', paymentStatus: 'unpaid',
    customerId: 'cust-18', daysAgo: 0, hour: 14,
    lines: [{ productId: 'prod-chicken-burger', qty: 2 }, { productId: 'prod-mint-margarita', qty: 2 }],
  },
  // Confirmed (3)
  {
    num: '1027', source: 'pos', orderType: 'dine_in', status: 'confirmed', paymentStatus: 'unpaid',
    customerId: 'cust-01', tableId: 'tbl-3', daysAgo: 0, hour: 14,
    lines: [{ productId: 'prod-alfredo', qty: 1 }, { productId: 'prod-cappuccino', qty: 2 }],
  },
  {
    num: '1026', source: 'qr_menu', orderType: 'takeaway', status: 'confirmed', paymentStatus: 'unpaid',
    customerId: 'cust-12', daysAgo: 0, hour: 13,
    lines: [{ productId: 'prod-beef-burger', qty: 1 }, { productId: 'prod-fries', qty: 1 }],
  },
  {
    num: '1025', source: 'pos', orderType: 'delivery', status: 'confirmed', paymentStatus: 'unpaid',
    customerId: 'cust-06', daysAgo: 0, hour: 13,
    lines: [{ productId: 'prod-karahi', qty: 1, variantName: 'Full (1kg)' }, { productId: 'prod-mint-lime', qty: 3 }],
  },
  // Preparing (3)
  {
    num: '1024', source: 'pos', orderType: 'dine_in', status: 'preparing', paymentStatus: 'unpaid',
    customerId: 'cust-08', tableId: 'tbl-4', daysAgo: 0, hour: 13, notes: 'Extra crispy fries',
    lines: [{ productId: 'prod-beef-burger', qty: 2 }, { productId: 'prod-wings', qty: 1 }],
  },
  {
    num: '1023', source: 'qr_menu', orderType: 'dine_in', status: 'preparing', paymentStatus: 'unpaid',
    customerId: 'cust-13', tableId: 'tbl-1', daysAgo: 0, hour: 12,
    lines: [{ productId: 'prod-carbonara', qty: 1 }, { productId: 'prod-garlic-bread', qty: 1 }, { productId: 'prod-iced-latte', qty: 1 }],
  },
  {
    num: '1022', source: 'pos', orderType: 'takeaway', status: 'preparing', paymentStatus: 'paid', paymentMethod: 'easypaisa',
    customerId: 'cust-02', daysAgo: 0, hour: 12,
    lines: [{ productId: 'prod-club-sandwich', qty: 2 }, { productId: 'prod-orange-juice', qty: 2 }],
  },
  // Ready (3)
  {
    num: '1021', source: 'pos', orderType: 'takeaway', status: 'ready', paymentStatus: 'paid', paymentMethod: 'cash',
    customerId: 'cust-09', daysAgo: 0, hour: 12,
    lines: [{ productId: 'prod-tiramisu', qty: 2 }, { productId: 'prod-cappuccino', qty: 2 }],
  },
  {
    num: '1020', source: 'pos', orderType: 'dine_in', status: 'ready', paymentStatus: 'unpaid',
    customerId: 'cust-16', tableId: 'tbl-8', daysAgo: 0, hour: 11,
    lines: [{ productId: 'prod-salmon', qty: 1 }, { productId: 'prod-citrus-sunrise', qty: 1 }],
  },
  {
    num: '1019', source: 'qr_menu', orderType: 'delivery', status: 'ready', paymentStatus: 'paid', paymentMethod: 'jazzcash',
    customerId: 'cust-15', daysAgo: 0, hour: 11,
    lines: [{ productId: 'prod-pepperoni-pizza', qty: 1 }, { productId: 'prod-avocado-bowl', qty: 2 }],
  },
  // Out for delivery (2)
  {
    num: '1018', source: 'pos', orderType: 'delivery', status: 'out_for_delivery', paymentStatus: 'paid', paymentMethod: 'card',
    customerId: 'cust-04', daysAgo: 0, hour: 11,
    lines: [{ productId: 'prod-biryani', qty: 2 }, { productId: 'prod-mint-margarita', qty: 2 }],
  },
  {
    num: '1017', source: 'qr_menu', orderType: 'delivery', status: 'out_for_delivery', paymentStatus: 'unpaid',
    customerId: 'cust-17', daysAgo: 0, hour: 10,
    lines: [{ productId: 'prod-lava-cake', qty: 1 }, { productId: 'prod-iced-latte', qty: 2 }],
  },
  // Completed (14) spread across today .. 27 days ago
  {
    num: '1016', source: 'pos', orderType: 'dine_in', status: 'completed', paymentStatus: 'paid', paymentMethod: 'card',
    customerId: 'cust-01', tableId: 'tbl-2', daysAgo: 0, hour: 10, discount: 200, discountReason: 'Loyalty member',
    lines: [{ productId: 'prod-karahi', qty: 1 }, { productId: 'prod-mint-margarita', qty: 2 }],
  },
  {
    num: '1015', source: 'pos', orderType: 'dine_in', status: 'completed', paymentStatus: 'paid', paymentMethod: 'card',
    customerId: 'cust-03', tableId: 'tbl-6', daysAgo: 1, hour: 20, discount: 350, discountReason: 'Family dining offer',
    lines: [{ productId: 'prod-salmon', qty: 2 }, { productId: 'prod-alfredo', qty: 1 }, { productId: 'prod-lava-cake', qty: 1 }],
  },
  {
    num: '1014', source: 'qr_menu', orderType: 'takeaway', status: 'completed', paymentStatus: 'paid', paymentMethod: 'easypaisa',
    customerId: 'cust-02', daysAgo: 1, hour: 14,
    lines: [{ productId: 'prod-chicken-burger', qty: 2 }, { productId: 'prod-fries', qty: 1 }],
  },
  {
    num: '1013', source: 'pos', orderType: 'dine_in', status: 'completed', paymentStatus: 'paid', paymentMethod: 'cash',
    customerId: 'cust-10', tableId: 'tbl-10', daysAgo: 2, hour: 21, discount: 500, discountReason: 'Corporate host',
    lines: [{ productId: 'prod-karahi', qty: 1, variantName: 'Full (1kg)' }, { productId: 'prod-tikka-pizza', qty: 2 }, { productId: 'prod-mint-margarita', qty: 4 }],
  },
  {
    num: '1012', source: 'pos', orderType: 'takeaway', status: 'completed', paymentStatus: 'paid', paymentMethod: 'cash',
    customerId: 'cust-04', daysAgo: 3, hour: 19,
    lines: [{ productId: 'prod-carbonara', qty: 1 }, { productId: 'prod-garlic-bread', qty: 1 }],
  },
  {
    num: '1011', source: 'pos', orderType: 'delivery', status: 'completed', paymentStatus: 'paid', paymentMethod: 'bank',
    customerId: 'cust-06', daysAgo: 4, hour: 20,
    lines: [{ productId: 'prod-margherita', qty: 2 }, { productId: 'prod-wings', qty: 2 }],
  },
  {
    num: '1010', source: 'pos', orderType: 'dine_in', status: 'completed', paymentStatus: 'paid', paymentMethod: 'card',
    customerId: 'cust-07', tableId: 'tbl-4', daysAgo: 5, hour: 18,
    lines: [{ productId: 'prod-arrabbiata', qty: 1 }, { productId: 'prod-garden-pizza', qty: 1 }, { productId: 'prod-orange-juice', qty: 2 }],
  },
  {
    num: '1009', source: 'qr_menu', orderType: 'dine_in', status: 'completed', paymentStatus: 'paid', paymentMethod: 'jazzcash',
    customerId: 'cust-14', tableId: 'tbl-6', daysAgo: 6, hour: 19,
    lines: [{ productId: 'prod-grilled-chicken', qty: 2 }, { productId: 'prod-cheesecake', qty: 2 }],
  },
  {
    num: '1008', source: 'pos', orderType: 'takeaway', status: 'completed', paymentStatus: 'paid', paymentMethod: 'cash',
    customerId: 'cust-08', daysAgo: 8, hour: 15,
    lines: [{ productId: 'prod-beef-burger', qty: 2 }, { productId: 'prod-sparkling-peach', qty: 2 }],
  },
  {
    num: '1007', source: 'pos', orderType: 'dine_in', status: 'completed', paymentStatus: 'paid', paymentMethod: 'card',
    customerId: 'cust-09', tableId: 'tbl-1', daysAgo: 11, hour: 16,
    lines: [{ productId: 'prod-bruschetta', qty: 1 }, { productId: 'prod-brownie', qty: 1 }, { productId: 'prod-iced-latte', qty: 2 }],
  },
  {
    num: '1006', source: 'pos', orderType: 'delivery', status: 'completed', paymentStatus: 'paid', paymentMethod: 'easypaisa',
    customerId: 'cust-05', daysAgo: 14, hour: 20,
    lines: [{ productId: 'prod-panini', qty: 2 }, { productId: 'prod-fries', qty: 1 }, { productId: 'prod-citrus-sunrise', qty: 2 }],
  },
  {
    num: '1005', source: 'pos', orderType: 'dine_in', status: 'completed', paymentStatus: 'paid', paymentMethod: 'card',
    customerId: 'cust-03', tableId: 'tbl-5', daysAgo: 18, hour: 20,
    lines: [{ productId: 'prod-pesto-pasta', qty: 2 }, { productId: 'prod-salmon', qty: 1 }, { productId: 'prod-tiramisu', qty: 1 }],
  },
  {
    num: '1004', source: 'pos', orderType: 'takeaway', status: 'completed', paymentStatus: 'paid', paymentMethod: 'cash',
    customerId: 'cust-12', daysAgo: 22, hour: 13,
    lines: [{ productId: 'prod-biryani', qty: 2 }, { productId: 'prod-orange-juice', qty: 2 }],
  },
  {
    num: '1003', source: 'pos', orderType: 'dine_in', status: 'completed', paymentStatus: 'paid', paymentMethod: 'card',
    customerId: 'cust-10', tableId: 'tbl-10', daysAgo: 26, hour: 21, discount: 400, discountReason: 'VIP table',
    lines: [{ productId: 'prod-beef-burger', qty: 2 }, { productId: 'prod-alfredo', qty: 1 }, { productId: 'prod-lava-cake', qty: 2 }],
  },
  // Cancelled (2) — strictly unpaid, no inventory deducted
  {
    num: '1002', source: 'qr_menu', orderType: 'delivery', status: 'cancelled', paymentStatus: 'unpaid',
    customerId: 'cust-18', daysAgo: 2, hour: 17, notes: 'Customer requested cancellation before prep',
    lines: [{ productId: 'prod-margherita', qty: 1 }, { productId: 'prod-fries', qty: 1 }],
  },
  {
    num: '1001', source: 'pos', orderType: 'takeaway', status: 'cancelled', paymentStatus: 'unpaid',
    customerId: 'cust-17', daysAgo: 9, hour: 16, notes: 'Duplicate ticket voided',
    lines: [{ productId: 'prod-chicken-burger', qty: 1 }],
  },
];

function shiftIsoDate(baseIso: string, deltaDays: number): string {
  const [y, m, d] = baseIso.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + deltaDays);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

interface PendingOp {
  kind: 'set' | 'delete';
  ref: DocumentReference;
  data?: Record<string, unknown>;
}

async function commitOpsInChunks(ops: PendingOp[], chunkSize = 350): Promise<void> {
  for (let i = 0; i < ops.length; i += chunkSize) {
    const batch = writeBatch(db);
    for (const op of ops.slice(i, i + chunkSize)) {
      if (op.kind === 'delete') {
        batch.delete(op.ref);
      } else if (op.data) {
        batch.set(op.ref, op.data);
      }
    }
    await batch.commit();
  }
}

export async function seedOliveKitchenDemo(
  ownerUid: string,
  ownerEmail: string,
  ownerName: string,
  targetRestaurantId: string = DEMO_RESTAURANT_ID
): Promise<DemoSeedSummary> {
  const rid = targetRestaurantId;
  const now = serverTimestamp();
  const actorLabel = ownerName || 'Showcase Owner';

  // Fetch existing restaurant to avoid silently overwriting a real custom slug/name if different
  let slug = DEMO_RESTAURANT_SLUG;
  let existingRestExists = false;
  try {
    const existingSnap = await getDoc(doc(db, 'restaurants', rid));
    if (existingSnap.exists()) {
      existingRestExists = true;
      const existingData = existingSnap.data();
      if (typeof existingData.slug === 'string' && existingData.slug.length > 0) {
        slug = existingData.slug;
      }
    }
  } catch {
    // First-time seed; restaurant root does not exist yet
  }

  // Safely identify existing DEMO-only documents (never delete real non-demo records!)
  const mutableCollections = ['categories', 'products', 'tables', 'ingredients', 'orders', 'expenses', 'reservations', 'customers'];
  const demoPrefixes: Record<string, string[]> = {
    categories: ['cat-'],
    products: ['prod-'],
    tables: ['tbl-'],
    ingredients: ['ing-'],
    orders: ['ord-demo-'],
    expenses: ['exp-demo-'],
    reservations: ['res-demo-'],
    customers: ['cust-'],
  };

  const cleanupOps: PendingOp[] = [];
  for (const sub of mutableCollections) {
    try {
      const snap = await getDocs(
        query(collection(db, 'restaurants', rid, sub), where('restaurantId', '==', rid), limit(250))
      );
      snap.forEach((d) => {
        const data = d.data();
        const prefixes = demoPrefixes[sub] || [];
        const isSeedId = prefixes.some((p) => d.id.startsWith(p));
        if (data.isDemo === true || isSeedId) {
          cleanupOps.push({ kind: 'delete', ref: d.ref });
        }
      });
    } catch {
      // Tenant or subcollection may not exist yet
    }
  }

  // Track existing immutable ledger IDs so re-running never violates allow update: if false
  const existingImmutable = new Set<string>();
  for (const immCol of ['stockMovements', 'loyaltyTransactions', 'auditLogs']) {
    try {
      const snap = await getDocs(
        query(collection(db, 'restaurants', rid, immCol), where('restaurantId', '==', rid), limit(300))
      );
      snap.forEach((d) => existingImmutable.add(`${immCol}/${d.id}`));
    } catch {
      // Subcollection empty or tenant not yet created
    }
  }

  if (cleanupOps.length > 0) {
    await commitOpsInChunks(cleanupOps, 350);
  }

  // 1) Restaurant root + staff + categories + products + tables + public menu
  const ops1: PendingOp[] = [];

  if (!existingRestExists || rid === DEMO_RESTAURANT_ID) {
    ops1.push({
      kind: 'set',
      ref: doc(db, 'restaurants', rid),
      data: {
        id: rid,
        name: DEMO_RESTAURANT_NAME,
        slug,
        logoUrl: DEMO_IMAGES.karahi,
        coverUrl: DEMO_IMAGES.cover,
        address: '18-C Meadowbrook Boulevard, Demo District, Lahore',
        phone: '+92 300 5550192',
        currency: 'PKR',
        timezone: 'Asia/Karachi',
        taxRate: TAX_RATE,
        serviceChargeRate: 0,
        onlineOrderingEnabled: true,
        reservationsEnabled: true,
        operatingHours: '12:00 PM – 11:30 PM Daily',
        secondaryLanguage: 'Urdu',
        subscriptionPlan: 'growth',
        status: 'active',
        isDemo: true,
        ownerUid,
        loyaltyEarnPer100: LOYALTY_EARN_PER_100,
        loyaltyRedeemValue: 2,
        createdAt: now,
        updatedAt: now,
      },
    });
  }

  // Valid Firestore member roles only (owner, manager, cashier, kitchen — zero fake passwords!)
  const staff = [
    { uid: ownerUid, email: ownerEmail, displayName: actorLabel, role: 'owner' as const },
    { uid: 'staff-manager-demo', email: 'manager.demo@oliveember.example', displayName: 'Hassan Raza', role: 'manager' as const },
    { uid: 'staff-cashier-demo', email: 'cashier.demo@oliveember.example', displayName: 'Zainab Tariq', role: 'cashier' as const },
    { uid: 'staff-kitchen-demo', email: 'kitchen.demo@oliveember.example', displayName: 'Chef Bilal Ahmed', role: 'kitchen' as const },
  ];
  for (const s of staff) {
    ops1.push({
      kind: 'set',
      ref: doc(db, 'restaurants', rid, 'members', s.uid),
      data: {
        ...s,
        restaurantId: rid,
        status: 'active',
        createdAt: now,
        updatedAt: now,
      },
    });
  }

  // Categories (note: firestore.rules forbids isDemo on categories)
  for (const cat of CATEGORIES) {
    ops1.push({
      kind: 'set',
      ref: doc(db, 'restaurants', rid, 'categories', cat.id),
      data: {
        ...cat,
        restaurantId: rid,
        active: true,
        createdAt: now,
        updatedAt: now,
      },
    });
  }

  // Products
  for (const prod of PRODUCTS) {
    ops1.push({
      kind: 'set',
      ref: doc(db, 'restaurants', rid, 'products', prod.id),
      data: {
        ...prod,
        restaurantId: rid,
        available: true,
        isDemo: true,
        createdAt: now,
        updatedAt: now,
      },
    });
  }

  // Tables
  for (const tbl of TABLES) {
    ops1.push({
      kind: 'set',
      ref: doc(db, 'restaurants', rid, 'tables', tbl.id),
      data: {
        ...tbl,
        restaurantId: rid,
        createdAt: now,
        updatedAt: now,
      },
    });
  }

  // Zero-PII Public QR Menu projection
  const publicMenu: PublicMenu = {
    slug,
    restaurantId: rid,
    name: DEMO_RESTAURANT_NAME,
    coverUrl: DEMO_IMAGES.cover,
    address: '18-C Meadowbrook Boulevard, Demo District, Lahore',
    phone: '+92 300 5550192',
    currency: 'PKR',
    taxRate: TAX_RATE,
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
  ops1.push({
    kind: 'set',
    ref: doc(db, 'public_menus', slug),
    data: publicMenu as unknown as Record<string, unknown>,
  });

  await commitOpsInChunks(ops1, 350);

  // 2) Interconnected Orders + Derived Inventory Ledger + Derived Customer Totals/Loyalty
  const productMap = new Map(PRODUCTS.map((p) => [p.id, p]));
  const tableMap = new Map(TABLES.map((t) => [t.id, t]));
  const customerMap = new Map(CUSTOMERS_SEED.map((c) => [c.id, c]));

  // Running stock balance tracker
  const stockBalances = new Map<string, number>();
  const stockMovementsToCreate: Record<string, unknown>[] = [];

  for (const ing of INGREDIENTS_SEED) {
    let bal = ing.openingStock;
    const openId = `mv-demo-open-${ing.id}`;
    stockMovementsToCreate.push({
      id: openId,
      restaurantId: rid,
      ingredientId: ing.id,
      ingredientName: ing.name,
      type: 'opening',
      qtyChange: Number(bal.toFixed(3)),
      unit: ing.unit,
      balanceAfter: Number(bal.toFixed(3)),
      note: 'Opening showcase stock balance',
      createdByUid: ownerUid,
      createdAt: now,
    });
    if (ing.purchaseQty) {
      bal = Number((bal + ing.purchaseQty).toFixed(3));
      stockMovementsToCreate.push({
        id: `mv-demo-buy-${ing.id}`,
        restaurantId: rid,
        ingredientId: ing.id,
        ingredientName: ing.name,
        type: 'purchase',
        qtyChange: ing.purchaseQty,
        unit: ing.unit,
        balanceAfter: bal,
        note: `Supplier delivery (${ing.supplier})`,
        createdByUid: ownerUid,
        createdAt: now,
      });
    }
    if (ing.adjustmentQty) {
      bal = Math.max(0, Number((bal + ing.adjustmentQty).toFixed(3)));
      stockMovementsToCreate.push({
        id: `mv-demo-adj-${ing.id}`,
        restaurantId: rid,
        ingredientId: ing.id,
        ingredientName: ing.name,
        type: 'adjustment',
        qtyChange: ing.adjustmentQty,
        unit: ing.unit,
        balanceAfter: bal,
        note: 'Kitchen physical count audit adjustment',
        createdByUid: ownerUid,
        createdAt: now,
      });
    }
    stockBalances.set(ing.id, bal);
  }

  // Running customer aggregate tracker
  const customerStats = new Map<
    string,
    { totalSpent: number; ordersCount: number; loyaltyPoints: number; lastOrderAt?: string }
  >();
  for (const c of CUSTOMERS_SEED) {
    customerStats.set(c.id, { totalSpent: 0, ordersCount: 0, loyaltyPoints: 0 });
  }

  const loyaltyTxsToCreate: Record<string, unknown>[] = [];
  const ordersOps: PendingOp[] = [];
  let trackingLinksCreated = 0;

  for (const bp of ORDERS_BLUEPRINT) {
    const orderId = `ord-demo-${bp.num}`;
    const orderNumber = `OE-${bp.num}`;
    const orderedAt =
      bp.daysAgo === 0 && bp.hour >= 14
        ? new Date(Date.now() - Math.max(4, (16 - bp.hour) * 18) * 60000).toISOString()
        : daysAgoIso(bp.daysAgo, bp.hour);

    const items: OrderItemSnapshot[] = bp.lines.map((line) => {
      const prod = productMap.get(line.productId)!;
      const variant = prod.variants.find((v) => v.name === line.variantName);
      const variantDelta = variant ? variant.priceDelta : 0;
      const lineTotal = Math.round((prod.price + variantDelta) * line.qty);
      return {
        productId: prod.id,
        productName: prod.name,
        productNameUr: prod.nameUr,
        unitPrice: prod.price,
        qty: line.qty,
        ...(variant ? { variantName: variant.name, variantDelta } : {}),
        lineTotal,
      };
    });

    const discountAmount = bp.discount || 0;
    const math = calculateOrderTotals(items, discountAmount, TAX_RATE);
    const shouldDeduct =
      bp.status !== 'cancelled' && (bp.paymentStatus === 'paid' || bp.status === 'completed');
    const shouldAwardLoyalty =
      Boolean(bp.customerId) &&
      bp.status !== 'cancelled' &&
      (bp.paymentStatus === 'paid' || bp.status === 'completed');

    const cust = bp.customerId ? customerMap.get(bp.customerId) : undefined;
    const tbl = bp.tableId ? tableMap.get(bp.tableId) : undefined;

    // Build realistic chronological status history
    const history: OrderHistoryEvent[] = [
      { status: 'pending', at: orderedAt, actor: bp.source === 'qr_menu' ? cust?.name || 'QR Guest' : actorLabel, note: bp.source === 'qr_menu' ? 'Submitted via QR digital menu' : 'Created at POS' },
    ];
    if (bp.status === 'cancelled') {
      history.push({ status: 'cancelled', at: orderedAt, actor: actorLabel, note: bp.notes || 'Order cancelled' });
    } else {
      const seq: OrderStatus[] = ['confirmed', 'preparing', 'ready', 'out_for_delivery', 'completed'];
      const targetIdx = seq.indexOf(bp.status);
      if (targetIdx >= 0) {
        for (let i = 0; i <= targetIdx; i++) {
          if (seq[i] === 'out_for_delivery' && bp.orderType !== 'delivery') continue;
          history.push({ status: seq[i], at: orderedAt, actor: i >= 1 && i <= 2 ? 'Chef Bilal Ahmed' : actorLabel });
        }
      }
    }

    // Apply real recipe deductions to stockBalances & stockMovements
    if (shouldDeduct) {
      for (const item of items) {
        const prod = productMap.get(item.productId);
        if (!prod?.recipe) continue;
        for (const r of prod.recipe) {
          const prevBal = stockBalances.get(r.ingredientId);
          if (prevBal === undefined) continue;
          const deduction = Number((r.qty * item.qty).toFixed(3));
          const nextBal = Math.max(0, Number((prevBal - deduction).toFixed(3)));
          stockBalances.set(r.ingredientId, nextBal);
          stockMovementsToCreate.push({
            id: `mv-demo-ord-${bp.num}-${r.ingredientId}`,
            restaurantId: rid,
            ingredientId: r.ingredientId,
            ingredientName: r.name,
            type: 'order_deduction',
            qtyChange: -deduction,
            unit: r.unit,
            balanceAfter: nextBal,
            referenceOrderId: orderId,
            note: `Auto-deducted for ${orderNumber}`,
            createdByUid: ownerUid,
            createdAt: now,
          });
        }
      }
    }

    // Apply exact customer aggregates & loyalty ledger entries
    if (cust && bp.status !== 'cancelled') {
      const stats = customerStats.get(cust.id)!;
      stats.ordersCount += 1;
      if (!stats.lastOrderAt || orderedAt > stats.lastOrderAt) {
        stats.lastOrderAt = orderedAt;
      }
      if (shouldAwardLoyalty) {
        stats.totalSpent += math.total;
        const earned = Math.floor((math.total / 100) * LOYALTY_EARN_PER_100);
        if (earned > 0) {
          stats.loyaltyPoints += earned;
          loyaltyTxsToCreate.push({
            id: `ltx-demo-${bp.num}`,
            restaurantId: rid,
            customerId: cust.id,
            customerName: cust.name,
            orderId,
            type: 'earn',
            points: earned,
            balanceAfter: stats.loyaltyPoints,
            note: `Earned on ${orderNumber}`,
            createdByUid: ownerUid,
            createdAt: now,
          });
        }
      }
    }

    const orderDoc: Record<string, unknown> = {
      id: orderId,
      orderNumber,
      restaurantId: rid,
      source: bp.source,
      orderType: bp.orderType,
      items,
      subtotal: math.subtotal,
      discountAmount: math.discountAmount,
      taxRate: TAX_RATE,
      taxAmount: math.taxAmount,
      total: math.total,
      paymentStatus: bp.paymentStatus,
      status: bp.status,
      inventoryDeducted: shouldDeduct,
      loyaltyPointsAwarded: shouldAwardLoyalty,
      loyaltyPointsRedeemed: 0,
      orderedAt,
      history,
      createdByUid: ownerUid,
      isDemo: true,
      createdAt: now,
      updatedAt: now,
    };
    if (bp.discountReason) orderDoc.discountReason = bp.discountReason;
    if (bp.paymentMethod) orderDoc.paymentMethod = bp.paymentMethod;
    if (bp.notes) orderDoc.notes = bp.notes;
    if (tbl) {
      orderDoc.tableId = tbl.id;
      orderDoc.tableCode = tbl.code;
    }
    if (cust) {
      orderDoc.customerId = cust.id;
      orderDoc.customerName = cust.name;
      orderDoc.customerPhone = cust.phone;
      if (bp.orderType === 'delivery') {
        orderDoc.customerAddress = 'House 14, Street 6, Demo District, Lahore';
      }
    }
    if (bp.trackingToken && bp.source === 'qr_menu' && bp.status === 'pending' && bp.paymentStatus === 'unpaid') {
      orderDoc.trackingToken = bp.trackingToken;
      let trackingExists = false;
      try {
        const tSnap = await getDoc(doc(db, 'order_tracking', bp.trackingToken));
        trackingExists = tSnap.exists();
      } catch {
        trackingExists = false;
      }
      if (!trackingExists) {
        trackingLinksCreated += 1;
        ordersOps.push({
          kind: 'set',
          ref: doc(db, 'order_tracking', bp.trackingToken),
          data: {
            token: bp.trackingToken,
            restaurantId: rid,
            restaurantName: DEMO_RESTAURANT_NAME,
            restaurantSlug: slug,
            restaurantPhone: '+92 300 5550192',
            currency: 'PKR',
            orderId,
            orderNumber,
            orderType: bp.orderType,
            ...(tbl ? { tableCode: tbl.code } : {}),
            items,
            subtotal: math.subtotal,
            discountAmount: math.discountAmount,
            taxRate: TAX_RATE,
            taxAmount: math.taxAmount,
            total: math.total,
            paymentStatus: 'unpaid',
            status: 'pending',
            ...(bp.notes ? { notes: bp.notes } : {}),
            orderedAt,
            history,
            updatedAt: now,
          },
        });
      }
    }

    ordersOps.push({
      kind: 'set',
      ref: doc(db, 'restaurants', rid, 'orders', orderId),
      data: orderDoc,
    });
  }

  // Write final reconciled Ingredients (matching stockMovements exactly!)
  let lowStockIngredients = 0;
  for (const ing of INGREDIENTS_SEED) {
    const finalStock = Number((stockBalances.get(ing.id) ?? ing.openingStock).toFixed(3));
    if (finalStock <= ing.lowStockThreshold) lowStockIngredients += 1;
    ordersOps.push({
      kind: 'set',
      ref: doc(db, 'restaurants', rid, 'ingredients', ing.id),
      data: {
        id: ing.id,
        restaurantId: rid,
        name: ing.name,
        unit: ing.unit,
        currentStock: finalStock,
        lowStockThreshold: ing.lowStockThreshold,
        costPerUnit: ing.costPerUnit,
        supplier: ing.supplier,
        isDemo: true,
        createdAt: now,
        updatedAt: now,
      },
    });
  }

  // Write Customers (matching actual orders & loyalty ledger exactly!)
  for (const c of CUSTOMERS_SEED) {
    const stats = customerStats.get(c.id)!;
    ordersOps.push({
      kind: 'set',
      ref: doc(db, 'restaurants', rid, 'customers', c.id),
      data: {
        ...c,
        restaurantId: rid,
        totalSpent: stats.totalSpent,
        ordersCount: stats.ordersCount,
        loyaltyPoints: stats.loyaltyPoints,
        ...(stats.lastOrderAt ? { lastOrderAt: stats.lastOrderAt } : {}),
        isDemo: true,
        createdAt: now,
        updatedAt: now,
      },
    });
  }

  // 10 Non-overlapping Reservations referencing real tables & real customers
  const today = todayIsoDate();
  const tomorrow = shiftIsoDate(today, 1);
  const dayAfter = shiftIsoDate(today, 2);
  const reservations: {
    id: string;
    tableId: string;
    customerId: string;
    date: string;
    timeSlot: string;
    durationMin: number;
    partySize: number;
    status: ReservationStatus;
    specialRequests: string;
  }[] = [
    { id: 'res-demo-01', tableId: 'tbl-1', customerId: 'cust-16', date: today, timeSlot: '18:30', durationMin: 90, partySize: 2, status: 'confirmed', specialRequests: 'Window seating if available' },
    { id: 'res-demo-02', tableId: 'tbl-5', customerId: 'cust-03', date: today, timeSlot: '19:30', durationMin: 90, partySize: 4, status: 'confirmed', specialRequests: 'Family dinner, high chair needed' },
    { id: 'res-demo-03', tableId: 'tbl-6', customerId: 'cust-01', date: today, timeSlot: '20:00', durationMin: 120, partySize: 6, status: 'seated', specialRequests: 'Birthday dessert candle' },
    { id: 'res-demo-04', tableId: 'tbl-10', customerId: 'cust-10', date: today, timeSlot: '20:30', durationMin: 120, partySize: 8, status: 'confirmed', specialRequests: 'Corporate dinner — separate drinks tab' },
    { id: 'res-demo-05', tableId: 'tbl-4', customerId: 'cust-12', date: tomorrow, timeSlot: '13:00', durationMin: 90, partySize: 4, status: 'pending', specialRequests: 'Terrace corner shade' },
    { id: 'res-demo-06', tableId: 'tbl-1', customerId: 'cust-09', date: tomorrow, timeSlot: '16:30', durationMin: 60, partySize: 2, status: 'confirmed', specialRequests: 'Coffee and desserts' },
    { id: 'res-demo-07', tableId: 'tbl-7', customerId: 'cust-14', date: tomorrow, timeSlot: '19:30', durationMin: 90, partySize: 6, status: 'confirmed', specialRequests: 'Family karahi pre-note' },
    { id: 'res-demo-08', tableId: 'tbl-3', customerId: 'cust-07', date: tomorrow, timeSlot: '21:00', durationMin: 90, partySize: 4, status: 'pending', specialRequests: 'Quiet booth please' },
    { id: 'res-demo-09', tableId: 'tbl-6', customerId: 'cust-05', date: dayAfter, timeSlot: '19:00', durationMin: 90, partySize: 5, status: 'confirmed', specialRequests: 'All-wood-fired pizza tasting' },
    { id: 'res-demo-10', tableId: 'tbl-2', customerId: 'cust-15', date: dayAfter, timeSlot: '20:30', durationMin: 60, partySize: 2, status: 'pending', specialRequests: 'Courtyard seating' },
  ];
  for (const r of reservations) {
    const tbl = tableMap.get(r.tableId)!;
    const cust = customerMap.get(r.customerId)!;
    ordersOps.push({
      kind: 'set',
      ref: doc(db, 'restaurants', rid, 'reservations', r.id),
      data: {
        id: r.id,
        restaurantId: rid,
        tableId: tbl.id,
        tableCode: tbl.code,
        customerName: cust.name,
        customerPhone: cust.phone,
        date: r.date,
        timeSlot: r.timeSlot,
        durationMin: r.durationMin,
        partySize: r.partySize,
        specialRequests: r.specialRequests,
        status: r.status,
        createdByUid: ownerUid,
        isDemo: true,
        createdAt: now,
        updatedAt: now,
      },
    });
  }

  // 18 Realistic Expenses across the past 30 days
  const expensesSeed: { id: string; category: ExpenseCategory; amount: number; daysAgo: number; description: string; receiptRef: string }[] = [
    { id: 'exp-demo-01', category: 'supplies', amount: 16400, daysAgo: 0, description: 'Chicken breast & fresh poultry restock', receiptRef: 'PO-9012' },
    { id: 'exp-demo-02', category: 'supplies', amount: 6850, daysAgo: 1, description: 'Roma tomatoes, lettuce, onions & mint crate', receiptRef: 'PO-9009' },
    { id: 'exp-demo-03', category: 'other', amount: 2400, daysAgo: 2, description: 'Eco takeaway boxes & kraft bags', receiptRef: 'PKG-441' },
    { id: 'exp-demo-04', category: 'gas', amount: 5200, daysAgo: 3, description: 'Commercial LPG kitchen cylinder refill', receiptRef: 'GAS-318' },
    { id: 'exp-demo-05', category: 'maintenance', amount: 3800, daysAgo: 4, description: 'Espresso machine descaling & gasket swap', receiptRef: 'MNT-204' },
    { id: 'exp-demo-06', category: 'marketing', amount: 7500, daysAgo: 5, description: 'Local social media showcase promotion', receiptRef: 'MKT-882' },
    { id: 'exp-demo-07', category: 'supplies', amount: 11200, daysAgo: 6, description: 'Fresh mozzarella, cheddar & cream delivery', receiptRef: 'PO-8994' },
    { id: 'exp-demo-08', category: 'electricity', amount: 19400, daysAgo: 8, description: 'Commercial electricity bill installment', receiptRef: 'ELC-771' },
    { id: 'exp-demo-09', category: 'supplies', amount: 9600, daysAgo: 10, description: 'Tipo 00 pizza flour, bronze-die pasta & sauce', receiptRef: 'PO-8960' },
    { id: 'exp-demo-10', category: 'salaries', amount: 42000, daysAgo: 12, description: 'Mid-month kitchen & floor staff payroll', receiptRef: 'PAY-05A' },
    { id: 'exp-demo-11', category: 'other', amount: 3100, daysAgo: 13, description: 'Printed table QR tent cards & menus', receiptRef: 'PRT-129' },
    { id: 'exp-demo-12', category: 'supplies', amount: 8900, daysAgo: 15, description: 'Atlantic salmon & cold-chain delivery', receiptRef: 'PO-8921' },
    { id: 'exp-demo-13', category: 'marketing', amount: 4900, daysAgo: 17, description: 'Food photography shoot props & lighting', receiptRef: 'MKT-845' },
    { id: 'exp-demo-14', category: 'gas', amount: 4800, daysAgo: 19, description: 'Pizza oven & line gas refill', receiptRef: 'GAS-291' },
    { id: 'exp-demo-15', category: 'maintenance', amount: 4500, daysAgo: 21, description: 'Hood exhaust & grease trap cleaning', receiptRef: 'MNT-188' },
    { id: 'exp-demo-16', category: 'supplies', amount: 14200, daysAgo: 24, description: 'Beef patties, brioche buns & cooking oil', receiptRef: 'PO-8890' },
    { id: 'exp-demo-17', category: 'rent', amount: 65000, daysAgo: 27, description: 'Monthly dining hall & terrace lease', receiptRef: 'RNT-2026' },
    { id: 'exp-demo-18', category: 'salaries', amount: 46000, daysAgo: 28, description: 'Remaining monthly team salaries', receiptRef: 'PAY-04B' },
  ];
  for (const e of expensesSeed) {
    ordersOps.push({
      kind: 'set',
      ref: doc(db, 'restaurants', rid, 'expenses', e.id),
      data: {
        id: e.id,
        restaurantId: rid,
        category: e.category,
        amount: e.amount,
        expenseDate: e.daysAgo === 0 ? today : daysAgoIso(e.daysAgo).slice(0, 10),
        description: e.description,
        receiptRef: e.receiptRef,
        createdByUid: ownerUid,
        createdByName: actorLabel,
        isDemo: true,
        createdAt: now,
        updatedAt: now,
      },
    });
  }

  // Only create immutable ledger entries that do not already exist (idempotent & rule-safe!)
  for (const mv of stockMovementsToCreate) {
    const id = mv.id as string;
    if (!existingImmutable.has(`stockMovements/${id}`)) {
      ordersOps.push({
        kind: 'set',
        ref: doc(db, 'restaurants', rid, 'stockMovements', id),
        data: mv,
      });
    }
  }
  for (const ltx of loyaltyTxsToCreate) {
    const id = ltx.id as string;
    if (!existingImmutable.has(`loyaltyTransactions/${id}`)) {
      ordersOps.push({
        kind: 'set',
        ref: doc(db, 'restaurants', rid, 'loyaltyTransactions', id),
        data: ltx,
      });
    }
  }

  const auditId = `log-demo-showcase-v2`;
  if (!existingImmutable.has(`auditLogs/${auditId}`)) {
    ordersOps.push({
      kind: 'set',
      ref: doc(db, 'restaurants', rid, 'auditLogs', auditId),
      data: {
        id: auditId,
        restaurantId: rid,
        actorUid: ownerUid,
        actorName: actorLabel,
        action: 'showcase_seed',
        entityType: 'restaurant',
        entityId: rid,
        summary: `Loaded Olive & Ember Kitchen showcase dataset (${PRODUCTS.length} items, ${INGREDIENTS_SEED.length} ingredients, ${ORDERS_BLUEPRINT.length} orders)`,
        createdAt: now,
      },
    });
  }

  await commitOpsInChunks(ordersOps, 350);

  return {
    restaurantId: rid,
    restaurantName: DEMO_RESTAURANT_NAME,
    categories: CATEGORIES.length,
    products: PRODUCTS.length,
    ingredients: INGREDIENTS_SEED.length,
    stockMovements: stockMovementsToCreate.length,
    tables: TABLES.length,
    reservations: reservations.length,
    customers: CUSTOMERS_SEED.length,
    orders: ORDERS_BLUEPRINT.length,
    loyaltyTransactions: loyaltyTxsToCreate.length,
    expenses: expensesSeed.length,
    staffRoles: staff.length,
    lowStockIngredients,
    trackingLinksCreated,
  };
}
