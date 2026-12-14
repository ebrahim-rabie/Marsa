import { describe, expect, it } from 'vitest';
import {
  CATEGORIES,
  COMMISSION_PERCENT,
  COMMISSION_RATE,
  CURRENCIES,
  CUSTOMS_STATUSES,
  DEAL_STAGES,
  DISPUTE_TYPES,
  DOCUMENT_TYPES,
  INCOTERMS,
  ORDER_STATUSES,
  PAYMENT_TYPES,
  QUOTE_STATUSES,
  REQUEST_STATUSES,
  SUPPLIER_PREFERENCES,
  VERIFICATION_LEVELS,
  getDealStageMeta,
  isValidAcidNumber,
  isValidEgyptianPort,
} from '@/lib/constants';

describe('Canonical Marsa constants & 7-stage lifecycle', () => {
  it('defines exactly 7 contiguous deal stages with bilingual labels', () => {
    expect(DEAL_STAGES).toHaveLength(7);
    DEAL_STAGES.forEach((stage, idx) => {
      expect(stage.stage).toBe(idx + 1);
      expect(stage.shortEn.trim().length).toBeGreaterThan(0);
      expect(stage.shortAr.trim().length).toBeGreaterThan(0);
      expect(stage.labelEn.trim().length).toBeGreaterThan(0);
      expect(stage.labelAr.trim().length).toBeGreaterThan(0);
    });
  });

  it('clamps out-of-range values cleanly in getDealStageMeta', () => {
    expect(getDealStageMeta(1).stage).toBe(1);
    expect(getDealStageMeta(4).stage).toBe(4);
    expect(getDealStageMeta(7).stage).toBe(7);

    // Lower bound clamping
    expect(getDealStageMeta(0).stage).toBe(1);
    expect(getDealStageMeta(-10).stage).toBe(1);
    expect(getDealStageMeta(Number.NaN).stage).toBe(1);

    // Upper bound clamping & rounding
    expect(getDealStageMeta(99).stage).toBe(7);
    expect(getDealStageMeta(4.6).stage).toBe(5);
  });

  it('maintains consistent domain enums and commission math', () => {
    expect(VERIFICATION_LEVELS.map((v) => v.level)).toEqual([0, 1, 2, 3]);
    expect(CATEGORIES.length).toBeGreaterThanOrEqual(7);
    expect(ORDER_STATUSES).toEqual(['active', 'completed', 'disputed', 'cancelled']);
    expect(REQUEST_STATUSES).toContain('quotes_ready');
    expect(REQUEST_STATUSES).toContain('expired');
    expect(QUOTE_STATUSES).toContain('pending');
    expect(QUOTE_STATUSES).toContain('accepted');
    expect(CUSTOMS_STATUSES).toContain('acid_issued');
    expect(CUSTOMS_STATUSES).toContain('cleared');
    expect(DISPUTE_TYPES).toContain('quality');
    expect(DOCUMENT_TYPES).toContain('acid_cert');
    expect(DOCUMENT_TYPES).toContain('inspection_report');
    expect(PAYMENT_TYPES).toContain('deposit');
    expect(PAYMENT_TYPES).toContain('balance');
    expect(CURRENCIES).toEqual(['USD', 'EGP', 'CNY']);
    expect(SUPPLIER_PREFERENCES).toEqual(['egyptian', 'chinese', 'both']);
    expect(INCOTERMS).toEqual(['EXW', 'FOB', 'CIF', 'DDP']);
    expect(COMMISSION_RATE).toBeCloseTo(COMMISSION_PERCENT / 100, 6);
  });

  it('validates 19-digit Nafeza ACID numbers and Egyptian port codes', () => {
    expect(isValidAcidNumber('')).toBe(true);
    expect(isValidAcidNumber('1234567890123456789')).toBe(true);
    expect(isValidAcidNumber('12345')).toBe(false);
    expect(isValidAcidNumber('123456789012345678a')).toBe(false);

    expect(isValidEgyptianPort('sokhna')).toBe(true);
    expect(isValidEgyptianPort('alexandria')).toBe(true);
    expect(isValidEgyptianPort('unknown_port')).toBe(false);
  });
});
