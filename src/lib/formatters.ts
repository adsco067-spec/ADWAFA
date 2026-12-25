import { apiUrl } from './api';

export function formatInr(amount: number, decimals = 0): string {
  const num = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(num);
}

export function formatInrSmart(amount: number): string {
  const num = Number.isFinite(amount) ? amount : 0;
  const hasFraction = Math.abs(num - Math.round(num)) > 0.001;
  return formatInr(num, hasFraction ? 2 : 0);
}

export function toSafeHttpUrl(raw: string): string {
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    // block unsafe or malformed URL
  }
  return '#';
}

export function calcCtr(clicks: number, impressions: number): string {
  if (!impressions || impressions <= 0) return '0.00%';
  return `${((clicks / impressions) * 100).toFixed(2)}%`;
}

export function formatPerDay(monthlyPrice: number): string {
  const num = Number.isFinite(monthlyPrice) && monthlyPrice > 0 ? monthlyPrice : 0;
  const perDay = Math.round((num / 30) * 100) / 100;
  return `${formatInrSmart(perDay)}/day`;
}

export function formatShortDate(isoDate?: string | null): string {
  if (!isoDate) return '';
  const parsed = new Date(`${isoDate.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return parsed.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function getAdTimingInfo(endDate?: string | null): {
  isBooked: boolean;
  daysLeft: number;
  formattedEnd: string;
  label: string;
  shortLabel: string;
} {
  if (!endDate) {
    return {
      isBooked: false,
      daysLeft: 0,
      formattedEnd: '',
      label: 'Available now',
      shortLabel: 'Open',
    };
  }
  const todayStr = new Date().toISOString().slice(0, 10);
  const todayMs = new Date(`${todayStr}T00:00:00`).getTime();
  const endMs = new Date(`${endDate.slice(0, 10)}T00:00:00`).getTime();
  if (Number.isNaN(endMs)) {
    return {
      isBooked: false,
      daysLeft: 0,
      formattedEnd: '',
      label: 'Available now',
      shortLabel: 'Open',
    };
  }
  const diffDays = Math.ceil((endMs - todayMs) / 86_400_000);
  const formattedEnd = formatShortDate(endDate);
  if (diffDays < 0) {
    return {
      isBooked: false,
      daysLeft: 0,
      formattedEnd,
      label: 'Available now',
      shortLabel: 'Open',
    };
  }
  if (diffDays === 0) {
    return {
      isBooked: true,
      daysLeft: 0,
      formattedEnd,
      label: `Ends today (${formattedEnd})`,
      shortLabel: 'Ends today',
    };
  }
  return {
    isBooked: true,
    daysLeft: diffDays,
    formattedEnd,
    label: `Booked till ${formattedEnd} · ${diffDays}d left`,
    shortLabel: `Till ${formattedEnd.replace(/\s+\d{4}$/, '')} (${diffDays}d)`,
  };
}

export function trackAdEvent(campaignId: string, eventType: 'impression' | 'click' | 'video_view'): void {
  if (!campaignId) return;
  fetch(apiUrl('/api/track'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    keepalive: true,
    body: JSON.stringify({ campaignId, eventType }),
  }).catch(() => {});
}
