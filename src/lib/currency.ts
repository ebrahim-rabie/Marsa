export type CurrencyCode = 'USD' | 'EGP' | 'CNY';

export interface FXRateSnapshot {
  baseCurrency: CurrencyCode;
  rates: Record<CurrencyCode, number>;
  lockedAt: string;
  source: string;
}

// Current indicative benchmark rates (Egypt/China B2B trade corridor)
export const DEFAULT_FX_RATES: Record<CurrencyCode, number> = {
  USD: 1.0,
  EGP: 50.50, // 1 USD = 50.50 EGP
  CNY: 7.25,  // 1 USD = 7.25 CNY (Chinese Yuan)
};

export function convertCurrency(
  amount: number,
  from: CurrencyCode,
  to: CurrencyCode,
  customRates: Record<CurrencyCode, number> = DEFAULT_FX_RATES
): number {
  if (from === to) return amount;
  // Convert from origin to USD, then from USD to target
  const amountInUsd = amount / customRates[from];
  const targetAmount = amountInUsd * customRates[to];
  return Math.round(targetAmount * 100) / 100;
}

export function formatCurrency(
  amount: number,
  currency: CurrencyCode,
  locale: string = 'ar'
): string {
  const isAr = locale === 'ar';
  const symbols: Record<CurrencyCode, { ar: string; en: string }> = {
    USD: { ar: 'دولار', en: 'USD' },
    EGP: { ar: 'ج.م', en: 'EGP' },
    CNY: { ar: 'يوان', en: 'CNY (¥)' },
  };

  const formattedNum = amount.toLocaleString(isAr ? 'ar-EG' : 'en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  return `${formattedNum} ${symbols[currency][isAr ? 'ar' : 'en']}`;
}

export function getOrderFxSnapshot(
  orderTotalUsd: number,
  customRates: Record<CurrencyCode, number> = DEFAULT_FX_RATES
): {
  usd: number;
  egp: number;
  cny: number;
  rates: Record<CurrencyCode, number>;
  lockedDate: string;
} {
  return {
    usd: orderTotalUsd,
    egp: convertCurrency(orderTotalUsd, 'USD', 'EGP', customRates),
    cny: convertCurrency(orderTotalUsd, 'USD', 'CNY', customRates),
    rates: customRates,
    lockedDate: new Date().toISOString().split('T')[0],
  };
}

/**
 * Extracts validated USD/EGP/CNY exchange rates from an orders.fx_rates_snapshot JSONB payload.
 * Supports both flat `{ USD, EGP, CNY }` and nested `{ rates: { USD, EGP, CNY } }` shapes.
 */
export function parseOrderFxRates(snapshot: unknown): Record<CurrencyCode, number> | null {
  if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) {
    return null;
  }

  const record = snapshot as Record<string, unknown>;
  const source =
    record.rates && typeof record.rates === 'object' && !Array.isArray(record.rates)
      ? (record.rates as Record<string, unknown>)
      : record;

  const usd = Number(source.USD ?? 1);
  const egp = Number(source.EGP);
  const cny = Number(source.CNY);

  if (
    !Number.isFinite(usd) ||
    usd <= 0 ||
    !Number.isFinite(egp) ||
    egp <= 0 ||
    !Number.isFinite(cny) ||
    cny <= 0
  ) {
    return null;
  }

  return {
    USD: usd,
    EGP: Math.round(egp * 100) / 100,
    CNY: Math.round(cny * 100) / 100,
  };
}

export function buildOrderFxSnapshotPayload(params: {
  rates: Record<CurrencyCode, number>;
  source: string;
  updatedAt: string;
  isLive: boolean;
}) {
  return {
    USD: params.rates.USD,
    EGP: params.rates.EGP,
    CNY: params.rates.CNY,
    rates: params.rates,
    source: params.source,
    updatedAt: params.updatedAt,
    isLive: params.isLive,
    lockedAt: new Date().toISOString(),
  };
}
