import type {
  BuyRequestStatus,
  CustomsStatus,
  DisputeType,
  DocumentType,
  OrderStatus,
  PaymentType,
  QuoteStatus,
  SupplierPreference,
} from '@/types/database';
import type { CurrencyCode } from '@/lib/currency';

/**
 * Canonical 7-Stage Deal & Escrow Lifecycle (aligned with MARSA-SRS-001 Section 3.5).
 */
export const DEAL_STAGES = [
  {
    stage: 1,
    shortEn: 'Buy Request',
    shortAr: 'طلب الشراء',
    labelEn: 'Buy Request & Spec Lock',
    labelAr: 'طلب الشراء وتثبيت المواصفات',
    icon: 'FileText',
  },
  {
    stage: 2,
    shortEn: 'Verified Quotes',
    shortAr: 'العروض الموثّقة',
    labelEn: 'Verified Quotes & Selection',
    labelAr: 'العروض الموثّقة والاختيار',
    icon: 'Scale',
  },
  {
    stage: 3,
    shortEn: 'Sample & Check',
    shortAr: 'العينة والتحقق',
    labelEn: 'Sample & Factory Check',
    labelAr: 'العينة والتحقق من المصنع',
    icon: 'CheckCircle',
  },
  {
    stage: 4,
    shortEn: 'Deposit & Prod',
    shortAr: 'الضمان والتصنيع',
    labelEn: 'Deposit & Production',
    labelAr: 'إيداع الضمان والتصنيع',
    icon: 'ShieldCheck',
  },
  {
    stage: 5,
    shortEn: 'Inspection',
    shortAr: 'فحص قبل الشحن',
    labelEn: 'Pre-Shipment Inspection',
    labelAr: 'الفحص الميداني قبل الشحن',
    icon: 'ClipboardCheck',
  },
  {
    stage: 6,
    shortEn: 'Customs & Ship',
    shortAr: 'الشحن والجمارك',
    labelEn: 'Shipping & Customs (ACID)',
    labelAr: 'الشحن والتخليص الجمركي',
    icon: 'Truck',
  },
  {
    stage: 7,
    shortEn: 'Receipt & Review',
    shortAr: 'الاستلام والتقييم',
    labelEn: 'Receipt, Settlement & Review',
    labelAr: 'الاستلام والتسوية والتقييم',
    icon: 'Package',
  },
] as const;

export function getDealStageMeta(stage: number) {
  const clamped = Math.min(7, Math.max(1, Math.round(stage || 1)));
  return DEAL_STAGES[clamped - 1];
}

export const CATEGORIES = [
  { id: 'packaging', labelEn: 'Packaging', labelAr: 'تعبئة وتغليف' },
  { id: 'lighting', labelEn: 'Lighting', labelAr: 'إضاءة' },
  { id: 'spare_parts', labelEn: 'Spare Parts', labelAr: 'قطع غيار' },
  { id: 'electrical', labelEn: 'Electrical', labelAr: 'كهربائيات' },
  { id: 'textiles', labelEn: 'Textiles', labelAr: 'منسوجات' },
  { id: 'raw_materials', labelEn: 'Raw Materials', labelAr: 'مواد خام' },
  { id: 'other', labelEn: 'Other', labelAr: 'أخرى' },
] as const;

export const VERIFICATION_LEVELS = [
  { level: 0, labelEn: 'Unverified', labelAr: 'غير موثّق' },
  { level: 1, labelEn: 'Registered', labelAr: 'مسجّل' },
  { level: 2, labelEn: 'Video-verified', labelAr: 'متحقق بالفيديو' },
  { level: 3, labelEn: 'Audited', labelAr: 'مدقّق ميدانياً' },
] as const;

export const ORDER_STATUSES: readonly OrderStatus[] = [
  'active',
  'completed',
  'disputed',
  'cancelled',
] as const;

export const REQUEST_STATUSES: readonly BuyRequestStatus[] = [
  'pending',
  'sourcing',
  'quotes_ready',
  'buyer_reviewing',
  'accepted',
  'expired',
  'cancelled',
] as const;

export const QUOTE_STATUSES: readonly QuoteStatus[] = [
  'pending',
  'accepted',
  'rejected',
  'expired',
  'cancelled',
] as const;

export const CUSTOMS_STATUSES: readonly CustomsStatus[] = [
  'acid_issued',
  'in_transit',
  'arrived_port',
  'under_inspection',
  'cleared',
] as const;

export const EGYPTIAN_PORT_CODES = [
  'alexandria',
  'sokhna',
  'portsaid',
  'damietta',
  'cairo_cargo',
] as const;

export type EgyptianPortCode = (typeof EGYPTIAN_PORT_CODES)[number];

export const ACID_NUMBER_REGEX = /^\d{19}$/;

export function isValidAcidNumber(value: string): boolean {
  const trimmed = value.trim();
  return trimmed === '' || ACID_NUMBER_REGEX.test(trimmed);
}

export function isValidEgyptianPort(value: string): value is EgyptianPortCode {
  return (EGYPTIAN_PORT_CODES as readonly string[]).includes(value.trim());
}

export const DISPUTE_TYPES: readonly DisputeType[] = [
  'quality',
  'quantity',
  'delay',
  'wrong_item',
  'other',
] as const;

export const DOCUMENT_TYPES: readonly DocumentType[] = [
  'contract',
  'invoice',
  'packing_list',
  'bill_of_lading',
  'acid_cert',
  'customs_form',
  'inspection_report',
  'commercial_reg',
  'tax_card',
  'business_license',
  'other',
] as const;

export const PAYMENT_TYPES: readonly PaymentType[] = [
  'deposit',
  'balance',
  'commission',
  'inspection_fee',
  'refund',
] as const;

export const CURRENCIES: readonly CurrencyCode[] = ['USD', 'EGP', 'CNY'] as const;

export const SUPPLIER_PREFERENCES: readonly SupplierPreference[] = [
  'egyptian',
  'chinese',
  'both',
] as const;

export const INCOTERMS = ['EXW', 'FOB', 'CIF', 'DDP'] as const;

export const COMMISSION_RATE = 0.03; // 3% decimal matching PostgreSQL orders.commission_rate
export const COMMISSION_PERCENT = 3;

export const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB standard limit

export const COLORS = {
  primary: '#0F4C5C',
  accent: '#F2B01E',
  dark: '#0A2F38',
  background: '#F3F7F6',
  secondary: '#465A60',
  success: '#1B7A50',
  error: '#B42318',
} as const;
