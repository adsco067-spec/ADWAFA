import crypto from 'crypto';

const BOT_UA_PATTERN =
  /(bot|crawl|spider|slurp|scraper|headless|phantom|selenium|puppeteer|playwright|curl|wget|python-requests|axios\/|postman|httpclient|lighthouse|uptime)/i;

const cooldownMap = new Map<string, number>();
const rateWindowMap = new Map<string, number[]>();

const EVENT_COOLDOWN_MS = {
  impression: 60_000,
  click: 30_000,
  video_view: 15_000,
} as const;

const GLOBAL_CLICK_RATE_LIMIT = 15; // max clicks per IP per minute across all ads
const RATE_WINDOW_MS = 60_000;

export function hashIp(ip: string): string {
  return crypto.createHash('sha256').update(`adwafa:${ip || 'unknown'}`).digest('hex').slice(0, 16);
}

export function summarizeUa(ua: string): string {
  const clean = (ua || 'Unknown').replace(/[^\w\s./()-]/g, '').trim();
  return clean.slice(0, 80) || 'Unknown';
}

export function evaluateTrackingEvent(params: {
  ip: string;
  userAgent: string;
  campaignId: string;
  eventType: 'impression' | 'click' | 'video_view';
}): { valid: boolean; blockReason: string | null; ipHash: string; uaSummary: string } {
  const now = Date.now();
  const ipHash = hashIp(params.ip);
  const uaSummary = summarizeUa(params.userAgent);

  // 1. Bot / headless / scripted User-Agent detection
  if (!params.userAgent || params.userAgent.trim().length < 12 || BOT_UA_PATTERN.test(params.userAgent)) {
    return {
      valid: false,
      blockReason: 'bot_user_agent',
      ipHash,
      uaSummary,
    };
  }

  // 2. Per-IP + campaign + event cooldown deduplication
  const dedupeKey = `${ipHash}:${params.campaignId}:${params.eventType}`;
  const lastSeen = cooldownMap.get(dedupeKey) ?? 0;
  const cooldown = EVENT_COOLDOWN_MS[params.eventType];
  if (now - lastSeen < cooldown) {
    return {
      valid: false,
      blockReason: `duplicate_${params.eventType}_cooldown`,
      ipHash,
      uaSummary,
    };
  }

  // 3. Click flood / rate-limit check per IP
  if (params.eventType === 'click') {
    const timestamps = (rateWindowMap.get(ipHash) ?? []).filter((ts) => now - ts < RATE_WINDOW_MS);
    if (timestamps.length >= GLOBAL_CLICK_RATE_LIMIT) {
      return {
        valid: false,
        blockReason: 'click_rate_limit_exceeded',
        ipHash,
        uaSummary,
      };
    }
    timestamps.push(now);
    rateWindowMap.set(ipHash, timestamps);
  }

  cooldownMap.set(dedupeKey, now);

  // Periodic pruning so memory stays bounded
  if (cooldownMap.size > 10_000) {
    const cutoff = now - 300_000;
    for (const [k, ts] of cooldownMap.entries()) {
      if (ts < cutoff) cooldownMap.delete(k);
    }
  }
  if (rateWindowMap.size > 10_000) {
    const cutoff = now - RATE_WINDOW_MS;
    for (const [k, list] of rateWindowMap.entries()) {
      const kept = list.filter((ts) => ts >= cutoff);
      if (kept.length === 0) rateWindowMap.delete(k);
      else rateWindowMap.set(k, kept);
    }
  }

  return { valid: true, blockReason: null, ipHash, uaSummary };
}
