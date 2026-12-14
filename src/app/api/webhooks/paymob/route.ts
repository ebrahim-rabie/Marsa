import { NextResponse } from 'next/server';
import {
  isPaymentAmountValid,
  verifyPaymobHmac,
  type PaymobTransactionPayload,
} from '@/lib/paymob';
import {
  createSupabaseAdminClient,
  updateOrderPaymentState,
  recordPaymentTransaction,
  getOrderByNumberAdmin,
  getPaymentByReferenceAdmin,
} from '@/lib/database';
import {
  convertCurrency,
  DEFAULT_FX_RATES,
  parseOrderFxRates,
  type CurrencyCode,
} from '@/lib/currency';
import { dispatchNotification, notifyAdmins } from '@/lib/notifications';
import { logError, logInfo, logWarn } from '@/lib/logger';

const SUPPORTED_CURRENCIES = new Set<CurrencyCode>(['USD', 'EGP', 'CNY']);

export async function POST(request: Request) {
  try {
    const searchParams = new URL(request.url).searchParams;
    const receivedHmac = searchParams.get('hmac') || '';

    const body = (await request.json()) as { obj?: PaymobTransactionPayload };
    const transaction = body.obj;

    if (!transaction) {
      return NextResponse.json({ error: 'Invalid callback payload' }, { status: 400 });
    }

    // Fail-closed, constant-time HMAC-SHA512 verification
    const isValid = verifyPaymobHmac(transaction, receivedHmac);
    if (!isValid) {
      logWarn('paymob_invalid_hmac', { orderNumber: transaction.order?.merchant_order_id });
      return NextResponse.json({ error: 'HMAC verification failed' }, { status: 401 });
    }

    const isSuccess = transaction.success === true || transaction.success === 'true';
    const orderNumber = transaction.order?.merchant_order_id || transaction.special_reference;
    const amountCents = Number(transaction.amount_cents || 0);
    const amountEgp = amountCents > 0 ? amountCents / 100 : 0;
    const transactionId = transaction.id ? String(transaction.id) : '';

    if (
      isSuccess &&
      orderNumber &&
      transactionId &&
      process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.SUPABASE_SERVICE_ROLE_KEY
    ) {
      // 1. Idempotency check — ignore duplicate webhook deliveries for the same Paymob transaction
      const existingPayment = await getPaymentByReferenceAdmin(transactionId);
      if (existingPayment) {
        return NextResponse.json({ status: 'already_processed', verified: true });
      }

      // 2. Fetch authoritative order via service-role client (server-to-server webhook has no cookies)
      const order = await getOrderByNumberAdmin(orderNumber);
      if (!order) {
        logWarn('paymob_unknown_order', { orderNumber, transactionId });
        return NextResponse.json({ error: 'Order not found' }, { status: 404 });
      }

      if (order.deposit_paid) {
        logWarn('paymob_duplicate_deposit_attempt', { orderNumber, transactionId, amountEgp });
        return NextResponse.json({ status: 'already_paid', verified: true });
      }

      // 3. Validate paid EGP amount against authoritative expected deposit (±1 EGP tolerance)
      const rawDeposit =
        order.deposit_amount !== null && order.deposit_amount > 0
          ? Number(order.deposit_amount)
          : Number((Number(order.total_value) * 0.3).toFixed(2));
      const orderCurrency: CurrencyCode = SUPPORTED_CURRENCIES.has(order.currency as CurrencyCode)
        ? (order.currency as CurrencyCode)
        : 'USD';
      const fxRates = parseOrderFxRates(order.fx_rates_snapshot) || DEFAULT_FX_RATES;
      const expectedEgp = convertCurrency(rawDeposit, orderCurrency, 'EGP', fxRates);

      if (!isPaymentAmountValid(amountEgp, expectedEgp, 1)) {
        logWarn('paymob_amount_mismatch', {
          orderNumber,
          transactionId,
          paidEgp: amountEgp,
          expectedEgp,
        });
        await recordPaymentTransaction({
          order_id: order.id,
          amount: amountEgp > 0 ? amountEgp : 0.01,
          currency: 'EGP',
          type: 'deposit',
          status: 'pending',
          method: transaction.source_data?.type || 'card',
          reference: transactionId,
          paid_at: new Date().toISOString(),
        });
        await notifyAdmins({
          type: 'payment_mismatch',
          title: `Paymob Amount Mismatch: ${orderNumber}`,
          titleAr: `اختلاف مبلغ دفع Paymob للأوردر ${orderNumber}`,
          body: `Transaction ${transactionId} paid EGP ${amountEgp.toLocaleString()}, expected EGP ${expectedEgp.toLocaleString()}. Order NOT advanced.`,
          bodyAr: `المعاملة ${transactionId} سددت ${amountEgp.toLocaleString()} ج.م والمتوقع ${expectedEgp.toLocaleString()} ج.م. لم يتم تفعيل المرحلة تلقائياً.`,
          link: `/ar/admin`,
        });
        return NextResponse.json({
          status: 'needs_review',
          verified: true,
          reason: 'amount_mismatch',
        });
      }

      // 4. Record completed payment transaction
      const recorded = await recordPaymentTransaction({
        order_id: order.id,
        amount: amountEgp,
        currency: 'EGP',
        type: 'deposit',
        status: 'completed',
        method: transaction.source_data?.type || 'card',
        reference: transactionId,
        paid_at: new Date().toISOString(),
      });

      if (!recorded) {
        return NextResponse.json(
          { error: 'Failed to persist payment transaction' },
          { status: 500 }
        );
      }

      // 5. Advance order stage to at least 4 (Deposit & Production) & mark deposit as paid
      await updateOrderPaymentState(orderNumber, {
        depositPaid: true,
        stage: Math.max(order.current_stage, 4),
      });

      // Resolve buyer preferred locale for notification deep-link
      const admin = createSupabaseAdminClient();
      const { data: buyerProfile } = await admin
        .from('users')
        .select('locale')
        .eq('id', order.buyer_id)
        .maybeSingle();
      const buyerLocale = buyerProfile?.locale === 'en' ? 'en' : 'ar';

      // 6. Notify buyer & admins of verified escrow deposit
      await Promise.allSettled([
        dispatchNotification({
          userId: order.buyer_id,
          type: 'deposit_confirmed',
          title: `Escrow Deposit Confirmed (${orderNumber})`,
          titleAr: `تم تأكيد إيداع الضمان المشروط (${orderNumber})`,
          body: `Your deposit of EGP ${amountEgp.toLocaleString()} has been verified and the order advanced to production.`,
          bodyAr: `تم تأكيد سداد مبلغ ${amountEgp.toLocaleString()} ج.م وانتقل الأوردر لمرحلة التصنيع.`,
          link: `/${buyerLocale}/dashboard/orders/${orderNumber}`,
        }),
        notifyAdmins({
          type: 'deposit_confirmed',
          title: `Paymob Deposit Confirmed: ${orderNumber}`,
          titleAr: `تأكيد دفعة Paymob للأوردر ${orderNumber}`,
          body: `Transaction ${transactionId} verified for EGP ${amountEgp.toLocaleString()}.`,
          bodyAr: `تم توثيق معاملة الدفع رقم ${transactionId} بمبلغ ${amountEgp.toLocaleString()} ج.م.`,
          link: `/ar/admin`,
        }),
      ]);
      logInfo('paymob_deposit_confirmed', { orderNumber, transactionId, amountEgp });
    }

    return NextResponse.json({ status: 'received', verified: true });
  } catch (error: unknown) {
    const errorMsg = error instanceof Error ? error.message : 'Unknown error';
    logError('paymob_webhook_exception', { error: errorMsg });
    return NextResponse.json({ error: errorMsg }, { status: 500 });
  }
}
