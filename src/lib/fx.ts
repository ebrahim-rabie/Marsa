import { DEFAULT_FX_RATES, type CurrencyCode } from '@/lib/currency';

export interface LiveFxResponse {
  rates: Record<CurrencyCode, number>;
  updatedAt: string;
  source: string;
  isLive: boolean;
}

const FX_FEED_URL = 'https://open.er-api.com/v6/latest/USD';

export async function getLiveFxRates(): Promise<LiveFxResponse> {
  const fallback: LiveFxResponse = {
    rates: { ...DEFAULT_FX_RATES },
    updatedAt: new Date().toISOString(),
    source: 'marsa-benchmark-fallback',
    isLive: false,
  };

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3500);

    const res = await fetch(FX_FEED_URL, {
      signal: controller.signal,
      next: { revalidate: 21600 }, // 6 hours
    });
    clearTimeout(timeout);

    if (!res.ok) return fallback;

    const data = (await res.json()) as {
      result?: string;
      time_last_update_utc?: string;
      rates?: Record<string, number>;
    };

    const egp = Number(data?.rates?.EGP);
    const cny = Number(data?.rates?.CNY);

    if (!Number.isFinite(egp) || egp <= 0 || !Number.isFinite(cny) || cny <= 0) {
      return fallback;
    }

    return {
      rates: {
        USD: 1,
        EGP: Math.round(egp * 100) / 100,
        CNY: Math.round(cny * 100) / 100,
      },
      updatedAt: data.time_last_update_utc || new Date().toISOString(),
      source: 'open.er-api.com',
      isLive: true,
    };
  } catch {
    return fallback;
  }
}
