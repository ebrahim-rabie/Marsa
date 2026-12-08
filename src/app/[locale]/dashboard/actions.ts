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
import { translateTradeMessage } from '@/lib/translation';
import { notifyAdmins } from '@/lib/notifications';
import type { LanguageCode } from '@/types/chat';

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
    const { data, error } = await supabase.rpc('accept_quote', { p_quote_id: quoteId });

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

  try {
    const admin = createSupabaseAdminClient();
    const nextStage = Math.max(order.current_stage, 6);

    const { error: orderErr } = await admin
      .from('orders')
      .update({
        balance_released: true,
        current_stage: nextStage,
        updated_at: new Date().toISOString(),
      })
      .eq('id', order.id);

    if (orderErr) {
      return { success: false, error: orderErr.message };
    }

    const now = new Date().toISOString();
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

  if (!VALID_CUSTOMS_STATUSES.has(input.customsStatus)) {
    return {
      success: false,
      error: isAr ? 'حالة الجمارك غير صالحة' : 'Invalid customs status',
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
    acidNumber: input.acidNumber.trim(),
    portOfEntry: input.portOfEntry.trim(),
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

  const auth = await getCurrentAuthContext();
  if (!auth) {
    return {
      success: false,
      error: isAr ? 'يرجى تسجيل الدخول لإرسال الرسائل' : 'Please sign in to send messages',
    };
  }

  const order = await getOrderByNumber(input.orderNumber);
  if (!order) {
    return {
      success: false,
      error: isAr ? 'الطلب غير موجود' : 'Order not found',
    };
  }

  const sourceLang: LanguageCode = input.currentRole === 'supplier' ? 'zh' : 'ar';
  const targetLang: LanguageCode = input.currentRole === 'supplier' ? 'ar' : 'zh';

  const { translatedText } = await translateTradeMessage({
    text,
    sourceLang,
    targetLang,
  });

  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from('order_messages')
    .insert({
      order_id: order.id,
      sender_id: auth.userId,
      sender_role: auth.profile?.role || input.currentRole,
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
