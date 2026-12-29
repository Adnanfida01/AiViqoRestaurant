import type { GuestOrderSummary, OrderStatus } from '../types/restaurant';

const STORAGE_PREFIX = 'aiviqo_guest_orders_';
const MAX_SAVED_ORDERS = 25;

function getStorageKey(slug: string): string {
  return `${STORAGE_PREFIX}${slug.toLowerCase().replace(/[^a-z0-9-]+/g, '-')}`;
}

export function getGuestOrders(slug: string): GuestOrderSummary[] {
  if (typeof window === 'undefined' || !slug) return [];
  try {
    const raw = window.localStorage.getItem(getStorageKey(slug));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is GuestOrderSummary =>
        Boolean(item && typeof item.token === 'string' && typeof item.orderNumber === 'string')
      )
      .sort((a, b) => b.orderedAt.localeCompare(a.orderedAt));
  } catch {
    return [];
  }
}

export function saveGuestOrder(summary: GuestOrderSummary): GuestOrderSummary[] {
  if (typeof window === 'undefined' || !summary.restaurantSlug) return [];
  try {
    const existing = getGuestOrders(summary.restaurantSlug).filter(
      (item) => item.token !== summary.token
    );
    const next = [summary, ...existing].slice(0, MAX_SAVED_ORDERS);
    window.localStorage.setItem(getStorageKey(summary.restaurantSlug), JSON.stringify(next));
    return next;
  } catch {
    return [];
  }
}

export function updateGuestOrderStatus(
  slug: string,
  token: string,
  status: OrderStatus
): GuestOrderSummary[] {
  if (typeof window === 'undefined' || !slug || !token) return [];
  try {
    const existing = getGuestOrders(slug);
    let changed = false;
    const next = existing.map((item) => {
      if (item.token === token && item.lastKnownStatus !== status) {
        changed = true;
        return { ...item, lastKnownStatus: status };
      }
      return item;
    });
    if (changed) {
      window.localStorage.setItem(getStorageKey(slug), JSON.stringify(next));
    }
    return next;
  } catch {
    return [];
  }
}

export function removeGuestOrder(slug: string, token: string): GuestOrderSummary[] {
  if (typeof window === 'undefined' || !slug || !token) return [];
  try {
    const next = getGuestOrders(slug).filter((item) => item.token !== token);
    window.localStorage.setItem(getStorageKey(slug), JSON.stringify(next));
    return next;
  } catch {
    return [];
  }
}
