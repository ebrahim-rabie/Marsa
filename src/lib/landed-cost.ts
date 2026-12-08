import { DEFAULT_FX_RATES } from '@/lib/currency';

export interface HsCodePreset {
  categoryId: string;
  hsCode: string;
  labelEn: string;
  labelAr: string;
  /** Indicative Egyptian Customs import duty rate (decimal, e.g. 0.10 = 10%) */
  dutyRate: number;
  /** Standard Egyptian VAT rate (decimal, 0.14 = 14%) */
  vatRate: number;
  /** Egyptian Commercial & Industrial Profits withholding tax (decimal, 0.01 = 1%) */
  commercialTaxRate: number;
  /** Indicates whether Egyptian Ministerial Decree 43/2016 GOEIC factory registration often applies */
  decree43Applies: boolean;
  /** Indicates whether GOEIC quality conformity inspection is typically required */
  goeicRequired: boolean;
}

export const EGYPT_HS_PRESETS: readonly HsCodePreset[] = [
  {
    categoryId: 'packaging',
    hsCode: '4819.10',
    labelEn: 'Industrial Packaging & Cartons',
    labelAr: 'مواد تعبئة وتغليف وكرتون صناعي',
    dutyRate: 0.1,
    vatRate: 0.14,
    commercialTaxRate: 0.01,
    decree43Applies: false,
    goeicRequired: false,
  },
  {
    categoryId: 'lighting',
    hsCode: '8539.52',
    labelEn: 'Industrial LED & Lighting Fixtures',
    labelAr: 'إضاءة LED وكشافات صناعية',
    dutyRate: 0.2,
    vatRate: 0.14,
    commercialTaxRate: 0.01,
    decree43Applies: true,
    goeicRequired: true,
  },
  {
    categoryId: 'spare_parts',
    hsCode: '8483.40',
    labelEn: 'Machinery Spare Parts & Tooling',
    labelAr: 'قطع غيار ماكينات ومعدات صناعية',
    dutyRate: 0.05,
    vatRate: 0.14,
    commercialTaxRate: 0.01,
    decree43Applies: false,
    goeicRequired: false,
  },
  {
    categoryId: 'electrical',
    hsCode: '8536.90',
    labelEn: 'Electrical Panels & Switchgear',
    labelAr: 'لوحات ومستلزمات كهربائية صناعية',
    dutyRate: 0.1,
    vatRate: 0.14,
    commercialTaxRate: 0.01,
    decree43Applies: true,
    goeicRequired: true,
  },
  {
    categoryId: 'textiles',
    hsCode: '5208.11',
    labelEn: 'Industrial Fabrics & Textiles',
    labelAr: 'أقمشة ومنسوجات خام ومجهزة',
    dutyRate: 0.2,
    vatRate: 0.14,
    commercialTaxRate: 0.01,
    decree43Applies: true,
    goeicRequired: true,
  },
  {
    categoryId: 'raw_materials',
    hsCode: '3901.10',
    labelEn: 'Polymers & Industrial Raw Materials',
    labelAr: 'خامات بلاستيك ومواد خام صناعية',
    dutyRate: 0.02,
    vatRate: 0.14,
    commercialTaxRate: 0.01,
    decree43Applies: false,
    goeicRequired: false,
  },
  {
    categoryId: 'other',
    hsCode: '9999.00',
    labelEn: 'General Commercial Goods',
    labelAr: 'بضائع تجارية وصناعية عامة',
    dutyRate: 0.1,
    vatRate: 0.14,
    commercialTaxRate: 0.01,
    decree43Applies: false,
    goeicRequired: false,
  },
] as const;

export type FreightMode = 'sea_lcl' | 'sea_20ft' | 'sea_40ft' | 'air' | 'custom';

export const FREIGHT_BENCHMARKS_USD: Record<Exclude<FreightMode, 'custom'>, number> = {
  sea_lcl: 850,
  sea_20ft: 2600,
  sea_40ft: 3900,
  air: 4500,
};

export interface LandedCostInput {
  unitPriceUsd: number;
  quantity: number;
  freightUsd: number;
  /** Marine insurance percentage of (FOB + Freight), default 0.005 (0.5%) */
  insuranceRate?: number;
  /** Customs tariff rate decimal (e.g. 0.10 = 10%) */
  dutyRate: number;
  /** Egyptian VAT rate decimal (default 0.14 = 14%) */
  vatRate?: number;
  /** Egyptian Commercial & Industrial Profits withholding tax (default 0.01 = 1%) */
  commercialTaxRate?: number;
  /** Port handling, Nafeza ACID & customs broker clearance estimate in EGP */
  clearanceAndPortEgp?: number;
  /** Exchange rate: EGP per 1 USD */
  usdToEgpRate?: number;
  /** Optional local Egyptian factory delivered unit price (EGP) for comparison */
  localEgyptUnitPriceEgp?: number;
}

export interface CorridorComparison {
  localTotalEgp: number;
  savingsEgp: number;
  savingsPercent: number;
  recommendedCorridor: 'china' | 'egypt' | 'tie';
}

export interface LandedCostResult {
  fobUsd: number;
  freightUsd: number;
  insuranceUsd: number;
  cifUsd: number;
  cifEgp: number;
  customsDutyEgp: number;
  vatEgp: number;
  commercialTaxEgp: number;
  clearanceAndPortEgp: number;
  totalTaxesAndFeesEgp: number;
  totalLandedEgp: number;
  totalLandedUsd: number;
  landedUnitCostEgp: number;
  landedUnitCostUsd: number;
  effectiveMultiplier: number;
  comparison: CorridorComparison | null;
}

function round2(val: number): number {
  return Math.round(val * 100) / 100;
}

export function getHsPresetByCategory(categoryId: string): HsCodePreset {
  return (
    EGYPT_HS_PRESETS.find((p) => p.categoryId === categoryId) ||
    EGYPT_HS_PRESETS[EGYPT_HS_PRESETS.length - 1]
  );
}

export function calculateEgyptLandedCost(input: LandedCostInput): LandedCostResult {
  const unitPriceUsd = Math.max(0, Number(input.unitPriceUsd) || 0);
  const quantity = Math.max(1, Math.round(Number(input.quantity) || 1));
  const freightUsd = Math.max(0, Number(input.freightUsd) || 0);
  const insuranceRate = Math.max(0, input.insuranceRate ?? 0.005);
  const dutyRate = Math.max(0, Math.min(1, Number(input.dutyRate) || 0));
  const vatRate = Math.max(0, Math.min(0.5, input.vatRate ?? 0.14));
  const commercialTaxRate = Math.max(0, Math.min(0.2, input.commercialTaxRate ?? 0.01));
  const clearanceAndPortEgp = Math.max(0, input.clearanceAndPortEgp ?? 18500);
  const usdToEgpRate =
    input.usdToEgpRate && input.usdToEgpRate > 0 ? input.usdToEgpRate : DEFAULT_FX_RATES.EGP;

  const fobUsd = unitPriceUsd * quantity;
  const insuranceUsd = (fobUsd + freightUsd) * insuranceRate;
  const cifUsd = fobUsd + freightUsd + insuranceUsd;
  const cifEgp = cifUsd * usdToEgpRate;

  const customsDutyEgp = cifEgp * dutyRate;
  // Egyptian VAT applies to (CIF + Customs Duty)
  const vatEgp = (cifEgp + customsDutyEgp) * vatRate;
  const commercialTaxEgp = cifEgp * commercialTaxRate;

  const totalTaxesAndFeesEgp =
    customsDutyEgp + vatEgp + commercialTaxEgp + clearanceAndPortEgp;
  const totalLandedEgp = cifEgp + totalTaxesAndFeesEgp;
  const totalLandedUsd = totalLandedEgp / usdToEgpRate;

  const landedUnitCostEgp = totalLandedEgp / quantity;
  const landedUnitCostUsd = totalLandedUsd / quantity;
  const effectiveMultiplier = fobUsd > 0 ? totalLandedUsd / fobUsd : 1;

  let comparison: CorridorComparison | null = null;
  const localUnitEgp = Number(input.localEgyptUnitPriceEgp || 0);
  if (localUnitEgp > 0) {
    const localTotalEgp = localUnitEgp * quantity;
    const savingsEgp = localTotalEgp - totalLandedEgp;
    const savingsPercent = localTotalEgp > 0 ? (savingsEgp / localTotalEgp) * 100 : 0;

    let recommendedCorridor: CorridorComparison['recommendedCorridor'] = 'tie';
    if (savingsPercent > 3) {
      recommendedCorridor = 'china';
    } else if (savingsPercent < -3) {
      recommendedCorridor = 'egypt';
    }

    comparison = {
      localTotalEgp: round2(localTotalEgp),
      savingsEgp: round2(savingsEgp),
      savingsPercent: round2(savingsPercent),
      recommendedCorridor,
    };
  }

  return {
    fobUsd: round2(fobUsd),
    freightUsd: round2(freightUsd),
    insuranceUsd: round2(insuranceUsd),
    cifUsd: round2(cifUsd),
    cifEgp: round2(cifEgp),
    customsDutyEgp: round2(customsDutyEgp),
    vatEgp: round2(vatEgp),
    commercialTaxEgp: round2(commercialTaxEgp),
    clearanceAndPortEgp: round2(clearanceAndPortEgp),
    totalTaxesAndFeesEgp: round2(totalTaxesAndFeesEgp),
    totalLandedEgp: round2(totalLandedEgp),
    totalLandedUsd: round2(totalLandedUsd),
    landedUnitCostEgp: round2(landedUnitCostEgp),
    landedUnitCostUsd: round2(landedUnitCostUsd),
    effectiveMultiplier: round2(effectiveMultiplier),
    comparison,
  };
}
