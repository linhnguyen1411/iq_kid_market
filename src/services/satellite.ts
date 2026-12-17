export type PlacementState = 'connected' | 'demo' | 'empty' | 'not_connected' | 'disabled';

export interface PlacementItem {
  id: string;
  cartId: string;
  productId: string;
  name: string;
  provider?: string | null;
  href?: string | null;
  imageUrl?: string | null;
  price?: number | string | null;
  priceLabel?: string | null;
  originalPrice?: number | string | null;
  discountPercent?: number | null;
  currency?: string | null;
  expiresAt?: string | null;
  updatedAt?: string | null;
  disclosure?: string | null;
  demo?: boolean;
}

export interface PlacementResult {
  serviceKey: string;
  placementCode: string;
  state: PlacementState;
  dataState: string;
  items: PlacementItem[];
  source: { name?: string | null; updatedAt?: string | null; fetchedAt?: string | null } | null;
  filtered?: Record<string, number>;
  fetchedAt?: string;
  cached?: boolean;
  disclosure?: string;
}

const CACHE_TTL_MS = 60_000;
const REQUEST_TIMEOUT_MS = 4_000;

const cache = new Map<string, { result: PlacementResult; at: number }>();
const inflight = new Map<string, Promise<PlacementResult>>();

function emptyResult(code: string, state: PlacementState): PlacementResult {
  return {
    serviceKey: 'iqkids',
    placementCode: code,
    state,
    dataState: state,
    items: [],
    source: null,
  };
}

async function fetchPlacement(code: string, page: string): Promise<PlacementResult> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const params = new URLSearchParams();
    if (page) params.set('page', page);
    const suffix = params.toString() ? `?${params.toString()}` : '';
    const res = await fetch(`/api/affiliate/placements/${encodeURIComponent(code)}${suffix}`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`placement_http_${res.status}`);
    const data = (await res.json()) as PlacementResult;
    if (!data || typeof data.state !== 'string' || !Array.isArray(data.items)) {
      throw new Error('placement_invalid_response');
    }
    return data;
  } finally {
    window.clearTimeout(timer);
  }
}

export async function getPlacement(code: string, page = '', force = false): Promise<PlacementResult> {
  const cacheKey = `${code}|${page}`;
  const cached = cache.get(cacheKey);
  if (!force && cached && Date.now() - cached.at < CACHE_TTL_MS) {
    return { ...cached.result, cached: true };
  }

  const pending = inflight.get(cacheKey);
  if (pending) return pending;

  const request = fetchPlacement(code, page)
    .then((result) => {
      cache.set(cacheKey, { result, at: Date.now() });
      return result;
    })
    .catch(() => emptyResult(code, 'not_connected'))
    .finally(() => {
      inflight.delete(cacheKey);
    });

  inflight.set(cacheKey, request);
  return request;
}
