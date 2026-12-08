'use server';

import { revalidatePath } from 'next/cache';
import {
  createSupabaseAdminClient,
  getCurrentAuthContext,
  isValidUuid,
} from '@/lib/database';

export interface AdminActionResponse {
  success: boolean;
  error?: string;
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

  const auth = await getCurrentAuthContext();
  if (!auth || auth.profile?.role !== 'admin') {
    return {
      success: false,
      error: isAr
        ? 'هذا الإجراء مقتصر على مسؤولي الإدارة فقط'
        : 'Admin privileges required',
    };
  }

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

    const { error: orderErr } = await admin
      .from('orders')
      .update({
        status: input.decision === 'refund_buyer' ? 'cancelled' : 'active',
        balance_released: input.decision !== 'refund_buyer',
        updated_at: now,
      })
      .eq('id', input.orderId);

    if (orderErr) {
      return { success: false, error: orderErr.message };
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
