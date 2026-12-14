import crypto from 'crypto';
import { logError } from '@/lib/logger';

export interface PaymobCustomer {
  firstName: string;
  lastName: string;
  email?: string;
  phone: string;
}

export interface CreateIntentionParams {
  amountEgp: number; // in EGP
  orderNumber: string;
  customer: PaymobCustomer;
  locale?: 'ar' | 'en';
  items?: Array<{ name: string; amountEgp: number; quantity: number }>;
}

export interface PaymobIntentionResponse {
  client_secret: string;
  id: string;
  payment_keys?: Array<{ key: string }>;
}

export interface PaymobTransactionPayload {
  amount_cents?: number | string;
  created_at?: string;
  currency?: string;
  error_occured?: boolean | string;
  has_parent_transaction?: boolean | string;
  id?: number | string;
  integration_id?: number | string;
  is_3d_secure?: boolean | string;
  is_auth?: boolean | string;
  is_capture?: boolean | string;
  is_refunded?: boolean | string;
  is_standalone_payment?: boolean | string;
  is_voided?: boolean | string;
  order?: {
    id?: number | string;
    merchant_order_id?: string;
  };
  owner?: number | string;
  pending?: boolean | string;
  source_data?: {
    pan?: string;
    sub_type?: string;
    type?: string;
  };
  success?: boolean | string;
  special_reference?: string;
}

/**
 * Creates a modern Payment Intention with Paymob Egypt API.
 * Amounts are strictly converted to piasters (1 EGP = 100 piasters).
 */
export async function createPaymobIntention({
  amountEgp,
  orderNumber,
  customer,
  locale = 'ar',
  items,
}: CreateIntentionParams): Promise<PaymobIntentionResponse> {
  const secretKey = process.env.PAYMOB_SECRET_KEY;
  if (!secretKey) {
    throw new Error('PAYMOB_SECRET_KEY is not configured');
  }

  // Paymob amounts MUST be in piasters (smallest currency unit)
  const amountInPiasters = Math.round(amountEgp * 100);
  const safeLocale = locale === 'en' ? 'en' : 'ar';

  const formattedItems = items?.map((item) => ({
    name: item.name,
    amount: Math.round(item.amountEgp * 100),
    quantity: item.quantity,
  })) || [
    {
      name: `Deposit for Order ${orderNumber}`,
      amount: amountInPiasters,
      quantity: 1,
    },
  ];

  const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://marsa.trade';
  const payload = {
    amount: amountInPiasters,
    currency: 'EGP',
    payment_methods: [
      // Cards (Visa, Mastercard, Meeza) and Mobile Wallets (Vodafone Cash, etc.)
      ...(process.env.PAYMOB_CARD_INTEGRATION_ID
        ? [Number(process.env.PAYMOB_CARD_INTEGRATION_ID)]
        : []),
      ...(process.env.PAYMOB_WALLET_INTEGRATION_ID
        ? [Number(process.env.PAYMOB_WALLET_INTEGRATION_ID)]
        : []),
    ],
    items: formattedItems,
    billing_data: {
      first_name: customer.firstName || 'Buyer',
      last_name: customer.lastName || 'Marsa',
      email: customer.email || 'support@marsa.trade',
      phone_number: customer.phone,
      country: 'EGY',
    },
    special_reference: orderNumber,
    notification_url: `${appUrl}/api/webhooks/paymob`,
    redirection_url: `${appUrl}/${safeLocale}/dashboard/orders/${orderNumber}?payment=success`,
  };

  const response = await fetch('https://accept.paymob.com/v1/intention/', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${secretKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Paymob Intention creation failed: ${response.status} - ${errorText}`);
  }

  return response.json();
}

/**
 * Verifies Paymob Webhook HMAC-SHA512 signature using constant-time comparison.
 * Fails closed whenever PAYMOB_HMAC_SECRET or receivedHmac is missing or malformed.
 */
export function verifyPaymobHmac(
  obj: PaymobTransactionPayload,
  receivedHmac: string
): boolean {
  const hmacSecret = process.env.PAYMOB_HMAC_SECRET;
  if (!hmacSecret) {
    logError('paymob_hmac_secret_missing', { action: 'reject_webhook_fail_closed' });
    return false;
  }

  if (!receivedHmac || !/^[0-9a-f]{128}$/i.test(receivedHmac)) {
    return false;
  }

  // Paymob HMAC verification uses 20 specific concatenated fields in strict alphabetical order
  const fields = [
    obj.amount_cents,
    obj.created_at,
    obj.currency,
    obj.error_occured,
    obj.has_parent_transaction,
    obj.id,
    obj.integration_id,
    obj.is_3d_secure,
    obj.is_auth,
    obj.is_capture,
    obj.is_refunded,
    obj.is_standalone_payment,
    obj.is_voided,
    obj.order?.id,
    obj.owner,
    obj.pending,
    obj.source_data?.pan,
    obj.source_data?.sub_type,
    obj.source_data?.type,
    obj.success,
  ];

  const concatenatedString = fields
    .map((v) => (v === undefined || v === null ? '' : String(v)))
    .join('');

  const calculatedHex = crypto
    .createHmac('sha512', hmacSecret)
    .update(concatenatedString)
    .digest('hex');

  const calculatedBuf = Buffer.from(calculatedHex, 'hex');
  const receivedBuf = Buffer.from(receivedHmac.toLowerCase(), 'hex');

  if (calculatedBuf.length !== receivedBuf.length) {
    return false;
  }

  return crypto.timingSafeEqual(calculatedBuf, receivedBuf);
}

/**
 * Checks whether a settled payment amount matches the authoritative expected deposit
 * within a configurable rounding tolerance (default ±1 unit).
 */
export function isPaymentAmountValid(
  paidAmount: number,
  expectedAmount: number,
  tolerance: number = 1
): boolean {
  if (!Number.isFinite(paidAmount) || !Number.isFinite(expectedAmount)) return false;
  if (paidAmount <= 0 || expectedAmount <= 0) return false;
  return Math.abs(paidAmount - expectedAmount) <= Math.max(0, tolerance);
}
