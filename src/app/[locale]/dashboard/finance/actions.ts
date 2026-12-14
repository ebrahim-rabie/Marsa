'use server';

import { revalidatePath } from 'next/cache';
import { headers } from 'next/headers';
import {
  createServerSupabaseClient,
  getCurrentAuthContext,
  isValidUuid,
  type TradeCreditFacilityType,
} from '@/lib/database';
import { notifyAdmins } from '@/lib/notifications';
import { checkRateLimit, getClientIpFromHeaders } from '@/lib/rate-limit';
import { logWarn } from '@/lib/logger';
import { tradeCreditSchema } from '@/lib/validators';

export interface CreditActionResult {
  success: boolean;
  error?: string;
  applicationId?: string;
}

export async function submitTradeCreditAction(input: {
  facilityType: TradeCreditFacilityType;
  requestedAmount: number;
  currency?: string;
  tenorDays: number;
  annualRevenueBand?: string;
  commercialRegRef?: string;
  orderId?: string;
  supportingDocRefs?: string[];
  locale?: string;
}): Promise<CreditActionResult> {
  const locale = input.locale === 'en' ? 'en' : 'ar';
  const isAr = locale === 'ar';

  const auth = await getCurrentAuthContext();
  if (!auth) {
    return {
      success: false,
      error: isAr ? 'يرجى تسجيل الدخول لتقديم طلب التمويل التجاري' : 'Authentication required',
    };
  }

  let clientIp = 'unknown';
  try {
    const hdrs = await headers();
    clientIp = getClientIpFromHeaders(hdrs);
  } catch {
    clientIp = 'unknown';
  }

  const rl = await checkRateLimit({
    key: `trade_credit:${clientIp}`,
    limit: 5,
    windowMs: 15 * 60 * 1000,
  });
  if (!rl.allowed) {
    logWarn('rate_limit_exceeded', { endpoint: 'submitTradeCreditAction', clientIp });
    return {
      success: false,
      error: isAr
        ? 'تم تجاوز الحد المسموح للطلبات. يرجى المحاولة بعد عدة دقائق.'
        : 'Too many submissions. Please retry in a few minutes.',
    };
  }

  const parsed = tradeCreditSchema.safeParse({
    facilityType: input.facilityType,
    requestedAmount: input.requestedAmount,
    currency: input.currency || 'EGP',
    tenorDays: Math.round(Number(input.tenorDays)),
    annualRevenueBand: input.annualRevenueBand,
    commercialRegRef: input.commercialRegRef,
    orderId: input.orderId || '',
    supportingDocRefs: input.supportingDocRefs,
  });

  if (!parsed.success) {
    return {
      success: false,
      error: isAr
        ? 'يرجى التحقق من نوع التسهيل ومبلغ التمويل ومدة السداد (30 أو 60 أو 90 يوماً)'
        : 'Please verify facility type, financing amount, and tenor (30, 60, or 90 days)',
    };
  }

  const { requestedAmount: amount, tenorDays, currency } = parsed.data;

  try {
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase
      .from('trade_credit_applications')
      .insert({
        applicant_id: auth.userId,
        company_id: auth.profile?.company_id || null,
        order_id: input.orderId && isValidUuid(input.orderId) ? input.orderId : null,
        facility_type: input.facilityType,
        requested_amount: amount,
        currency,
        tenor_days: tenorDays,
        annual_revenue_band: input.annualRevenueBand?.trim() || null,
        commercial_reg_ref: input.commercialRegRef?.trim() || null,
        supporting_doc_refs: input.supportingDocRefs?.length ? input.supportingDocRefs : [],
        status: 'submitted',
      })
      .select('id')
      .single();

    if (error || !data) {
      return {
        success: false,
        error:
          error?.message ||
          (isAr ? 'تعذر تسجيل طلب التأهيل التمويلي' : 'Failed to submit application'),
      };
    }

    await notifyAdmins({
      type: 'trade_credit_submitted',
      title: `Trade Finance Pre-Qualification (${currency} ${amount.toLocaleString()})`,
      titleAr: `طلب تأهيل تمويل تجاري جديد (${amount.toLocaleString()} ${currency})`,
      body: `${auth.profile?.full_name || auth.email || 'Buyer'} requested ${tenorDays}-day ${input.facilityType} facility.`,
      bodyAr: `تقدّم ${auth.profile?.full_name || 'مشتري'} بطلب تمويل ${input.facilityType} لمدة ${tenorDays} يوماً.`,
      link: `/${locale}/admin`,
    });

    revalidatePath(`/${locale}/dashboard/finance`);
    revalidatePath(`/${locale}/admin`);
    return { success: true, applicationId: data.id };
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Unexpected error submitting application',
    };
  }
}
