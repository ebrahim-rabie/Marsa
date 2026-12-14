'use server';

import { headers } from 'next/headers';
import {
  createBuyRequestRecord,
  createServerSupabaseClient,
  type SupplierPreference,
} from '@/lib/database';
import { dispatchNotification, notifyAdmins } from '@/lib/notifications';
import { checkRateLimit, getClientIpFromHeaders } from '@/lib/rate-limit';
import { logError, logWarn } from '@/lib/logger';

export type ImportCardStatus = 'has_card' | 'needs_ior' | 'unsure';

export interface BuyRequestFormData {
  productName: string;
  category: string;
  specifications: string;
  quantity: string;
  unit: string;
  budgetMin?: string;
  budgetMax?: string;
  currency?: string;
  supplierPreference?: SupplierPreference;
  importCardStatus?: ImportCardStatus;
  deliveryDate?: string;
  notes?: string;
  fullName: string;
  companyName: string;
  phone: string;
  email: string;
  source?: string;
  attachments?: string[];
  locale?: string;
}

const VALID_PREFERENCES = new Set<SupplierPreference>(['both', 'egyptian', 'chinese']);
const VALID_CURRENCIES = new Set(['USD', 'EGP', 'CNY']);
const VALID_IMPORT_CARD_STATUSES = new Set<ImportCardStatus>(['has_card', 'needs_ior', 'unsure']);

export async function insertBuyRequest(formData: BuyRequestFormData) {
  const isAr = (formData.locale || 'ar') === 'ar';

  try {
    let clientIp = 'unknown';
    try {
      const hdrs = await headers();
      clientIp = getClientIpFromHeaders(hdrs);
    } catch {
      clientIp = 'unknown';
    }

    const rl = await checkRateLimit({
      key: `rfq:${clientIp}`,
      limit: 5,
      windowMs: 15 * 60 * 1000,
    });
    if (!rl.allowed) {
      logWarn('rate_limit_exceeded', {
        endpoint: 'insertBuyRequest',
        clientIp,
        retryAfterSeconds: rl.retryAfterSeconds,
      });
      return {
        success: false,
        error: isAr
          ? 'لقد تجاوزت الحد المسموح لإرسال طلبات الشراء. يرجى المحاولة بعد عدة دقائق.'
          : 'Too many buy requests submitted recently. Please wait a few minutes before retrying.',
      };
    }

    const productName = formData.productName?.trim();
    const category = formData.category?.trim();
    const specifications = formData.specifications?.trim();
    const quantity = Number(formData.quantity);
    const fullName = formData.fullName?.trim();
    const companyName = formData.companyName?.trim();
    const phone = formData.phone?.trim();
    const email = formData.email?.trim() || null;

    if (!productName || !category || !specifications) {
      return {
        success: false,
        error: isAr
          ? 'يرجى إدخال اسم المنتج والفئة والمواصفات المطلوبة.'
          : 'Please provide product name, category, and specifications.',
      };
    }

    if (!Number.isFinite(quantity) || quantity <= 0) {
      return {
        success: false,
        error: isAr
          ? 'يرجى إدخال كمية صحيحة أكبر من صفر.'
          : 'Please enter a valid quantity greater than zero.',
      };
    }

    if (!fullName || !companyName || !phone) {
      return {
        success: false,
        error: isAr
          ? 'يرجى إدخال الاسم واسم الشركة ورقم الهاتف للتواصل.'
          : 'Please provide your name, company name, and WhatsApp phone number.',
      };
    }

    // Local sandbox fallback when Supabase credentials are not configured
    if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
      const simulatedRfq = `RFQ-${Math.floor(1000 + Math.random() * 9000)}`;
      return { success: true, requestNumber: simulatedRfq };
    }

    // Attach authenticated buyer_id if logged in; otherwise store as a Phase 0 guest lead (buyer_id = null)
    let buyerId: string | null = null;
    if (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
      try {
        const supabase = await createServerSupabaseClient();
        const {
          data: { user },
        } = await supabase.auth.getUser();
        buyerId = user?.id ?? null;
      } catch {
        buyerId = null;
      }
    }

    const supplierPref: SupplierPreference =
      formData.supplierPreference && VALID_PREFERENCES.has(formData.supplierPreference)
        ? formData.supplierPreference
        : 'both';

    const currency =
      formData.currency && VALID_CURRENCIES.has(formData.currency) ? formData.currency : 'USD';

    const importCardStatus: ImportCardStatus =
      formData.importCardStatus && VALID_IMPORT_CARD_STATUSES.has(formData.importCardStatus)
        ? formData.importCardStatus
        : 'unsure';

    const budgetMin = formData.budgetMin ? Number(formData.budgetMin) : null;
    const budgetMax = formData.budgetMax ? Number(formData.budgetMax) : null;

    const result = await createBuyRequestRecord({
      buyer_id: buyerId,
      contact_name: fullName,
      contact_company: companyName,
      contact_phone: phone,
      contact_email: email,
      product_name: productName,
      category,
      specifications: {
        description: specifications,
        notes: formData.notes?.trim() || null,
        importCardStatus,
        needsIorPartner: importCardStatus === 'needs_ior',
        contact: {
          fullName,
          companyName,
          phone,
          email,
        },
      },
      quantity: Math.round(quantity),
      unit: formData.unit?.trim() || 'units',
      budget_min: budgetMin !== null && Number.isFinite(budgetMin) ? budgetMin : null,
      budget_max: budgetMax !== null && Number.isFinite(budgetMax) ? budgetMax : null,
      budget_currency: currency,
      supplier_pref: supplierPref,
      delivery_date: formData.deliveryDate || null,
      notes: formData.notes?.trim() || null,
      attachments: formData.attachments?.length ? formData.attachments : [],
      source: formData.source?.trim() || null,
      status: 'pending',
    });

    if (!result.success) {
      return {
        success: false,
        error:
          result.error ||
          (isAr
            ? 'تعذر حفظ طلب الشراء. يرجى المحاولة مرة أخرى أو التواصل عبر واتساب.'
            : 'Failed to submit buy request. Please try again or contact us on WhatsApp.'),
      };
    }

    // Dispatch admin & buyer confirmation notifications (non-blocking)
    const rfqCode = result.requestNumber || 'RFQ';
    await Promise.allSettled([
      notifyAdmins({
        type: 'new_rfq',
        title: `New Buy Request ${rfqCode}: ${productName}`,
        titleAr: `طلب شراء جديد ${rfqCode}: ${productName}`,
        body: `${companyName} (${fullName}, ${phone}) requested ${Math.round(quantity)} ${formData.unit || 'units'} [${category}] · Import Card: ${importCardStatus}.`,
        bodyAr: `أرسلت ${companyName} (${fullName} - ${phone}) طلب شراء بكمية ${Math.round(quantity)} ${formData.unit || 'وحدة'} في قسم ${category} · البطاقة الاستيرادية: ${importCardStatus}.`,
        link: `/${isAr ? 'ar' : 'en'}/admin`,
      }),
      ...(email
        ? [
            dispatchNotification({
              userId: buyerId,
              type: 'rfq_received',
              title: `Buy Request ${rfqCode} Received`,
              titleAr: `تم استلام طلب الشراء ${rfqCode}`,
              body: `We received your request for ${productName}. Our sourcing team will follow up within 24 hours.`,
              bodyAr: `استلمنا طلبك لمنتج ${productName}. سيتواصل معك فريق مرسى خلال 24 ساعة بأفضل عروض المصانع الموثّقة.`,
              link: `/${isAr ? 'ar' : 'en'}/dashboard`,
              email,
            }),
          ]
        : []),
    ]);

    return { success: true, requestNumber: result.requestNumber };
  } catch (error) {
    const errorMsg = error instanceof Error ? error.message : 'An unexpected error occurred';
    logError('insert_buy_request_exception', { error: errorMsg });
    return {
      success: false,
      error: isAr
        ? 'حدث خطأ غير متوقع أثناء إرسال الطلب. يرجى المحاولة مجدداً.'
        : errorMsg,
    };
  }
}
