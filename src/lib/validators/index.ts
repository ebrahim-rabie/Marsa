import { z } from 'zod';
import { ACID_NUMBER_REGEX, EGYPTIAN_PORT_CODES } from '@/lib/constants';

export const uuidSchema = z.string().uuid();

export const currencySchema = z.enum(['USD', 'EGP', 'CNY']);

export const buyRequestSchema = z.object({
  productName: z.string().trim().min(2).max(200),
  category: z.string().trim().min(2).max(60),
  specifications: z.string().trim().min(3).max(4000),
  quantity: z.coerce.number().finite().positive(),
  unit: z.string().trim().min(1).max(40).default('units'),
  budgetMin: z
    .union([z.string(), z.number()])
    .optional()
    .transform((v) => (v === undefined || v === '' ? null : Number(v)))
    .refine((v) => v === null || (Number.isFinite(v) && v >= 0), 'Invalid min budget'),
  budgetMax: z
    .union([z.string(), z.number()])
    .optional()
    .transform((v) => (v === undefined || v === '' ? null : Number(v)))
    .refine((v) => v === null || (Number.isFinite(v) && v >= 0), 'Invalid max budget'),
  currency: currencySchema.default('USD'),
  supplierPreference: z.enum(['both', 'egyptian', 'chinese']).default('both'),
  importCardStatus: z.enum(['has_card', 'needs_ior', 'unsure']).default('unsure'),
  deliveryDate: z.string().trim().max(40).optional(),
  notes: z.string().trim().max(2000).optional(),
  fullName: z.string().trim().min(2).max(120),
  companyName: z.string().trim().min(2).max(160),
  phone: z.string().trim().min(7).max(30),
  email: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v ? v : null))
    .refine((v) => v === null || z.string().email().safeParse(v).success, 'Invalid email'),
  source: z.string().trim().max(80).optional(),
  attachments: z.array(z.string().trim().min(1)).max(10).optional(),
});

export const customsUpdateSchema = z.object({
  orderNumber: z.string().trim().min(3).max(40),
  acidNumber: z
    .string()
    .trim()
    .refine((v) => v === '' || ACID_NUMBER_REGEX.test(v), 'ACID must be 19 digits'),
  portOfEntry: z
    .string()
    .trim()
    .refine(
      (v) => v === '' || (EGYPTIAN_PORT_CODES as readonly string[]).includes(v),
      'Invalid port of entry'
    ),
  blNumber: z.string().trim().max(80),
  shippingCarrier: z.string().trim().max(120),
  customsStatus: z.enum([
    'acid_issued',
    'in_transit',
    'arrived_port',
    'under_inspection',
    'cleared',
  ]),
});

export const disputeCreateSchema = z.object({
  orderNumber: z.string().trim().min(3).max(40),
  type: z.enum(['quality', 'quantity', 'delay', 'wrong_item', 'other']),
  description: z.string().trim().min(5).max(4000),
  evidenceUrls: z.array(z.string().trim().min(1)).max(10).optional(),
});

export const reviewSubmitSchema = z.object({
  orderNumber: z.string().trim().min(3).max(40),
  supplierId: z.string().trim(),
  rating: z.coerce.number().int().min(1).max(5),
  qualityRating: z.coerce.number().int().min(1).max(5).optional(),
  communicationRating: z.coerce.number().int().min(1).max(5).optional(),
  deliveryRating: z.coerce.number().int().min(1).max(5).optional(),
  comment: z.string().trim().max(2000).default(''),
});

export const bankTransferProofSchema = z.object({
  orderNumber: z.string().trim().min(3).max(40),
  reference: z.string().trim().min(3).max(120),
  amount: z.coerce.number().finite().positive(),
  currency: currencySchema.default('USD'),
  proofStorageRef: z.string().trim().max(500).optional(),
  notes: z.string().trim().max(500).optional(),
});

export const paymobCreateIntentionSchema = z.object({
  orderNumber: z.string().trim().min(3).max(40),
  locale: z.enum(['ar', 'en']).default('ar'),
  customer: z.object({
    firstName: z.string().trim().max(80).optional(),
    lastName: z.string().trim().max(80).optional(),
    email: z.string().trim().email().optional().or(z.literal('')),
    phone: z.string().trim().min(7).max(30),
  }),
});

export const tradeCreditSchema = z.object({
  facilityType: z.enum(['form4_working_capital', 'lc_financing', 'deferred_balance']),
  requestedAmount: z.coerce.number().finite().positive(),
  currency: currencySchema.default('EGP'),
  tenorDays: z.union([z.literal(30), z.literal(60), z.literal(90)]),
  annualRevenueBand: z.string().trim().max(80).optional(),
  commercialRegRef: z.string().trim().max(120).optional(),
  orderId: z.string().uuid().optional().or(z.literal('')),
  supportingDocRefs: z.array(z.string().trim().min(1)).max(10).optional(),
});
