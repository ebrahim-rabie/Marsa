import crypto from 'crypto';
import { afterEach, describe, expect, it } from 'vitest';
import {
  isPaymentAmountValid,
  verifyPaymobHmac,
  type PaymobTransactionPayload,
} from '@/lib/paymob';

const SAMPLE_TX: PaymobTransactionPayload = {
  amount_cents: 15000000,
  created_at: '2026-09-22T21:40:00.000Z',
  currency: 'EGP',
  error_occured: false,
  has_parent_transaction: false,
  id: 19482014,
  integration_id: 482019,
  is_3d_secure: true,
  is_auth: false,
  is_capture: false,
  is_refunded: false,
  is_standalone_payment: true,
  is_voided: false,
  order: { id: 8920194, merchant_order_id: 'ORD-0042' },
  owner: 12345,
  pending: false,
  source_data: { pan: '2346', sub_type: 'MasterCard', type: 'card' },
  success: true,
};

function computeValidHmac(tx: PaymobTransactionPayload, secret: string): string {
  const concatenated = [
    tx.amount_cents,
    tx.created_at,
    tx.currency,
    tx.error_occured,
    tx.has_parent_transaction,
    tx.id,
    tx.integration_id,
    tx.is_3d_secure,
    tx.is_auth,
    tx.is_capture,
    tx.is_refunded,
    tx.is_standalone_payment,
    tx.is_voided,
    tx.order?.id,
    tx.owner,
    tx.pending,
    tx.source_data?.pan,
    tx.source_data?.sub_type,
    tx.source_data?.type,
    tx.success,
  ]
    .map((v) => (v === undefined || v === null ? '' : String(v)))
    .join('');

  return crypto.createHmac('sha512', secret).update(concatenated).digest('hex');
}

describe('verifyPaymobHmac', () => {
  const originalSecret = process.env.PAYMOB_HMAC_SECRET;

  afterEach(() => {
    if (originalSecret === undefined) {
      delete process.env.PAYMOB_HMAC_SECRET;
    } else {
      process.env.PAYMOB_HMAC_SECRET = originalSecret;
    }
  });

  it('accepts a valid 20-field SHA-512 HMAC signature', () => {
    const secret = 'test-paymob-hmac-secret';
    process.env.PAYMOB_HMAC_SECRET = secret;
    const sig = computeValidHmac(SAMPLE_TX, secret);
    expect(verifyPaymobHmac(SAMPLE_TX, sig)).toBe(true);
    expect(verifyPaymobHmac(SAMPLE_TX, sig.toUpperCase())).toBe(true);
  });

  it('rejects a tampered transaction payload', () => {
    const secret = 'test-paymob-hmac-secret';
    process.env.PAYMOB_HMAC_SECRET = secret;
    const sig = computeValidHmac(SAMPLE_TX, secret);
    const tampered = { ...SAMPLE_TX, amount_cents: 100 };
    expect(verifyPaymobHmac(tampered, sig)).toBe(false);
  });

  it('fails closed when PAYMOB_HMAC_SECRET is unset', () => {
    delete process.env.PAYMOB_HMAC_SECRET;
    const sig = computeValidHmac(SAMPLE_TX, 'any-secret');
    expect(verifyPaymobHmac(SAMPLE_TX, sig)).toBe(false);
  });

  it('rejects empty, short, or non-hex signatures', () => {
    process.env.PAYMOB_HMAC_SECRET = 'test-secret';
    expect(verifyPaymobHmac(SAMPLE_TX, '')).toBe(false);
    expect(verifyPaymobHmac(SAMPLE_TX, 'abc123')).toBe(false);
    expect(verifyPaymobHmac(SAMPLE_TX, 'z'.repeat(128))).toBe(false);
  });
});

describe('isPaymentAmountValid', () => {
  it('accepts exact and within-tolerance amounts and rejects underpayments', () => {
    expect(isPaymentAmountValid(150000, 150000)).toBe(true);
    expect(isPaymentAmountValid(149999.5, 150000, 1)).toBe(true);
    expect(isPaymentAmountValid(100000, 150000, 1)).toBe(false);
    expect(isPaymentAmountValid(0, 150000)).toBe(false);
    expect(isPaymentAmountValid(-10, 150000)).toBe(false);
  });
});
