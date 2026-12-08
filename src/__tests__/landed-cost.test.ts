import { describe, expect, it } from 'vitest';
import {
  EGYPT_HS_PRESETS,
  FREIGHT_BENCHMARKS_USD,
  calculateEgyptLandedCost,
  getHsPresetByCategory,
} from '@/lib/landed-cost';

describe('Egypt Import Landed-Cost & HS-Code Engine', () => {
  it('provides complete HS presets for all 7 Marsa categories', () => {
    expect(EGYPT_HS_PRESETS).toHaveLength(7);
    const lighting = getHsPresetByCategory('lighting');
    expect(lighting.hsCode).toBe('8539.52');
    expect(lighting.dutyRate).toBe(0.2);
    expect(lighting.vatRate).toBe(0.14);
    expect(lighting.decree43Applies).toBe(true);

    const rawMaterials = getHsPresetByCategory('raw_materials');
    expect(rawMaterials.dutyRate).toBe(0.02);
    expect(rawMaterials.decree43Applies).toBe(false);

    // Unknown category falls back gracefully to 'other'
    expect(getHsPresetByCategory('unknown_cat').categoryId).toBe('other');
  });

  it('calculates CIF, customs duty, 14% VAT on (CIF + duty), 1% commercial tax, and unit landed cost', () => {
    const res = calculateEgyptLandedCost({
      unitPriceUsd: 10,
      quantity: 1000,
      freightUsd: 2000,
      insuranceRate: 0.005, // 0.5% of (10,000 + 2,000) = $60
      dutyRate: 0.1, // 10%
      vatRate: 0.14, // 14%
      commercialTaxRate: 0.01, // 1%
      clearanceAndPortEgp: 20_000,
      usdToEgpRate: 50,
    });

    expect(res.fobUsd).toBe(10_000);
    expect(res.insuranceUsd).toBe(60);
    expect(res.cifUsd).toBe(12_060);
    expect(res.cifEgp).toBe(603_000);

    // Duty = 10% of 603,000 = 60,300
    expect(res.customsDutyEgp).toBe(60_300);
    // VAT = 14% of (603,000 + 60,300) = 14% of 663,300 = 92,862
    expect(res.vatEgp).toBe(92_862);
    // Commercial tax = 1% of 603,000 = 6,030
    expect(res.commercialTaxEgp).toBe(6_030);
    // Total taxes & fees = 60,300 + 92,862 + 6,030 + 20,000 = 179,192
    expect(res.totalTaxesAndFeesEgp).toBe(179_192);
    // Total landed = 603,000 + 179,192 = 782,192 EGP
    expect(res.totalLandedEgp).toBe(782_192);
    expect(res.landedUnitCostEgp).toBe(782.19);
    expect(res.effectiveMultiplier).toBeGreaterThan(1.5);
    expect(res.comparison).toBeNull();
  });

  it('compares Egypt local quote vs China landed cost accurately', () => {
    const chinaWins = calculateEgyptLandedCost({
      unitPriceUsd: 10,
      quantity: 1000,
      freightUsd: FREIGHT_BENCHMARKS_USD.sea_20ft,
      dutyRate: 0.1,
      usdToEgpRate: 50,
      localEgyptUnitPriceEgp: 1100, // 1,100,000 EGP local
    });

    expect(chinaWins.comparison).not.toBeNull();
    expect(chinaWins.comparison?.recommendedCorridor).toBe('china');
    expect(chinaWins.comparison?.savingsEgp).toBeGreaterThan(0);

    const egyptWins = calculateEgyptLandedCost({
      unitPriceUsd: 10,
      quantity: 1000,
      freightUsd: FREIGHT_BENCHMARKS_USD.air,
      dutyRate: 0.2,
      usdToEgpRate: 50,
      localEgyptUnitPriceEgp: 700, // 700,000 EGP local
    });

    expect(egyptWins.comparison?.recommendedCorridor).toBe('egypt');
    expect(egyptWins.comparison?.savingsEgp).toBeLessThan(0);
  });
});
