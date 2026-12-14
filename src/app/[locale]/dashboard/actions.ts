'use server';

import { revalidatePath } from 'next/cache';
import {
  createServerSupabaseClient,
  createSupabaseAdminClient,
  getCurrentAuthContext,
  getOrderByNumber,
  isValidUuid,
  updateOrderCustomsInfo,
  type CustomsStatus,
  type DisputeType,
  type OrderMessage,
} from '@/lib/database';
import { isValidAcidNumber, isValidEgyptianPort } from '@/lib/constants';
import { buildOrderFxSnapshotPayload } from '@/lib/currency';
import { getLiveFxRates } from '@/lib/fx';
import { resolveChatLanguages, translateTradeMessage } from '@/lib/translation';
import { notifyAdmins } from '@/lib/notifications';
import { checkRateLimit } from '@/lib/rate-limit';
import { logWarn } from '@/lib/logger';

export interface ActionResponse<T = undefined> {
  success: boolean;
  error?: string;
  data?: T;
}

const VALID_DISPUTE_TYPES = new Set<DisputeType>([
  'quality',
  'quantity',
  'delay',
  'wrong_item',
  'other',
]);

const VALID_CUSTOMS_STATUSES = new Set<CustomsStatus>([
  'acid_issued',
  'in_transit',
  'arrived_port',
  'under_inspection',
  'cleared',
]);

export async function acceptQuoteAction(
  quoteId: string,
  locale: string = 'ar'
): Promise<ActionResponse<{ orderNumber: string }>> {
  const isAr = locale === 'ar';
  const auth = await getCurrentAuthContext();
  if (!auth) {
    return {
      success: false,
      error: isAr ? 'يرجى تسجيل الدخول أولاً' : 'Authentication required',
    };
  }

  if (!isValidUuid(quoteId)) {
    return {
      success: false,
      error: isAr ? 'معرّف العرض غير صالح' : 'Invalid quote ID',
    };
  }

  try {
    const supabase = await createServerSupabaseClient();
    const liveFx = await getLiveFxRates();
    const fxSnapshot = buildOrderFxSnapshotPayload(liveFx);

    let { data, error } = await supabase.rpc('accept_quote', {
      p_quote_id: quoteId,
      p_fx_snapshot: fxSnapshot,
    });

    // Backward-compatible fallback if migration 006 (2-arg RPC) has not been applied yet
    if (error && /accept_quote/i.test(error.message)) {
      const legacy = await supabase.rpc('accept_quote', { p_quote_id: quoteId });
      data = legacy.data;
      error = legacy.error;
      if (!error && data && data.length > 0 && process.env.SUPABASE_SERVICE_ROLE_KEY) {
        const admin = createSupabaseAdminClient();
        await admin
          .from('orders')
          .update({ fx_rates_snapshot: fxSnapshot, updated_at: new Date().toISOString() })
          .eq('id', data[0].order_id);
      }
    }

    if (error || !data || data.length === 0) {
      return {
        success: false,
        error:
          error?.message ||
          (isAr ? 'تعذر اعتماد عرض السعر' : 'Failed to accept quote'),
      };
    }

    const orderNumber = data[0].order_number;
    revalidatePath(`/${locale}/dashboard`);
    revalidatePath(`/${locale}/dashboard/orders/${orderNumber}`);
    return { success: true, data: { orderNumber } };
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Unexpected error',
    };
  }
}

export async function approveInspectionAction(
  orderNumber: string,
  locale: string = 'ar'
): Promise<ActionResponse> {
  const isAr = locale === 'ar';
  const auth = await getCurrentAuthContext();
  if (!auth) {
    return {
      success: false,
      error: isAr ? 'يرجى تسجيل الدخول أولاً' : 'Authentication required',
    };
  }

  const order = await getOrderByNumber(orderNumber);
  if (!order) {
    return {
      success: false,
      error: isAr ? 'الطلب غير موجود' : 'Order not found',
    };
  }

  const isAdmin = auth.profile?.role === 'admin';
  if (order.buyer_id !== auth.userId && !isAdmin) {
    return {
      success: false,
      error: isAr ? 'غير مصرح لك باعتماد هذا الطلب' : 'Not authorized for this order',
    };
  }

  if (order.status === 'disputed') {
    return {
      success: false,
      error: isAr
        ? 'الطلب مجمّد بسبب نزاع مفتوح ولا يمكن الإفراج عن الرصيد حالياً'
        : 'Order is frozen under an active dispute',
    };
  }

  if (order.status !== 'active') {
    return {
      success: false,
      error: isAr ? 'الطلب غير نشط ولا يمكن الإفراج عن الرصيد' : 'Order is not active',
    };
  }

  if (!order.deposit_paid) {
    return {
      success: false,
      error: isAr
        ? 'يجب تأكيد سداد المقدم (30%) قبل اعتماد الفحص والإفراج عن الرصيد'
        : 'The 30% deposit must be confirmed before approving inspection',
    };
  }

  if (order.balance_released) {
    return {
      success: false,
      error: isAr ? 'تم الإفراج عن الرصيد لهذا الطلب مسبقاً' : 'Balance has already been released',
    };
  }

  if (order.current_stage !== 5) {
    return {
      success: false,
      error: isAr
        ? 'لا يمكن الإفراج عن الرصيد إلا في المرحلة الخامسة (الفحص قبل الشحن)'
        : 'Balance release is only allowed at Stage 5 (Pre-Shipment Inspection)',
    };
  }

  try {
    const admin = createSupabaseAdminClient();

    // Enforce mandatory passed/conditional pre-shipment inspection report before balance release
    const { data: validInspection } = await admin
      .from('inspection_reports')
      .select('id, result')
      .eq('order_id', order.id)
      .in('result', ['passed', 'conditional'])
      .limit(1)
      .maybeSingle();

    if (!validInspection) {
      return {
        success: false,
        error: isAr
          ? 'يلزم وجود تقرير فحص ميداني ناجح أو مشروط قبل الإفراج عن الـ 70% المتبقية'
          : 'A passed or conditional pre-shipment inspection report is required before releasing the 70% balance',
      };
    }

    // Prefer atomic DB RPC when migration 006 is installed
    const supabase = await createServerSupabaseClient();
    const rpcRes = await supabase.rpc('approve_order_inspection', { p_order_id: order.id });

    if (rpcRes.error) {
      if (!/approve_order_inspection/i.test(rpcRes.error.message)) {
        return { success: false, error: rpcRes.error.message };
      }

      const now = new Date().toISOString();
      const { error: orderErr } = await admin
        .from('orders')
        .update({
          balance_released: true,
          current_stage: 6,
          updated_at: now,
        })
        .eq('id', order.id)
        .eq('status', 'active')
        .eq('deposit_paid', true)
        .eq('balance_released', false)
        .eq('current_stage', 5);

      if (orderErr) {
        return { success: false, error: orderErr.message };
      }

      await Promise.all([
        admin
          .from('order_stages')
          .upsert(
            {
              order_id: order.id,
              stage: 5,
              status: 'completed',
              completed_at: now,
              updated_by: auth.userId,
            },
            { onConflict: 'order_id,stage' }
          ),
        admin
          .from('order_stages')
          .upsert(
            {
              order_id: order.id,
              stage: 6,
              status: 'active',
              started_at: now,
              updated_by: auth.userId,
            },
            { onConflict: 'order_id,stage' }
          ),
      ]);
    }

    revalidatePath(`/${locale}/dashboard`);
    revalidatePath(`/${locale}/dashboard/orders/${orderNumber}`);
    return { success: true };
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Failed to approve inspection',
    };
  }
}

export async function createDisputeAction(input: {
  orderNumber: string;
  type: DisputeType;
  description: string;
  evidenceUrls?: string[];
  locale?: string;
}): Promise<ActionResponse<{ disputeId: string }>> {
  const locale = input.locale === 'en' ? 'en' : 'ar';
  const isAr = locale === 'ar';

  const auth = await getCurrentAuthContext();
  if (!auth) {
    return {
      success: false,
      error: isAr ? 'يرجى تسجيل الدخول لفتح نزاع' : 'Please sign in to file a dispute',
    };
  }

  const orderNumber = input.orderNumber?.trim();
  const description = input.description?.trim();
  if (!orderNumber || !description || !VALID_DISPUTE_TYPES.has(input.type)) {
    return {
      success: false,
      error: isAr
        ? 'يرجى استكمال رقم الطلب ونوع النزاع والشرح التفصيلي'
        : 'Please provide order number, dispute reason, and detailed explanation',
    };
  }

  const order = await getOrderByNumber(orderNumber);
  if (!order) {
    return {
      success: false,
      error: isAr
        ? `لم يتم العثور على طلب برقم ${orderNumber}`
        : `Order ${orderNumber} was not found`,
    };
  }

  try {
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase
      .from('disputes')
      .insert({
        order_id: order.id,
        raised_by: auth.userId,
        type: input.type,
        description,
        evidence_urls: input.evidenceUrls?.length ? input.evidenceUrls : [],
        status: 'open',
      })
      .select('id')
      .single();

    if (error || !data) {
      return {
        success: false,
        error:
          error?.message ||
          (isAr ? 'تعذر تسجيل النزاع' : 'Failed to submit dispute'),
      };
    }

    // Freeze escrow order status via privileged admin client after RLS-validated dispute creation
    const admin = createSupabaseAdminClient();
    await admin
      .from('orders')
      .update({ status: 'disputed', updated_at: new Date().toISOString() })
      .eq('id', order.id);

    await notifyAdmins({
      type: 'dispute_opened',
      title: `Dispute Opened on ${orderNumber} (${input.type})`,
      titleAr: `فتح نزاع جديد على الأوردر ${orderNumber}`,
      body: description.slice(0, 240),
      bodyAr: description.slice(0, 240),
      link: `/${locale}/admin`,
    });

    revalidatePath(`/${locale}/dashboard`);
    revalidatePath(`/${locale}/dashboard/orders/${orderNumber}`);
    revalidatePath(`/${locale}/admin`);
    return { success: true, data: { disputeId: data.id } };
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Unexpected error',
    };
  }
}

export async function submitReviewAction(input: {
  orderNumber: string;
  supplierId: string;
  rating: number;
  qualityRating: number;
  communicationRating: number;
  deliveryRating: number;
  comment: string;
  locale?: string;
}): Promise<ActionResponse> {
  const locale = input.locale === 'en' ? 'en' : 'ar';
  const isAr = locale === 'ar';

  const auth = await getCurrentAuthContext();
  if (!auth) {
    return {
      success: false,
      error: isAr ? 'يرجى تسجيل الدخول لإضافة تقييم' : 'Please sign in to submit a review',
    };
  }

  if (input.rating < 1 || input.rating > 5) {
    return {
      success: false,
      error: isAr ? 'يرجى اختيار تقييم عام من 1 إلى 5 نجوم' : 'Please choose an overall rating (1-5)',
    };
  }

  const order = await getOrderByNumber(input.orderNumber);
  if (!order || order.status !== 'completed') {
    return {
      success: false,
      error: isAr
        ? 'يمكن التقييم فقط للصفقات المكتملة والمستلمة عبر مرسى'
        : 'Reviews are strictly restricted to completed Marsa orders',
    };
  }

  try {
    const supabase = await createServerSupabaseClient();
    const { error } = await supabase.from('reviews').insert({
      order_id: order.id,
      reviewer_id: auth.userId,
      supplier_id: isValidUuid(input.supplierId) ? input.supplierId : order.supplier_id,
      rating: input.rating,
      quality_rating: input.qualityRating || null,
      communication_rating: input.communicationRating || null,
      delivery_rating: input.deliveryRating || null,
      comment: isAr ? null : input.comment.trim() || null,
      comment_ar: isAr ? input.comment.trim() || null : null,
    });

    if (error) {
      return { success: false, error: error.message };
    }

    revalidatePath(`/${locale}/suppliers/${order.supplier_id}`);
    revalidatePath(`/${locale}/suppliers`);
    return { success: true };
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Failed to submit review',
    };
  }
}

export async function updateCustomsAction(input: {
  orderNumber: string;
  acidNumber: string;
  portOfEntry: string;
  blNumber: string;
  shippingCarrier: string;
  customsStatus: CustomsStatus;
  locale?: string;
}): Promise<ActionResponse> {
  const locale = input.locale === 'en' ? 'en' : 'ar';
  const isAr = locale === 'ar';

  const auth = await getCurrentAuthContext();
  if (!auth) {
    return {
      success: false,
      error: isAr ? 'يرجى تسجيل الدخول لتحديث بيانات الجمارك' : 'Authentication required',
    };
  }

  const role = auth.profile?.role;
  if (role !== 'admin' && role !== 'agent') {
    return {
      success: false,
      error: isAr
        ? 'تحديث بيانات الجمارك ونافذة ACID مقتصر على فريق عمليات مرسى والمخلص المعتمد'
        : 'Only Marsa operations staff or authorized agents can update customs records',
    };
  }

  if (!VALID_CUSTOMS_STATUSES.has(input.customsStatus)) {
    return {
      success: false,
      error: isAr ? 'حالة الجمارك غير صالحة' : 'Invalid customs status',
    };
  }

  const cleanAcid = input.acidNumber.trim();
  if (!isValidAcidNumber(cleanAcid)) {
    return {
      success: false,
      error: isAr
        ? 'رقم ACID يجب أن يتكون من 19 رقماً بالضبط وفقاً لمنظومة نافذة'
        : 'Nafeza ACID number must be exactly 19 digits',
    };
  }

  const cleanPort = input.portOfEntry.trim();
  if (cleanPort && !isValidEgyptianPort(cleanPort)) {
    return {
      success: false,
      error: isAr ? 'ميناء الوصول المحدد غير صالح' : 'Invalid Egyptian port of entry',
    };
  }

  const order = await getOrderByNumber(input.orderNumber);
  if (!order) {
    return {
      success: false,
      error: isAr ? 'الطلب غير موجود' : 'Order not found',
    };
  }

  const ok = await updateOrderCustomsInfo(input.orderNumber, {
    acidNumber: cleanAcid,
    portOfEntry: cleanPort,
    blNumber: input.blNumber.trim(),
    shippingCarrier: input.shippingCarrier.trim(),
    customsStatus: input.customsStatus,
  });

  if (!ok) {
    return {
      success: false,
      error: isAr ? 'تعذر حفظ بيانات الجمارك' : 'Failed to save customs info',
    };
  }

  revalidatePath(`/${locale}/dashboard/orders/${input.orderNumber}`);
  return { success: true };
}

export async function sendOrderMessageAction(input: {
  orderNumber: string;
  text: string;
  currentRole: 'buyer' | 'supplier' | 'admin';
  locale?: string;
}): Promise<ActionResponse<OrderMessage>> {
  const locale = input.locale === 'en' ? 'en' : 'ar';
  const isAr = locale === 'ar';

  const text = input.text?.trim();
  if (!text) {
    return {
      success: false,
      error: isAr ? 'الرسالة فارغة' : 'Message cannot be empty',
    };
  }

  if (text.length > 2000) {
    return {
      success: false,
      error: isAr
        ? 'الرسالة طويلة جداً (الحد الأقصى 2000 حرف)'
        : 'Message is too long (maximum 2,000 characters)',
    };
  }

  const auth = await getCurrentAuthContext();
  if (!auth) {
    return {
      success: false,
      error: isAr ? 'يرجى تسجيل الدخول لإرسال الرسائل' : 'Please sign in to send messages',
    };
  }

  const rl = await checkRateLimit({
    key: `order_chat:${auth.userId}`,
    limit: 30,
    windowMs: 5 * 60 * 1000,
  });
  if (!rl.allowed) {
    logWarn('rate_limit_exceeded', {
      endpoint: 'sendOrderMessageAction',
      userId: auth.userId,
      retryAfterSeconds: rl.retryAfterSeconds,
    });
    return {
      success: false,
      error: isAr
        ? 'تم إرسال رسائل كثيرة بسرعة. يرجى الانتظار قليلاً ثم المحاولة مجدداً.'
        : 'Too many messages sent. Please wait a moment and try again.',
    };
  }

  const order = await getOrderByNumber(input.orderNumber);
  if (!order) {
    return {
      success: false,
      error: isAr ? 'الطلب غير موجود' : 'Order not found',
    };
  }

  const supabase = await createServerSupabaseClient();
  const actualRole = auth.profile?.role || input.currentRole;

  let senderCountry: string | null = null;
  let supplierCountry: string | null = null;

  const [senderCompanyRes, supplierRes] = await Promise.all([
    auth.profile?.company_id
      ? supabase.from('companies').select('country').eq('id', auth.profile.company_id).maybeSingle()
      : Promise.resolve({ data: null }),
    supabase.from('suppliers').select('company_id').eq('id', order.supplier_id).maybeSingle(),
  ]);

  senderCountry = senderCompanyRes.data?.country ?? null;
  if (supplierRes.data?.company_id) {
    const { data: supComp } = await supabase
      .from('companies')
      .select('country')
      .eq('id', supplierRes.data.company_id)
      .maybeSingle();
    supplierCountry = supComp?.country ?? null;
  }

  const { sourceLang, targetLang } = resolveChatLanguages({
    senderRole: actualRole,
    senderLocale: auth.profile?.locale || locale,
    senderCountry,
    supplierCountry,
  });

  const { translatedText } = await translateTradeMessage({
    text,
    sourceLang,
    targetLang,
  });

  const { data, error } = await supabase
    .from('order_messages')
    .insert({
      order_id: order.id,
      sender_id: auth.userId,
      sender_role: actualRole,
      original_text: text,
      translated_text: translatedText,
      source_language: sourceLang,
      target_language: targetLang,
    })
    .select('*')
    .single();

  if (error || !data) {
    return {
      success: false,
      error: error?.message || (isAr ? 'تعذر إرسال الرسالة' : 'Failed to send message'),
    };
  }

  revalidatePath(`/${locale}/dashboard/orders/${input.orderNumber}`);
  return { success: true, data };
}

export async function submitBankTransferProofAction(input: {
  orderNumber: string;
  reference: string;
  amount: number;
  currency?: string;
  proofStorageRef?: string;
  notes?: string;
  locale?: string;
}): Promise<ActionResponse<{ paymentId: string }>> {
  const locale = input.locale === 'en' ? 'en' : 'ar';
  const isAr = locale === 'ar';

  const auth = await getCurrentAuthContext();
  if (!auth) {
    return {
      success: false,
      error: isAr ? 'يرجى تسجيل الدخول لإرسال إيصال التحويل' : 'Authentication required',
    };
  }

  const orderNumber = input.orderNumber?.trim();
  const reference = input.reference?.trim();
  const amount = Number(input.amount);
  const currency =
    input.currency === 'EGP' || input.currency === 'CNY' ? input.currency : 'USD';

  if (!orderNumber || !reference || !Number.isFinite(amount) || amount <= 0) {
    return {
      success: false,
      error: isAr
        ? 'يرجى إدخال رقم التحويل البنكي والمبلغ بشكل صحيح'
        : 'Please enter a valid bank transfer reference and positive amount',
    };
  }

  const order = await getOrderByNumber(orderNumber);
  if (!order) {
    return {
      success: false,
      error: isAr ? 'الطلب غير موجود' : 'Order not found',
    };
  }

  const isAdmin = auth.profile?.role === 'admin';
  if (order.buyer_id !== auth.userId && !isAdmin) {
    return {
      success: false,
      error: isAr ? 'غير مصرح لك بتسجيل دفعة لهذا الطلب' : 'Not authorized for this order',
    };
  }

  if (order.deposit_paid) {
    return {
      success: false,
      error: isAr ? 'تم تأكيد سداد مقدم هذا الطلب بالفعل' : 'Deposit is already marked as paid',
    };
  }

  if (order.status === 'cancelled') {
    return {
      success: false,
      error: isAr ? 'لا يمكن السداد لطلب ملغى' : 'Cannot submit payment for a cancelled order',
    };
  }

  try {
    const admin = createSupabaseAdminClient();
    const { data: payment, error: payErr } = await admin
      .from('payments')
      .insert({
        order_id: order.id,
        type: 'deposit',
        amount,
        currency,
        status: 'pending',
        method: 'bank_transfer',
        reference,
      })
      .select('id')
      .single();

    if (payErr || !payment) {
      const isDuplicate = payErr?.code === '23505';
      return {
        success: false,
        error: isDuplicate
          ? isAr
            ? 'رقم مرجع التحويل البنكي مسجّل مسبقاً'
            : 'This bank transfer reference has already been submitted'
          : payErr?.message ||
            (isAr ? 'تعذر تسجيل إيصال التحويل البنكي' : 'Failed to submit bank transfer proof'),
      };
    }

    const proofRef = input.proofStorageRef?.trim();
    if (proofRef) {
      const { data: existingDoc } = await admin
        .from('documents')
        .select('id')
        .eq('order_id', order.id)
        .eq('file_url', proofRef)
        .maybeSingle();

      if (!existingDoc) {
        await admin.from('documents').insert({
          order_id: order.id,
          company_id: auth.profile?.company_id || null,
          type: 'invoice',
          name: `Bank Proof - ${reference}`,
          file_url: proofRef,
          uploaded_by: auth.userId,
        });
      }
    }

    const notesSnippet = input.notes?.trim() ? ` — ${input.notes.trim().slice(0, 140)}` : '';
    await notifyAdmins({
      type: 'bank_proof_submitted',
      title: `Bank Deposit Proof Submitted (${orderNumber})`,
      titleAr: `تم رفع إيصال تحويل بنكي للأوردر ${orderNumber}`,
      body: `Ref: ${reference} | Amount: ${currency} ${amount.toLocaleString()}${notesSnippet}`,
      bodyAr: `مرجع: ${reference} | المبلغ: ${currency} ${amount.toLocaleString()}${notesSnippet}`,
      link: `/${locale}/admin`,
    });

    revalidatePath(`/${locale}/dashboard/orders/${orderNumber}`);
    revalidatePath(`/${locale}/admin`);
    return { success: true, data: { paymentId: payment.id } };
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Unexpected error submitting proof',
    };
  }
}
