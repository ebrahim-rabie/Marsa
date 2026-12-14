import { describe, expect, it } from 'vitest';
import {
  buildOrderFxSnapshotPayload,
  convertCurrency,
  DEFAULT_FX_RATES,
  formatCurrency,
  getOrderFxSnapshot,
  parseOrderFxRates,
} from '@/lib/currency';

describe('currency utilities', () => {
  it('returns identical amount when origin and target currency match', () => {
    expect(convertCurrency(1250.5, 'USD', 'USD')).toBe(1250.5);
    expect(convertCurrency(50000, 'EGP', 'EGP')).toBe(50000);
  });

  it('converts USD to EGP and CNY using benchmark rates', () => {
    expect(convertCurrency(100, 'USD', 'EGP')).toBe(100 * DEFAULT_FX_RATES.EGP);
    expect(convertCurrency(100, 'USD', 'CNY')).toBe(100 * DEFAULT_FX_RATES.CNY);
  });

  it('converts EGP back to USD accurately with custom rates', () => {
    const custom = { USD: 1, EGP: 50, CNY: 7 };
    expect(convertCurrency(5000, 'EGP', 'USD', custom)).toBe(100);
    expect(convertCurrency(5000, 'EGP', 'CNY', custom)).toBe(700);
  });

  it('formats currency with localized symbols', () => {
    expect(formatCurrency(1000, 'USD', 'en')).toContain('USD');
    expect(formatCurrency(1000, 'EGP', 'ar')).toContain('ج.م');
  });

  it('builds a complete multi-currency order FX snapshot', () => {
    const snap = getOrderFxSnapshot(1000);
    expect(snap.usd).toBe(1000);
    expect(snap.egp).toBe(50500);
    expect(snap.cny).toBe(7250);
    expect(snap.lockedDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('parses both flat and nested locked FX snapshots and rejects malformed ones', () => {
    expect(parseOrderFxRates({ USD: 1, EGP: 49.75, CNY: 7.12 })).toEqual({
      USD: 1,
      EGP: 49.75,
      CNY: 7.12,
    });

    const payload = buildOrderFxSnapshotPayload({
      rates: { USD: 1, EGP: 48.9, CNY: 7.18 },
      source: 'open.er-api.com',
      updatedAt: '2026-12-14T00:00:00Z',
      isLive: true,
    });
    expect(parseOrderFxRates(payload)).toEqual({ USD: 1, EGP: 48.9, CNY: 7.18 });

    expect(parseOrderFxRates(null)).toBeNull();
    expect(parseOrderFxRates({ USD: 1, EGP: -5, CNY: 7 })).toBeNull();
  });
});
