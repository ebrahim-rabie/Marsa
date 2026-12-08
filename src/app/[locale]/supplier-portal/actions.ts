'use server';

import { revalidatePath } from 'next/cache';
import {
  createServerSupabaseClient,
  createSupabaseAdminClient,
  getCurrentAuthContext,
  isValidUuid,
} from '@/lib/database';

export interface SupplierActionResponse {
  success: boolean;
  error?: string;
}

export async function submitQuoteAction(input: {
  buyRequestId: string;
  unitPrice: number;
  currency: string;
  moq: number;
  quantity: number;
  leadTimeDays: number;
  incoterm: string;
  sampleAvailable: boolean;
  notes?: string;
  locale?: string;
}): Promise<SupplierActionResponse> {
  const locale = input.locale === 'en' ? 'en' : 'ar';
  const isAr = locale === 'ar';

  const auth = await getCurrentAuthContext();
  if (!auth?.profile?.company_id) {
    return {
      success: false,
      error: isAr
        ? 'يرجى تسجيل الدخول بحساب مصنع معتمد لتقديم عروض الأسعار'
        : 'Please sign in with a registered supplier account',
    };
  }

  if (!isValidUuid(input.buyRequestId)) {
    return {
      success: false,
      error: isAr ? 'معرّف طلب الشراء غير صالح' : 'Invalid buy request ID',
    };
  }

  if (!Number.isFinite(input.unitPrice) || input.unitPrice <= 0) {
    return {
      success: false,
      error: isAr ? 'يرجى إدخال سعر وحدة صحيح' : 'Please enter a valid unit price',
    };
  }

  try {
    const supabase = await createServerSupabaseClient();
    const { data: supplier } = await supabase
      .from('suppliers')
      .select('id')
      .eq('company_id', auth.profile.company_id)
      .maybeSingle();

    if (!supplier) {
      return {
        success: false,
        error: isAr
          ? 'حسابك غير مرتبط بملف مصنع نشط'
          : 'No supplier profile found for your company',
      };
    }

    const effectiveQty = Math.max(1, input.quantity || input.moq || 1);
    const totalPrice = Number((input.unitPrice * effectiveQty).toFixed(2));
    const safeCurrency = ['USD', 'EGP', 'CNY'].includes(input.currency)
      ? input.currency
      : 'USD';

    const { error } = await supabase.from('quotes').insert({
      buy_request_id: input.buyRequestId,
      supplier_id: supplier.id,
      unit_price: input.unitPrice,
      currency: safeCurrency,
      moq: Math.max(1, Math.round(input.moq || 1)),
      total_price: totalPrice,
      estimated_total: totalPrice,
      lead_time_days: Math.max(1, Math.round(input.leadTimeDays || 15)),
      incoterm: ['EXW', 'FOB', 'CIF', 'DDP'].includes(input.incoterm)
        ? input.incoterm
        : 'FOB',
      sample_available: Boolean(input.sampleAvailable),
      notes: input.notes?.trim() || null,
      submitted_by: auth.userId,
      status: 'pending',
    });

    if (error) {
      return { success: false, error: error.message };
    }

    revalidatePath(`/${locale}/supplier-portal`);
    revalidatePath(`/${locale}/dashboard`);
    return { success: true };
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Failed to submit quote',
    };
  }
}

export async function scheduleVideoTourAction(input: {
  date: string;
  slot: string;
  line: string;
  contact: string;
  locale?: string;
}): Promise<SupplierActionResponse> {
  const locale = input.locale === 'en' ? 'en' : 'ar';
  const isAr = locale === 'ar';

  const auth = await getCurrentAuthContext();
  if (!auth?.profile?.company_id) {
    return {
      success: false,
      error: isAr ? 'يرجى تسجيل الدخول أولاً' : 'Please sign in first',
    };
  }

  if (!input.date || !input.slot || !input.line.trim() || !input.contact.trim()) {
    return {
      success: false,
      error: isAr ? 'يرجى ملء جميع بيانات الموعد' : 'Please fill in all booking fields',
    };
  }

  try {
    const supabase = await createServerSupabaseClient();
    const { data: supplier } = await supabase
      .from('suppliers')
      .select('id')
      .eq('company_id', auth.profile.company_id)
      .maybeSingle();

    if (!supplier) {
      return {
        success: false,
        error: isAr ? 'ملف المصنع غير موجود' : 'Supplier profile not found',
      };
    }

    const admin = createSupabaseAdminClient();
    const { error } = await admin.from('supplier_verifications').insert({
      supplier_id: supplier.id,
      level: 2,
      method: 'video_call',
      notes: `Requested video tour on ${input.date} at ${input.slot} | Line: ${input.line.trim()} | Contact: ${input.contact.trim()}`,
    });

    if (error) {
      return { success: false, error: error.message };
    }

    revalidatePath(`/${locale}/supplier-portal/verification`);
    return { success: true };
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Failed to book video tour',
    };
  }
}
