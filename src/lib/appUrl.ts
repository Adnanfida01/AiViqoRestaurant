export const PRODUCTION_APP_URL = 'https://restaurant.aiviqo.online';

function stripTrailingSlash(url: string): string {
  return url.replace(/\/+$/, '');
}

function isLocalHostname(hostname: string): boolean {
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1';
}

function isTemporaryCloudRunHost(urlOrHost: string): boolean {
  return /\.run\.app(?:\/|$|:)/i.test(urlOrHost);
}

/**
 * Resolves the canonical application base URL used for invitation links,
 * QR menu links, and live order tracking links.
 *
 * Priority:
 * 1. Explicitly configured VITE_APP_URL (also mapped from NEXT_PUBLIC_APP_URL in vite.config.ts),
 *    ignoring temporary Cloud Run preview hosts.
 * 2. Localhost origin during local development (localhost / 127.0.0.1).
 * 3. Official production domain: https://restaurant.aiviqo.online
 */
export function getAppBaseUrl(): string {
  const configured = (import.meta.env.VITE_APP_URL || '').trim();
  if (configured && /^https?:\/\//i.test(configured) && !isTemporaryCloudRunHost(configured)) {
    return stripTrailingSlash(configured);
  }

  if (typeof window !== 'undefined') {
    const { hostname, origin } = window.location;
    if (isLocalHostname(hostname) && import.meta.env.DEV) {
      return stripTrailingSlash(origin);
    }
    // Keep same-origin when deployed directly on an official custom domain
    if (
      hostname === 'restaurant.aiviqo.online' ||
      hostname === 'www.restaurant.aiviqo.online'
    ) {
      return stripTrailingSlash(origin);
    }
  }

  return PRODUCTION_APP_URL;
}

/**
 * Generates the official single-use staff invitation link:
 * https://restaurant.aiviqo.online/invite/<token>
 */
export function buildStaffInviteUrl(token: string): string {
  return `${getAppBaseUrl()}/invite/${encodeURIComponent(token.trim())}`;
}

/**
 * Generates the canonical customer QR digital menu link.
 */
export function buildPublicMenuUrl(slug: string, tableSlug?: string): string {
  const base = `${getAppBaseUrl()}/?menu=${encodeURIComponent(slug)}`;
  return tableSlug ? `${base}&table=${encodeURIComponent(tableSlug)}` : base;
}

/**
 * Generates the canonical customer live order tracking link.
 */
export function buildOrderTrackingUrl(slug: string, token: string): string {
  return `${getAppBaseUrl()}/?menu=${encodeURIComponent(slug)}&track=${encodeURIComponent(token)}`;
}

/**
 * Extracts a staff invitation token from either the dedicated `/invite/<token>` route
 * or legacy `/?invite=<token>` query parameter.
 */
export function extractInviteTokenFromLocation(
  loc?: Pick<Location, 'pathname' | 'search'>
): string | null {
  const target = loc ?? (typeof window !== 'undefined' ? window.location : null);
  if (!target) return null;

  const pathMatch = target.pathname.match(/^\/invite\/([^/?#]+)\/?$/i);
  if (pathMatch && pathMatch[1]) {
    try {
      return decodeURIComponent(pathMatch[1]).trim() || null;
    } catch {
      return pathMatch[1].trim() || null;
    }
  }

  const sp = new URLSearchParams(target.search);
  const queryToken = sp.get('invite');
  return queryToken ? queryToken.trim() || null : null;
}

/**
 * Returns the default workspace section a staff member should land on after accepting an invite.
 */
export function getDefaultSectionForRole(role: string): 'dashboard' | 'orders' | 'kitchen' | 'delivery' | 'inventory' {
  switch (role) {
    case 'delivery':
      return 'delivery';
    case 'kitchen':
      return 'kitchen';
    case 'waiter':
      return 'orders';
    case 'inventory_manager':
      return 'inventory';
    default:
      return 'dashboard';
  }
}
