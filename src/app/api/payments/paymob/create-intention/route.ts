import { NextResponse } from 'next/server';
import { createPaymobIntention } from '@/lib/paymob';
import { createServerSupabaseClient, getOrderByNumber } from '@/lib/database';
import { convertCurrency, parseOrderFxRates, type CurrencyCode } from '@/lib/currency';
import { getLiveFxRates } from '@/lib/fx';
import { isDemoModeEnabledServer } from '@/lib/config';
import { checkRateLimit, getClientIpFromHeaders } from '@/lib/rate-limit';
import { logError, logWarn } from '@/lib/logger';

const SUPPORTED_CURRENCIES = new Set<CurrencyCode>(['USD', 'EGP', 'CNY']);

export async function POST(request: Request) {
  try {
    const clientIp = getClientIpFromHeaders(request.headers);
    const rl = await checkRateLimit({
      key: `paymob_intention:${clientIp}`,
      limit: 10,
      windowMs: 15 * 60 * 1000,
    });
    if (!rl.allowed) {
      logWarn('rate_limit_exceeded', {
        endpoint: '/api/payments/paymob/create-intention',
        clientIp,
        retryAfterSeconds: rl.retryAfterSeconds,
      });
      return NextResponse.json(
        { error: 'Too many payment attempts. Please wait a few minutes and try again.' },
        {
          status: 429,
          headers: { 'Retry-After': String(rl.retryAfterSeconds) },
        }
      );
    }

    const body = await request.json();
    const { orderNumber, customer, locale } = body as {
      orderNumber?: string;
      customer?: { firstName?: string; lastName?: string; email?: string; phone?: string };
      locale?: 'ar' | 'en';
    };

    if (!orderNumber || !customer?.phone) {
      return NextResponse.json(
        { error: 'Missing required fields: orderNumber, customer.phone' },
        { status: 400 }
      );
    }

    const safeLocale = locale === 'en' ? 'en' : 'ar';

    // Require an authenticated Supabase session
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }

    // Fetch authoritative order and verify buyer ownership
    const order = await getOrderByNumber(orderNumber);
    if (!order) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 });
    }

    if (order.buyer_id !== user.id) {
      return NextResponse.json(
        { error: 'Forbidden: You are not authorized to pay for this order' },
        { status: 403 }
      );
    }

    if (order.deposit_paid) {
      return NextResponse.json(
        { error: 'Deposit for this order has already been paid' },
        { status: 409 }
      );
    }

    // Derive authoritative EGP deposit amount strictly from the database order record
    const rawDeposit =
      order.deposit_amount !== null && order.deposit_amount > 0
        ? Number(order.deposit_amount)
        : Number((Number(order.total_value) * 0.3).toFixed(2));

    const orderCurrency: CurrencyCode = SUPPORTED_CURRENCIES.has(order.currency as CurrencyCode)
      ? (order.currency as CurrencyCode)
      : 'USD';

    const lockedRates = parseOrderFxRates(order.fx_rates_snapshot);
    const fxRates = lockedRates || (await getLiveFxRates()).rates;
    const authoritativeAmountEgp = convertCurrency(rawDeposit, orderCurrency, 'EGP', fxRates);

    if (authoritativeAmountEgp <= 0) {
      return NextResponse.json({ error: 'Invalid order deposit amount' }, { status: 400 });
    }

    if (!process.env.PAYMOB_SECRET_KEY) {
      if (isDemoModeEnabledServer()) {
        return NextResponse.json({
          mock: true,
          message: 'Paymob credentials not configured in local demo mode. Simulated checkout.',
          checkoutUrl: `/${safeLocale}/dashboard/orders/${orderNumber}?payment=simulated_success`,
        });
      }
      return NextResponse.json(
        { error: 'Payment gateway is not configured in this environment' },
        { status: 503 }
      );
    }

    const intention = await createPaymobIntention({
      amountEgp: authoritativeAmountEgp,
      orderNumber,
      locale: safeLocale,
      customer: {
        firstName: customer.firstName || 'Buyer',
        lastName: customer.lastName || 'Marsa',
        email: customer.email || user.email || 'support@marsa.trade',
        phone: customer.phone,
      },
    });

    return NextResponse.json({
      success: true,
      clientSecret: intention.client_secret,
      id: intention.id,
      amountEgp: authoritativeAmountEgp,
      checkoutUrl: `https://accept.paymob.com/unifiedcheckout/?publicKey=${process.env.NEXT_PUBLIC_PAYMOB_PUBLIC_KEY || ''}&clientSecret=${intention.client_secret}`,
    });
  } catch (error: unknown) {
    const errorMsg = error instanceof Error ? error.message : 'Unknown error';
    logError('paymob_create_intention_failed', { error: errorMsg });
    return NextResponse.json({ error: errorMsg }, { status: 500 });
  }
}
