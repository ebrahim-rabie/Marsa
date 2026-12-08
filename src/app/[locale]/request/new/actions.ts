'use server';

import {
  createBuyRequestRecord,
  createServerSupabaseClient,
  type SupplierPreference,
} from '@/lib/database';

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
  deliveryDate?: string;
  notes?: string;
  fullName: string;
  companyName: string;
  phone: string;
  email: string;
  source?: string;
  locale?: string;
}

const VALID_PREFERENCES = new Set<SupplierPreference>(['both', 'egyptian', 'chinese']);
const VALID_CURRENCIES = new Set(['USD', 'EGP', 'CNY']);

export async function insertBuyRequest(formData: BuyRequestFormData) {
  const isAr = (formData.locale || 'ar') === 'ar';

  try {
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

    return { success: true, requestNumber: result.requestNumber };
  } catch (error) {
    const errorMsg = error instanceof Error ? error.message : 'An unexpected error occurred';
    console.error('Error in insertBuyRequest:', errorMsg);
    return {
      success: false,
      error: isAr
        ? 'حدث خطأ غير متوقع أثناء إرسال الطلب. يرجى المحاولة مجدداً.'
        : errorMsg,
    };
  }
}
