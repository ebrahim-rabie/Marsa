import { NextResponse } from 'next/server';
import { getLiveFxRates } from '@/lib/fx';

export async function GET() {
  const fx = await getLiveFxRates();
  return NextResponse.json(fx, {
    headers: {
      'Cache-Control': 'public, s-maxage=21600, stale-while-revalidate=3600',
    },
  });
}
