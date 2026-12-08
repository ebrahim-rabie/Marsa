import { NextResponse } from 'next/server';
import { verifyPaymobHmac, type PaymobTransactionPayload } from '@/lib/paymob';
import {
  updateOrderPaymentState,
  recordPaymentTransaction,
  getOrderByNumberAdmin,
  getPaymentByReferenceAdmin,
} from '@/lib/database';
import { dispatchNotification, notifyAdmins } from '@/lib/notifications';
import { logError, logInfo, logWarn } from '@/lib/logger';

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

      // 3. Record completed payment transaction
      const recorded = await recordPaymentTransaction({
        order_id: order.id,
        amount: amountEgp > 0 ? amountEgp : order.deposit_amount || order.total_value * 0.3,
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

      // 4. Advance order stage to at least 4 (Deposit & Production) & mark deposit as paid
      await updateOrderPaymentState(orderNumber, {
        depositPaid: true,
        stage: Math.max(order.current_stage, 4),
      });

      // 5. Notify buyer & admins of verified escrow deposit
      await Promise.allSettled([
        dispatchNotification({
          userId: order.buyer_id,
          type: 'deposit_confirmed',
          title: `Escrow Deposit Confirmed (${orderNumber})`,
          titleAr: `تم تأكيد إيداع الضمان المشروط (${orderNumber})`,
          body: `Your deposit of EGP ${amountEgp.toLocaleString()} has been verified and the order advanced to production.`,
          bodyAr: `تم تأكيد سداد مبلغ ${amountEgp.toLocaleString()} ج.م وانتقل الأوردر لمرحلة التصنيع.`,
          link: `/ar/dashboard/orders/${orderNumber}`,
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
