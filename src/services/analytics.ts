type IqvEventName =
  | 'page_view'
  | 'cta_click'
  | 'tool_use'
  | 'signup'
  | 'lead_submit'
  | 'affiliate_click'
  | 'content_view'
  | 'game_start'
  | 'game_complete'
  | 'level_complete'
  | 'game_replay'
  | 'game_share';

interface TrackOptions {
  screen?: string;
  page?: string;
  metadata?: Record<string, unknown>;
}

const UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'] as const;
const VISITOR_KEY = 'iqkids_visitor_id';
const SESSION_KEY = 'iqkids_session_id';
const UTM_STORE_KEY = 'iqkids_utm';
const ANALYTICS_ENDPOINT = '/api/cms/analytics/events';
const PII_KEY_RE = /(email|phone|full[_-]?name|address|cccd|password|token|secret|child|student_name|parent_name|username|^name$)/i;

function randomId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

function readStored(storage: 'local' | 'session', key: string): string | null {
  try {
    const target = storage === 'local' ? window.localStorage : window.sessionStorage;
    return target.getItem(key);
  } catch {
    return null;
  }
}

function writeStored(storage: 'local' | 'session', key: string, value: string): void {
  try {
    const target = storage === 'local' ? window.localStorage : window.sessionStorage;
    target.setItem(key, value);
  } catch {
    // Storage may be blocked; analytics still works without persistence.
  }
}

function stableId(storage: 'local' | 'session', key: string): string {
  const existing = readStored(storage, key);
  if (existing) return existing;
  const created = randomId();
  writeStored(storage, key, created);
  return created;
}

function captureUtm(): Partial<Record<(typeof UTM_KEYS)[number], string>> {
  const params = new URLSearchParams(window.location.search);
  let stored: Record<string, string> = {};
  const rawStored = readStored('session', UTM_STORE_KEY);
  if (rawStored) {
    try {
      const parsed = JSON.parse(rawStored);
      if (parsed && typeof parsed === 'object') stored = parsed;
    } catch {
      stored = {};
    }
  }
  let changed = false;
  for (const key of UTM_KEYS) {
    const value = params.get(key);
    if (value) {
      stored[key] = value.slice(0, 128);
      changed = true;
    }
  }
  if (changed) {
    writeStored('session', UTM_STORE_KEY, JSON.stringify(stored));
  }
  return stored;
}

function sanitizeMetadata(raw?: Record<string, unknown>): Record<string, unknown> | undefined {
  if (!raw) return undefined;
  const cleaned: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(raw).slice(0, 20)) {
    if (PII_KEY_RE.test(key)) continue;
    if (value === null || value === undefined) continue;
    if (typeof value === 'number' || typeof value === 'boolean') {
      cleaned[key] = value;
    } else {
      cleaned[key] = String(value).slice(0, 200);
    }
  }
  return Object.keys(cleaned).length ? cleaned : undefined;
}

function deviceClass(): 'desktop' | 'mobile' | 'tablet' | 'unknown' {
  if (typeof window === 'undefined' || !window.innerWidth) return 'unknown';
  if (window.innerWidth < 768) return 'mobile';
  if (window.innerWidth < 1024) return 'tablet';
  return 'desktop';
}

function isTestEnvironment(): boolean {
  if (typeof window === 'undefined') return true;
  const host = window.location.hostname.toLowerCase();
  if (!host || host === 'localhost' || host === '127.0.0.1' || host === '::1') return true;
  if (host.endsWith('.local') || host.endsWith('.test') || host.startsWith('staging.')) return true;
  const params = new URLSearchParams(window.location.search);
  return params.get('qa') === '1' || params.get('test') === '1';
}

function inferChannel(source: string): string {
  const value = source.toLowerCase();
  if (/(facebook|fb|instagram|tiktok|zalo|youtube|threads|twitter|x\.com)/.test(value)) return 'social';
  if (/(google|bing|bingbot|coccoc|search|duckduckgo)/.test(value)) return 'search';
  if (/(email|newsletter|mail)/.test(value)) return 'email';
  return value ? 'referral' : 'direct';
}

function resolveTraffic(
  utm: Partial<Record<(typeof UTM_KEYS)[number], string>>,
): { source: string; channel: string } {
  const utmSource = (utm.utm_source || '').trim().toLowerCase();
  const utmMedium = (utm.utm_medium || '').trim().toLowerCase();
  if (utmSource) {
    return {
      source: utmSource.slice(0, 64),
      channel: (utmMedium || inferChannel(utmSource)).slice(0, 64),
    };
  }
  if (typeof document !== 'undefined' && document.referrer) {
    try {
      const refHost = new URL(document.referrer).hostname.toLowerCase();
      if (refHost && refHost !== window.location.hostname.toLowerCase()) {
        return { source: refHost.slice(0, 64), channel: inferChannel(refHost) };
      }
    } catch {
      // Ignore malformed referrer.
    }
  }
  return { source: 'direct', channel: 'direct' };
}

let lastPageViewKey = '';

export function trackEvent(eventName: IqvEventName, options: TrackOptions = {}): void {
  if (typeof window === 'undefined') return;
  const eventId = randomId();
  const utm = captureUtm();
  const traffic = resolveTraffic(utm);
  const test = isTestEnvironment();
  const payload: Record<string, unknown> = {
    eventId,
    eventName,
    serviceKey: 'iqkids',
    page: options.page || window.location.pathname || '/',
    screen: options.screen,
    source: traffic.source,
    channel: traffic.channel,
    deviceClass: deviceClass(),
    timestamp: new Date().toISOString(),
    sessionId: stableId('session', SESSION_KEY),
    visitorId: stableId('local', VISITOR_KEY),
    metadata: sanitizeMetadata(options.metadata),
    ...utm,
  };
  if (test) payload.test = true;

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'Idempotency-Key': eventId,
  };
  if (test) headers['X-Iqkids-Test'] = '1';

  try {
    void fetch(ANALYTICS_ENDPOINT, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
      keepalive: true,
    }).catch(() => {
      // Analytics is best-effort and must never break the user flow.
    });
  } catch {
    // Ignore network/proxy errors.
  }
}

export function trackPageView(screen: string, page?: string): void {
  const target = page || window.location.pathname || '/';
  const key = `${target}|${screen}`;
  if (lastPageViewKey === key) return;
  lastPageViewKey = key;
  trackEvent('page_view', { screen, page: target });
}
