import { describe, expect, it } from 'vitest';
import {
  bankTransferProofSchema,
  buyRequestSchema,
  customsUpdateSchema,
  paymobCreateIntentionSchema,
  tradeCreditSchema,
} from '@/lib/validators';

describe('Zod runtime validators', () => {
  it('validates a complete bilingual buy request with IOR status', () => {
    const res = buyRequestSchema.safeParse({
      productName: 'Corrugated 3-ply Cartons',
      category: 'packaging',
      specifications: '40x30x30cm kraft corrugated',
      quantity: '5000',
      unit: 'units',
      currency: 'USD',
      supplierPreference: 'both',
      importCardStatus: 'needs_ior',
      fullName: 'Ahmed Hassan',
      companyName: 'Al-Nour Trading',
      phone: '+201012345678',
      email: 'ahmed@alnour.eg',
    });
    expect(res.success).toBe(true);
    if (res.success) {
      expect(res.data.quantity).toBe(5000);
      expect(res.data.importCardStatus).toBe('needs_ior');
    }
  });

  it('rejects invalid 19-digit ACID numbers and unsupported Egyptian ports', () => {
    const badAcid = customsUpdateSchema.safeParse({
      orderNumber: 'ORD-1001',
      acidNumber: '12345',
      portOfEntry: 'sokhna',
      blNumber: 'COSU1234',
      shippingCarrier: 'COSCO',
      customsStatus: 'in_transit',
    });
    expect(badAcid.success).toBe(false);

    const goodAcid = customsUpdateSchema.safeParse({
      orderNumber: 'ORD-1001',
      acidNumber: '1234567890123456789',
      portOfEntry: 'alexandria',
      blNumber: 'COSU1234',
      shippingCarrier: 'COSCO',
      customsStatus: 'in_transit',
    });
    expect(goodAcid.success).toBe(true);
  });

  it('validates Paymob intention, bank proof, and trade credit payloads', () => {
    expect(
      paymobCreateIntentionSchema.safeParse({
        orderNumber: 'ORD-1001',
        customer: { phone: '+201012345678', email: 'buyer@marsa.trade' },
      }).success
    ).toBe(true);

    expect(
      bankTransferProofSchema.safeParse({
        orderNumber: 'ORD-1001',
        reference: 'CIB-2026-991',
        amount: 5000,
        currency: 'USD',
      }).success
    ).toBe(true);

    expect(
      tradeCreditSchema.safeParse({
        facilityType: 'form4_working_capital',
        requestedAmount: 250000,
        currency: 'EGP',
        tenorDays: 60,
      }).success
    ).toBe(true);

    expect(
      tradeCreditSchema.safeParse({
        facilityType: 'form4_working_capital',
        requestedAmount: 250000,
        currency: 'EGP',
        tenorDays: 45,
      }).success
    ).toBe(false);
  });
});
