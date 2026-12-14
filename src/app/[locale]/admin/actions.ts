'use server';

import { revalidatePath } from 'next/cache';
import {
  createSupabaseAdminClient,
  getCurrentAuthContext,
  isValidUuid,
  type BuyRequestStatus,
  type InspectionResult,
  type TradeCreditStatus,
  type VerificationMethod,
} from '@/lib/database';
import { dispatchNotification } from '@/lib/notifications';
import { getDealStageMeta } from '@/lib/constants';
import {
  convertCurrency,
  DEFAULT_FX_RATES,
  parseOrderFxRates,
  type CurrencyCode,
} from '@/lib/currency';
import { isPaymentAmountValid } from '@/lib/paymob';

export interface AdminActionResponse {
  success: boolean;
  error?: string;
}

async function requireAdmin(isAr: boolean) {
  const auth = await getCurrentAuthContext();
  if (!auth || auth.profile?.role !== 'admin') {
    return {
      ok: false as const,
      error: isAr
        ? 'هذا الإجراء مقتصر على مسؤولي الإدارة فقط'
        : 'Admin privileges required',
    };
  }
  return { ok: true as const, auth };
}

export async function resolveDisputeAction(input: {
  disputeId: string;
  orderId: string;
  decision: 'refund_buyer' | 'mediated_settlement' | 'release_supplier';
  settlementAmount?: number;
  notes: string;
  locale?: string;
}): Promise<AdminActionResponse> {
  const locale = input.locale === 'en' ? 'en' : 'ar';
  const isAr = locale === 'ar';

  const guard = await requireAdmin(isAr);
  if (!guard.ok) return { success: false, error: guard.error };

  if (!isValidUuid(input.disputeId) || !isValidUuid(input.orderId)) {
    return {
      success: false,
      error: isAr ? 'معرّف النزاع أو الطلب غير صالح' : 'Invalid dispute or order ID',
    };
  }

  const customAmount =
    input.settlementAmount !== undefined && Number.isFinite(Number(input.settlementAmount))
      ? Number(input.settlementAmount)
      : null;

  if (
    input.decision === 'mediated_settlement' &&
    customAmount !== null &&
    customAmount <= 0
  ) {
    return {
      success: false,
      error: isAr
        ? 'يرجى إدخال قيمة تسوية صحيحة أكبر من صفر'
        : 'Please enter a valid positive settlement amount',
    };
  }

  try {
    const admin = createSupabaseAdminClient();
    const now = new Date().toISOString();

    const { data: orderSnapshot, error: snapErr } = await admin
      .from('orders')
      .select('id, order_number, buyer_id, total_value, deposit_amount, balance_amount, currency')
      .eq('id', input.orderId)
      .single();

    if (snapErr || !orderSnapshot) {
      return {
        success: false,
        error: snapErr?.message || (isAr ? 'الطلب غير موجود' : 'Order not found'),
      };
    }

    const currency = orderSnapshot.currency || 'USD';
    const defaultRefund = Number(
      orderSnapshot.deposit_amount ?? Number(orderSnapshot.total_value) * 0.3
    );
    const defaultBalance = Number(
      orderSnapshot.balance_amount ?? Number(orderSnapshot.total_value) * 0.7
    );
    const settledAmount =
      input.decision === 'refund_buyer'
        ? customAmount && customAmount > 0
          ? customAmount
          : defaultRefund
        : input.decision === 'mediated_settlement'
        ? customAmount && customAmount > 0
          ? customAmount
          : Number((Number(orderSnapshot.total_value) * 0.1).toFixed(2))
        : defaultBalance;

    const decisionLabel: Record<typeof input.decision, string> = {
      refund_buyer: `Refund to buyer (${currency} ${settledAmount.toLocaleString()})`,
      mediated_settlement: `Mediated settlement rebate (${currency} ${settledAmount.toLocaleString()})`,
      release_supplier: `Dispute rejected — release balance to supplier (${currency} ${settledAmount.toLocaleString()})`,
    };

    const resolutionSummary = input.notes.trim()
      ? `${decisionLabel[input.decision]} — ${input.notes.trim()}`
      : decisionLabel[input.decision];

    const { error: disputeErr } = await admin
      .from('disputes')
      .update({
        status: 'resolved',
        resolution: resolutionSummary,
        resolved_at: now,
        updated_at: now,
      })
      .eq('id', input.disputeId);

    if (disputeErr) {
      return { success: false, error: disputeErr.message };
    }

    const { data: updatedOrder, error: orderErr } = await admin
      .from('orders')
      .update({
        status: input.decision === 'refund_buyer' ? 'cancelled' : 'active',
        balance_released: input.decision !== 'refund_buyer',
        updated_at: now,
      })
      .eq('id', input.orderId)
      .select('buyer_id, order_number')
      .single();

    if (orderErr) {
      return { success: false, error: orderErr.message };
    }

    // Record corresponding arbitration settlement entry in payments ledger
    if (settledAmount > 0) {
      await admin.from('payments').insert({
        order_id: input.orderId,
        type: input.decision === 'release_supplier' ? 'balance' : 'refund',
        amount: Number(settledAmount.toFixed(2)),
        currency,
        status: input.decision === 'refund_buyer' ? 'refunded' : 'completed',
        method: 'admin_arbitration',
        reference: `ARB-${input.disputeId.slice(0, 8)}-${Date.now()}`,
        paid_at: now,
      });
    }

    if (updatedOrder?.buyer_id) {
      await dispatchNotification({
        userId: updatedOrder.buyer_id,
        type: 'dispute_resolved',
        title: `Dispute Ruling Issued (${updatedOrder.order_number})`,
        titleAr: `صدور قرار التحكيم للأوردر ${updatedOrder.order_number}`,
        body: resolutionSummary,
        bodyAr: `قرار التحكيم: ${resolutionSummary}`,
        link: `/${locale}/dashboard/orders/${updatedOrder.order_number}`,
      });
    }

    revalidatePath(`/${locale}/admin`);
    revalidatePath(`/${locale}/dashboard`);
    return { success: true };
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Failed to resolve dispute',
    };
  }
}

const VALID_RFQ_STATUSES = new Set<BuyRequestStatus>([
  'pending',
  'sourcing',
  'quotes_ready',
  'buyer_reviewing',
  'accepted',
  'expired',
  'cancelled',
]);

export async function updateBuyRequestStatusAction(input: {
  rfqId: string;
  status: BuyRequestStatus;
  locale?: string;
}): Promise<AdminActionResponse> {
  const locale = input.locale === 'en' ? 'en' : 'ar';
  const isAr = locale === 'ar';

  const guard = await requireAdmin(isAr);
  if (!guard.ok) return { success: false, error: guard.error };

  if (!isValidUuid(input.rfqId) || !VALID_RFQ_STATUSES.has(input.status)) {
    return {
      success: false,
      error: isAr ? 'بيانات طلب الشراء غير صالحة' : 'Invalid RFQ ID or status',
    };
  }

  try {
    const admin = createSupabaseAdminClient();
    const { data: rfq, error } = await admin
      .from('buy_requests')
      .update({ status: input.status, updated_at: new Date().toISOString() })
      .eq('id', input.rfqId)
      .select('buyer_id, request_number, product_name, contact_email')
      .single();

    if (error) {
      return { success: false, error: error.message };
    }

    if (input.status === 'quotes_ready' && (rfq?.buyer_id || rfq?.contact_email)) {
      await dispatchNotification({
        userId: rfq.buyer_id,
        email: rfq.contact_email,
        type: 'quotes_ready',
        title: `Quotes Ready for ${rfq.request_number}`,
        titleAr: `عروض الأسعار جاهزة للطلب ${rfq.request_number}`,
        body: `Verified quotes for ${rfq.product_name} are ready to compare side-by-side.`,
        bodyAr: `عروض المصانع الموثّقة لمنتج ${rfq.product_name} جاهزة الآن للمقارنة والاختيار.`,
        link: `/${locale}/dashboard`,
      });
    }

    revalidatePath(`/${locale}/admin`);
    revalidatePath(`/${locale}/supplier-portal`);
    revalidatePath(`/${locale}/dashboard`);
    return { success: true };
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Failed to update RFQ status',
    };
  }
}

const VALID_METHODS = new Set<VerificationMethod>([
  'documents',
  'video_call',
  'on_site_audit',
]);

export async function updateSupplierVerificationAction(input: {
  supplierId: string;
  level: number;
  method: VerificationMethod;
  notes?: string;
  locale?: string;
}): Promise<AdminActionResponse> {
  const locale = input.locale === 'en' ? 'en' : 'ar';
  const isAr = locale === 'ar';

  const guard = await requireAdmin(isAr);
  if (!guard.ok) return { success: false, error: guard.error };

  const safeLevel = Math.min(3, Math.max(0, Math.round(input.level)));
  if (!isValidUuid(input.supplierId) || !VALID_METHODS.has(input.method)) {
    return {
      success: false,
      error: isAr ? 'بيانات التوثيق غير صالحة' : 'Invalid verification payload',
    };
  }

  try {
    const admin = createSupabaseAdminClient();
    const now = new Date().toISOString();

    const { error: supErr } = await admin
      .from('suppliers')
      .update({
        verification_level: safeLevel,
        verified_at: safeLevel > 0 ? now : null,
        updated_at: now,
      })
      .eq('id', input.supplierId);

    if (supErr) {
      return { success: false, error: supErr.message };
    }

    if (safeLevel >= 1) {
      const expiresAt = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString();
      await admin.from('supplier_verifications').insert({
        supplier_id: input.supplierId,
        level: safeLevel,
        method: input.method,
        verified_by: guard.auth.userId,
        notes: input.notes?.trim() || `Verified at level ${safeLevel} by admin`,
        expires_at: expiresAt,
      });
    }

    revalidatePath(`/${locale}/admin`);
    revalidatePath(`/${locale}/suppliers`);
    revalidatePath(`/${locale}/suppliers/${input.supplierId}`);
    return { success: true };
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Failed to update verification level',
    };
  }
}

const VALID_QC_RESULTS = new Set<InspectionResult>(['passed', 'failed', 'conditional']);

export async function uploadInspectionReportAction(input: {
  orderId: string;
  orderNumber: string;
  inspector: string;
  inspectionDate: string;
  result: InspectionResult;
  totalUnits: number;
  defectiveUnits: number;
  reportUrl?: string;
  notes?: string;
  locale?: string;
}): Promise<AdminActionResponse> {
  const locale = input.locale === 'en' ? 'en' : 'ar';
  const isAr = locale === 'ar';

  const guard = await requireAdmin(isAr);
  if (!guard.ok) return { success: false, error: guard.error };

  if (
    !isValidUuid(input.orderId) ||
    !input.inspector.trim() ||
    !input.inspectionDate ||
    !VALID_QC_RESULTS.has(input.result)
  ) {
    return {
      success: false,
      error: isAr ? 'يرجى استكمال بيانات تقرير الفحص' : 'Please fill all required inspection fields',
    };
  }

  try {
    const admin = createSupabaseAdminClient();
    const { error: repErr } = await admin.from('inspection_reports').insert({
      order_id: input.orderId,
      inspector: input.inspector.trim(),
      inspection_date: input.inspectionDate,
      result: input.result,
      total_units: Math.max(0, Math.round(input.totalUnits || 0)),
      defective_units: Math.max(0, Math.round(input.defectiveUnits || 0)),
      report_url: input.reportUrl?.trim() || null,
      notes: input.notes?.trim() || null,
    });

    if (repErr) {
      return { success: false, error: repErr.message };
    }

    const { data: order } = await admin
      .from('orders')
      .select('buyer_id, current_stage')
      .eq('id', input.orderId)
      .single();

    if (order) {
      await admin
        .from('orders')
        .update({
          current_stage: Math.max(order.current_stage, 5),
          updated_at: new Date().toISOString(),
        })
        .eq('id', input.orderId);

      await dispatchNotification({
        userId: order.buyer_id,
        type: 'inspection_uploaded',
        title: `Inspection Report Ready (${input.orderNumber})`,
        titleAr: `تقرير الفحص الميداني جاهز للأوردر ${input.orderNumber}`,
        body: `${input.inspector.trim()} recorded result: ${input.result.toUpperCase()}. Please review and approve balance release.`,
        bodyAr: `رفع مكتب الفحص (${input.inspector.trim()}) النتيجة: ${input.result}. يرجى المراجعة واعتماد الإفراج عن الرصيد.`,
        link: `/${locale}/dashboard/orders/${input.orderNumber}`,
      });
    }

    revalidatePath(`/${locale}/admin`);
    revalidatePath(`/${locale}/dashboard/orders/${input.orderNumber}`);
    return { success: true };
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Failed to upload inspection report',
    };
  }
}

export async function confirmPaymentAction(input: {
  paymentId: string;
  orderNumber: string;
  locale?: string;
}): Promise<AdminActionResponse> {
  const locale = input.locale === 'en' ? 'en' : 'ar';
  const isAr = locale === 'ar';

  const guard = await requireAdmin(isAr);
  if (!guard.ok) return { success: false, error: guard.error };

  if (!isValidUuid(input.paymentId)) {
    return {
      success: false,
      error: isAr ? 'معرّف الدفعة غير صالح' : 'Invalid payment ID',
    };
  }

  try {
    const admin = createSupabaseAdminClient();
    const now = new Date().toISOString();

    const { data: pendingPay, error: pendingErr } = await admin
      .from('payments')
      .select('id, order_id, amount, currency, type, status, reference')
      .eq('id', input.paymentId)
      .single();

    if (pendingErr || !pendingPay) {
      return {
        success: false,
        error: pendingErr?.message || (isAr ? 'الدفعة غير موجودة' : 'Payment record not found'),
      };
    }

    if (pendingPay.status === 'completed') {
      return {
        success: false,
        error: isAr ? 'تم تأكيد هذه الدفعة مسبقاً' : 'This payment is already confirmed',
      };
    }

    const { data: order, error: ordFetchErr } = await admin
      .from('orders')
      .select(
        'id, order_number, buyer_id, current_stage, deposit_paid, deposit_amount, total_value, currency, fx_rates_snapshot'
      )
      .eq('id', pendingPay.order_id)
      .single();

    if (ordFetchErr || !order) {
      return {
        success: false,
        error: ordFetchErr?.message || (isAr ? 'الطلب المرتبط غير موجود' : 'Order not found'),
      };
    }

    if (order.deposit_paid) {
      return {
        success: false,
        error: isAr
          ? 'تم سداد وتأكيد مقدم هذا الطلب بالفعل'
          : 'Deposit for this order has already been paid',
      };
    }

    const supported = new Set<CurrencyCode>(['USD', 'EGP', 'CNY']);
    const orderCurrency: CurrencyCode = supported.has(order.currency as CurrencyCode)
      ? (order.currency as CurrencyCode)
      : 'USD';
    const paymentCurrency: CurrencyCode = supported.has(pendingPay.currency as CurrencyCode)
      ? (pendingPay.currency as CurrencyCode)
      : orderCurrency;
    const fxRates = parseOrderFxRates(order.fx_rates_snapshot) || DEFAULT_FX_RATES;
    const expectedDeposit =
      order.deposit_amount !== null && Number(order.deposit_amount) > 0
        ? Number(order.deposit_amount)
        : Number((Number(order.total_value) * 0.3).toFixed(2));
    const paidInOrderCurrency = convertCurrency(
      Number(pendingPay.amount),
      paymentCurrency,
      orderCurrency,
      fxRates
    );

    if (!isPaymentAmountValid(paidInOrderCurrency, expectedDeposit, 1)) {
      return {
        success: false,
        error: isAr
          ? `قيمة التحويل (${pendingPay.currency} ${Number(pendingPay.amount).toLocaleString()}) لا تطابق المقدم المطلوب (${orderCurrency} ${expectedDeposit.toLocaleString()})`
          : `Transfer amount (${pendingPay.currency} ${Number(pendingPay.amount).toLocaleString()}) does not match expected deposit (${orderCurrency} ${expectedDeposit.toLocaleString()})`,
      };
    }

    const { data: payment, error: payErr } = await admin
      .from('payments')
      .update({
        status: 'completed',
        paid_at: now,
        updated_at: now,
      })
      .eq('id', input.paymentId)
      .eq('status', 'pending')
      .select('id, order_id, amount, currency, type, reference')
      .single();

    if (payErr || !payment) {
      return {
        success: false,
        error: payErr?.message || (isAr ? 'تعذر تأكيد الدفعة' : 'Failed to confirm payment'),
      };
    }

    const resolvedOrderNumber = order.order_number || input.orderNumber;
    const nextStage = Math.max(order.current_stage, 4);

    const { error: ordUpdateErr } = await admin
      .from('orders')
      .update({
        deposit_paid: true,
        current_stage: nextStage,
        updated_at: now,
      })
      .eq('id', order.id);

    if (ordUpdateErr) {
      return { success: false, error: ordUpdateErr.message };
    }

    await Promise.all([
      admin.from('order_stages').upsert(
        {
          order_id: order.id,
          stage: 3,
          status: 'completed',
          completed_at: now,
          notes: `Bank deposit confirmed (Ref: ${payment.reference || payment.id})`,
          updated_by: guard.auth.userId,
        },
        { onConflict: 'order_id,stage' }
      ),
      admin.from('order_stages').upsert(
        {
          order_id: order.id,
          stage: 4,
          status: 'active',
          started_at: now,
          notes: 'Deposit verified by Marsa Operations — production authorized',
          updated_by: guard.auth.userId,
        },
        { onConflict: 'order_id,stage' }
      ),
    ]);

    await dispatchNotification({
      userId: order.buyer_id,
      type: 'deposit_confirmed',
      title: `Bank Deposit Verified (${resolvedOrderNumber})`,
      titleAr: `تم تأكيد التحويل البنكي للأوردر ${resolvedOrderNumber}`,
      body: `Your deposit of ${payment.currency} ${Number(payment.amount).toLocaleString()} (Ref: ${payment.reference || 'N/A'}) has been verified. Production is now underway.`,
      bodyAr: `تم تأكيد استلام التحويل البنكي بقيمة ${Number(payment.amount).toLocaleString()} ${payment.currency} (مرجع: ${payment.reference || 'N/A'}) وانتقل الطلب لمرحلة التصنيع.`,
      link: `/${locale}/dashboard/orders/${resolvedOrderNumber}`,
    });

    revalidatePath(`/${locale}/admin`);
    revalidatePath(`/${locale}/dashboard`);
    revalidatePath(`/${locale}/dashboard/orders/${resolvedOrderNumber}`);
    return { success: true };
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Failed to confirm payment',
    };
  }
}

export async function adminSubmitQuoteAction(input: {
  buyRequestId: string;
  supplierId: string;
  unitPrice: number;
  currency?: string;
  moq?: number;
  leadTimeDays?: number;
  incoterm?: string;
  shippingMethod?: string;
  shippingCost?: number;
  estimatedCustoms?: number;
  paymentTerms?: string;
  notes?: string;
  validDays?: number;
  locale?: string;
}): Promise<AdminActionResponse> {
  const locale = input.locale === 'en' ? 'en' : 'ar';
  const isAr = locale === 'ar';

  const guard = await requireAdmin(isAr);
  if (!guard.ok) return { success: false, error: guard.error };

  const unitPrice = Number(input.unitPrice);
  if (
    !isValidUuid(input.buyRequestId) ||
    !isValidUuid(input.supplierId) ||
    !Number.isFinite(unitPrice) ||
    unitPrice <= 0
  ) {
    return {
      success: false,
      error: isAr
        ? 'يرجى اختيار مصنع وإدخال سعر وحدة صالح أكبر من الصفر'
        : 'Please select a supplier and enter a valid unit price greater than 0',
    };
  }

  const currency =
    input.currency === 'EGP' || input.currency === 'CNY' ? input.currency : 'USD';
  const shippingCost = Math.max(0, Number(input.shippingCost) || 0);
  const estimatedCustoms = Math.max(0, Number(input.estimatedCustoms) || 0);
  const moq = input.moq && Number(input.moq) > 0 ? Math.round(Number(input.moq)) : null;
  const leadTimeDays =
    input.leadTimeDays && Number(input.leadTimeDays) > 0
      ? Math.round(Number(input.leadTimeDays))
      : null;
  const validDays = Math.min(90, Math.max(1, Math.round(Number(input.validDays) || 14)));

  try {
    const admin = createSupabaseAdminClient();
    const { data: rfq, error: rfqErr } = await admin
      .from('buy_requests')
      .select('id, buyer_id, request_number, product_name, quantity, status, contact_email')
      .eq('id', input.buyRequestId)
      .single();

    if (rfqErr || !rfq) {
      return {
        success: false,
        error: rfqErr?.message || (isAr ? 'طلب الشراء غير موجود' : 'Buy request not found'),
      };
    }

    const totalPrice = Number((unitPrice * rfq.quantity).toFixed(2));
    const estimatedTotal = Number((totalPrice + shippingCost + estimatedCustoms).toFixed(2));
    const validUntil = new Date(Date.now() + validDays * 24 * 60 * 60 * 1000).toISOString();

    const { error: quoteErr } = await admin.from('quotes').insert({
      buy_request_id: rfq.id,
      supplier_id: input.supplierId,
      unit_price: unitPrice,
      currency,
      moq,
      total_price: totalPrice,
      lead_time_days: leadTimeDays,
      shipping_method: input.shippingMethod?.trim() || null,
      shipping_cost: shippingCost,
      estimated_customs: estimatedCustoms,
      estimated_total: estimatedTotal,
      incoterm: input.incoterm?.trim() || 'FOB',
      payment_terms: input.paymentTerms?.trim() || '30% Deposit / 70% After Inspection',
      status: 'pending',
      notes: input.notes?.trim() || null,
      submitted_by: guard.auth.userId,
      valid_until: validUntil,
    });

    if (quoteErr) {
      return { success: false, error: quoteErr.message };
    }

    if (rfq.status === 'pending' || rfq.status === 'sourcing') {
      await admin
        .from('buy_requests')
        .update({ status: 'quotes_ready', updated_at: new Date().toISOString() })
        .eq('id', rfq.id);
    }

    if (rfq.buyer_id || rfq.contact_email) {
      await dispatchNotification({
        userId: rfq.buyer_id,
        email: rfq.contact_email,
        type: 'quote_received',
        title: `New Verified Quote for ${rfq.request_number || 'RFQ'}`,
        titleAr: `عرض سعر جديد وموثّق للطلب ${rfq.request_number || 'RFQ'}`,
        body: `A new quote (${currency} ${estimatedTotal.toLocaleString()} landed) for ${rfq.product_name} is ready in your dashboard.`,
        bodyAr: `تمت إضافة عرض سعر جديد لمنتج ${rfq.product_name} بإجمالي واصل تقديري ${estimatedTotal.toLocaleString()} ${currency}.`,
        link: `/${locale}/dashboard`,
      });
    }

    revalidatePath(`/${locale}/admin`);
    revalidatePath(`/${locale}/dashboard`);
    return { success: true };
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Failed to submit quote',
    };
  }
}

export async function adminAdvanceStageAction(input: {
  orderId: string;
  orderNumber: string;
  targetStage: number;
  notes?: string;
  locale?: string;
}): Promise<AdminActionResponse> {
  const locale = input.locale === 'en' ? 'en' : 'ar';
  const isAr = locale === 'ar';

  const guard = await requireAdmin(isAr);
  if (!guard.ok) return { success: false, error: guard.error };

  const targetStage = Math.round(Number(input.targetStage));
  if (!isValidUuid(input.orderId) || targetStage < 1 || targetStage > 7) {
    return {
      success: false,
      error: isAr ? 'المرحلة المطلوبة أو رقم الأوردر غير صالح' : 'Invalid order ID or target stage (1-7)',
    };
  }

  try {
    const admin = createSupabaseAdminClient();
    const now = new Date().toISOString();

    const { data: order, error: fetchErr } = await admin
      .from('orders')
      .select('id, order_number, buyer_id, current_stage, status, deposit_paid, balance_released')
      .eq('id', input.orderId)
      .single();

    if (fetchErr || !order) {
      return {
        success: false,
        error: fetchErr?.message || (isAr ? 'الطلب غير موجود' : 'Order not found'),
      };
    }

    const trimmedNotes = input.notes?.trim() || '';
    const isSkippingStages = Math.abs(targetStage - order.current_stage) > 1;
    if (isSkippingStages && !trimmedNotes) {
      return {
        success: false,
        error: isAr
          ? 'يلزم كتابة ملاحظة تدقيق عند تخطي أكثر من مرحلة واحدة'
          : 'An audit note is required when skipping multiple stages',
      };
    }

    const resolvedOrderNumber = order.order_number || input.orderNumber;
    const isFinalStage = targetStage === 7;

    if (isFinalStage) {
      if (!order.deposit_paid || !order.balance_released) {
        return {
          success: false,
          error: isAr
            ? 'لا يمكن إغلاق الطلب في المرحلة 7 قبل تأكيد المقدم والإفراج عن الرصيد المتبقي'
            : 'Cannot complete Stage 7 before deposit is paid and balance is released',
        };
      }

      const { data: openDispute } = await admin
        .from('disputes')
        .select('id')
        .eq('order_id', order.id)
        .in('status', ['open', 'investigating', 'escalated'])
        .limit(1)
        .maybeSingle();

      if (openDispute || order.status === 'disputed') {
        return {
          success: false,
          error: isAr
            ? 'لا يمكن إكمال الطلب لوجود نزاع مفتوح غير محلول'
            : 'Cannot complete an order with an active unresolved dispute',
        };
      }
    }

    const { error: updateErr } = await admin
      .from('orders')
      .update({
        current_stage: targetStage,
        status: isFinalStage ? 'completed' : order.status,
        completed_at: isFinalStage ? now : undefined,
        actual_delivery: isFinalStage ? now.split('T')[0] : undefined,
        updated_at: now,
      })
      .eq('id', order.id);

    if (updateErr) {
      return { success: false, error: updateErr.message };
    }

    const stageOps = [];
    if (targetStage > 1) {
      stageOps.push(
        admin.from('order_stages').upsert(
          {
            order_id: order.id,
            stage: targetStage - 1,
            status: 'completed',
            completed_at: now,
            updated_by: guard.auth.userId,
          },
          { onConflict: 'order_id,stage' }
        )
      );
    }

    stageOps.push(
      admin.from('order_stages').upsert(
        {
          order_id: order.id,
          stage: targetStage,
          status: isFinalStage ? 'completed' : 'active',
          started_at: now,
          completed_at: isFinalStage ? now : null,
          notes: input.notes?.trim() || null,
          updated_by: guard.auth.userId,
        },
        { onConflict: 'order_id,stage' }
      )
    );

    await Promise.all(stageOps);

    const stageMeta = getDealStageMeta(targetStage);
    const notesSuffix = input.notes?.trim() ? ` — ${input.notes.trim()}` : '';

    await dispatchNotification({
      userId: order.buyer_id,
      type: 'stage_updated',
      title: `Order ${resolvedOrderNumber} → Stage ${stageMeta.stage}: ${stageMeta.labelEn}`,
      titleAr: `تحديث الأوردر ${resolvedOrderNumber} ← المرحلة ${stageMeta.stage}: ${stageMeta.labelAr}`,
      body: `Marsa Operations updated your order to stage ${stageMeta.stage} (${stageMeta.labelEn})${notesSuffix}.`,
      bodyAr: `حدّث فريق عمليات مرسى حالة طلبك إلى المرحلة ${stageMeta.stage} (${stageMeta.labelAr})${notesSuffix}.`,
      link: `/${locale}/dashboard/orders/${resolvedOrderNumber}`,
    });

    revalidatePath(`/${locale}/admin`);
    revalidatePath(`/${locale}/dashboard`);
    revalidatePath(`/${locale}/dashboard/orders/${resolvedOrderNumber}`);
    return { success: true };
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Failed to advance order stage',
    };
  }
}

const VALID_CREDIT_STATUSES = new Set<TradeCreditStatus>([
  'submitted',
  'under_review',
  'pre_approved',
  'partner_referred',
  'declined',
]);

export async function reviewTradeCreditAction(input: {
  applicationId: string;
  status: TradeCreditStatus;
  partnerName?: string;
  reviewerNotes?: string;
  locale?: string;
}): Promise<AdminActionResponse> {
  const locale = input.locale === 'en' ? 'en' : 'ar';
  const isAr = locale === 'ar';

  const guard = await requireAdmin(isAr);
  if (!guard.ok) return { success: false, error: guard.error };

  if (!isValidUuid(input.applicationId) || !VALID_CREDIT_STATUSES.has(input.status)) {
    return {
      success: false,
      error: isAr ? 'بيانات طلب التمويل غير صالحة' : 'Invalid trade credit review payload',
    };
  }

  try {
    const admin = createSupabaseAdminClient();
    const { data: app, error } = await admin
      .from('trade_credit_applications')
      .update({
        status: input.status,
        partner_name: input.partnerName?.trim() || null,
        reviewer_notes: input.reviewerNotes?.trim() || null,
        reviewed_by: guard.auth.userId,
        updated_at: new Date().toISOString(),
      })
      .eq('id', input.applicationId)
      .select('applicant_id, requested_amount, currency')
      .single();

    if (error || !app) {
      return {
        success: false,
        error: error?.message || (isAr ? 'تعذر تحديث طلب التمويل' : 'Failed to update application'),
      };
    }

    await dispatchNotification({
      userId: app.applicant_id,
      type: 'trade_credit_updated',
      title: `Trade Finance Application Updated (${input.status})`,
      titleAr: `تحديث حالة طلب التمويل التجاري (${input.status})`,
      body: `Your request for ${app.currency} ${Number(app.requested_amount).toLocaleString()} is now ${input.status}${input.partnerName?.trim() ? ` via ${input.partnerName.trim()}` : ''}.`,
      bodyAr: `تم تحديث طلبك بقيمة ${Number(app.requested_amount).toLocaleString()} ${app.currency} إلى: ${input.status}${input.partnerName?.trim() ? ` عبر ${input.partnerName.trim()}` : ''}.`,
      link: `/${locale}/dashboard/finance`,
    });

    revalidatePath(`/${locale}/admin`);
    revalidatePath(`/${locale}/dashboard/finance`);
    return { success: true };
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Failed to review credit application',
    };
  }
}
