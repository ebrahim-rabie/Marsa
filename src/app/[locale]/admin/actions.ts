'use server';

import { revalidatePath } from 'next/cache';
import {
  createSupabaseAdminClient,
  getCurrentAuthContext,
  isValidUuid,
  type BuyRequestStatus,
  type InspectionResult,
  type VerificationMethod,
} from '@/lib/database';
import { dispatchNotification } from '@/lib/notifications';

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

  const decisionLabel: Record<typeof input.decision, string> = {
    refund_buyer: 'Full refund to buyer',
    mediated_settlement: 'Mediated settlement (15% buyer discount)',
    release_supplier: 'Dispute rejected — release balance to supplier',
  };

  const resolutionSummary = input.notes.trim()
    ? `${decisionLabel[input.decision]} — ${input.notes.trim()}`
    : decisionLabel[input.decision];

  try {
    const admin = createSupabaseAdminClient();
    const now = new Date().toISOString();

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
