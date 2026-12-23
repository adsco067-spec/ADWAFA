export interface UpiDeepLinkParams {
  upiId: string;
  payeeName: string;
  amountInr: number;
  note?: string;
  transactionRef?: string;
}

export function isValidUpiId(raw: string): boolean {
  const val = raw.trim();
  return /^[a-zA-Z0-9._-]{2,64}@[a-zA-Z0-9.-]{2,64}$/.test(val);
}

export function extractIndianMobile10(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  if (digits.length === 10) return digits;
  return '';
}

export const UPI_HANDLES: Array<{ handle: string; app: string }> = [
  { handle: '@ybl', app: 'PhonePe' },
  { handle: '@ibl', app: 'PhonePe' },
  { handle: '@axl', app: 'PhonePe' },
  { handle: '@okaxis', app: 'Google Pay' },
  { handle: '@okhdfcbank', app: 'Google Pay' },
  { handle: '@okicici', app: 'Google Pay' },
  { handle: '@oksbi', app: 'Google Pay' },
  { handle: '@paytm', app: 'Paytm' },
  { handle: '@upi', app: 'BHIM' },
];

export function buildUpiQuery({ upiId, payeeName, amountInr, note, transactionRef }: UpiDeepLinkParams): string {
  const params = new URLSearchParams();
  params.set('pa', upiId.trim());
  params.set('pn', (payeeName.trim() || 'ADWAFA').slice(0, 60));
  if (Number.isFinite(amountInr) && amountInr > 0) {
    params.set('am', amountInr.toFixed(2));
  }
  params.set('cu', 'INR');
  if (note && note.trim()) {
    params.set('tn', note.trim().slice(0, 80));
  }
  if (transactionRef && transactionRef.trim()) {
    params.set('tr', transactionRef.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 35));
  }
  return params.toString();
}

export function buildUpiDeepLink(params: UpiDeepLinkParams): string {
  return `upi://pay?${buildUpiQuery(params)}`;
}

export function buildAppSpecificUpiLinks(params: UpiDeepLinkParams) {
  const q = buildUpiQuery(params);
  return {
    any: `upi://pay?${q}`,
    gpay: `tez://upi/pay?${q}`,
    phonepe: `phonepe://pay?${q}`,
    paytm: `paytmmp://pay?${q}`,
  };
}
