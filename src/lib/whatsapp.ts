export function sanitizeWhatsAppNumber(raw: string): string {
  const digits = (raw || '').replace(/[^0-9]/g, '');
  if (!digits) return '';
  return digits.length === 10 ? `91${digits}` : digits;
}

export function buildWhatsAppUrl(phoneRaw: string, message: string): string {
  const phone = sanitizeWhatsAppNumber(phoneRaw);
  const text = encodeURIComponent(message.trim());
  if (!phone) return `https://wa.me/?text=${text}`;
  return `https://wa.me/${phone}?text=${text}`;
}

export function buildGeneralApplyMessage(brandName = 'ADWAFA'): string {
  return [
    `Hello ${brandName} Team,`,
    'I would like to apply for advertising / services on your platform.',
    '',
    'Please share slot availability and payment details.',
  ].join('\n');
}

export function buildInquiryWhatsAppMessage(params: {
  brandName?: string;
  name: string;
  email: string;
  phone?: string;
  company?: string;
  topic: string;
  budgetRange: string;
  message: string;
}): string {
  return [
    `New Website Inquiry — ${params.brandName || 'ADWAFA'}`,
    `Name: ${params.name || '-'}`,
    `Email: ${params.email || '-'}`,
    params.phone ? `Phone: ${params.phone}` : null,
    params.company ? `Company: ${params.company}` : null,
    `Service / Topic: ${params.topic}`,
    `Budget: ${params.budgetRange}`,
    '',
    `Message: ${params.message || '-'}`,
  ]
    .filter((line) => line !== null)
    .join('\n');
}

export function buildServiceBriefWhatsAppMessage(params: {
  brandName?: string;
  serviceLabel: string;
  packageSelected: string;
  fullName: string;
  email: string;
  phone?: string;
  companyName?: string;
  platformFocus?: string;
  budgetInr?: string | number;
  brief: string;
}): string {
  return [
    `New Service Application — ${params.brandName || 'ADWAFA'}`,
    `Service: ${params.serviceLabel}`,
    `Package: ${params.packageSelected}`,
    `Name: ${params.fullName || '-'}`,
    `Email: ${params.email || '-'}`,
    params.phone ? `Phone: ${params.phone}` : null,
    params.companyName ? `Brand: ${params.companyName}` : null,
    params.platformFocus ? `Platform: ${params.platformFocus}` : null,
    params.budgetInr ? `Budget: ₹${params.budgetInr}` : null,
    '',
    `Brief: ${params.brief || '-'}`,
  ]
    .filter((line) => line !== null)
    .join('\n');
}

export function buildPaymentWhatsAppMessage(params: {
  brandName?: string;
  payerName: string;
  payerPhone: string;
  payerEmail: string;
  purpose: string;
  amountInr: number;
  referenceNumber: string;
  invoiceNumber?: string;
}): string {
  return [
    `UPI Payment Submitted — ${params.brandName || 'ADWAFA'}`,
    `Name: ${params.payerName}`,
    `Phone: ${params.payerPhone}`,
    `Email: ${params.payerEmail}`,
    `Purpose: ${params.purpose}`,
    `Amount: ₹${params.amountInr}`,
    `UTR / Ref ID: ${params.referenceNumber}`,
    params.invoiceNumber ? `Invoice #: ${params.invoiceNumber}` : null,
    '',
    'Please verify my payment and activate my campaign/service.',
  ]
    .filter((line) => line !== null)
    .join('\n');
}
