import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { createSupabaseAdminClient } from '@/lib/database';
import { logError, logInfo, logWarn } from '@/lib/logger';

function isAuthorizedCron(request: Request): boolean {
  const expectedSecret = process.env.CRON_SECRET?.trim();
  if (!expectedSecret) {
    // Allow unauthenticated invocation only in non-production local development when secret is unset
    return process.env.NODE_ENV !== 'production';
  }

  const authHeader = request.headers.get('authorization') || '';
  const expectedHeader = `Bearer ${expectedSecret}`;

  const a = Buffer.from(authHeader);
  const b = Buffer.from(expectedHeader);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

async function runMaintenance(request: Request) {
  if (!isAuthorizedCron(request)) {
    logWarn('cron_expire_stale_unauthorized');
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json({
      status: 'skipped',
      message: 'Supabase service-role credentials not configured',
    });
  }

  try {
    const admin = createSupabaseAdminClient();
    const nowIso = new Date().toISOString();

    // 1. Expire open buy_requests past expires_at
    const { data: expiredRfqRows, error: rfqErr } = await admin
      .from('buy_requests')
      .update({ status: 'expired', updated_at: nowIso })
      .in('status', ['pending', 'sourcing', 'quotes_ready', 'buyer_reviewing'])
      .not('expires_at', 'is', null)
      .lt('expires_at', nowIso)
      .select('id');

    if (rfqErr) {
      logError('cron_expire_rfqs_failed', { error: rfqErr.message });
    }

    // 2. Expire pending quotes past valid_until
    const { data: expiredQuoteRows, error: quoteErr } = await admin
      .from('quotes')
      .update({ status: 'expired', updated_at: nowIso })
      .eq('status', 'pending')
      .not('valid_until', 'is', null)
      .lt('valid_until', nowIso)
      .select('id');

    if (quoteErr) {
      logError('cron_expire_quotes_failed', { error: quoteErr.message });
    }

    // 3. Downgrade suppliers whose active verification audits have all expired
    let downgradedSuppliers = 0;
    const { data: verifiedSuppliers, error: supFetchErr } = await admin
      .from('suppliers')
      .select('id')
      .gt('verification_level', 0);

    if (supFetchErr) {
      logError('cron_fetch_suppliers_failed', { error: supFetchErr.message });
    } else if (verifiedSuppliers && verifiedSuppliers.length > 0) {
      const supplierIds = verifiedSuppliers.map((s) => s.id);
      const { data: verifications } = await admin
        .from('supplier_verifications')
        .select('supplier_id, expires_at, created_at')
        .in('supplier_id', supplierIds)
        .order('created_at', { ascending: false });

      const hasValidVerification = new Set<string>();
      const hasAnyVerification = new Set<string>();

      for (const ver of verifications || []) {
        hasAnyVerification.add(ver.supplier_id);
        if (!ver.expires_at || ver.expires_at >= nowIso) {
          hasValidVerification.add(ver.supplier_id);
        }
      }

      const toDowngrade = supplierIds.filter(
        (id) => hasAnyVerification.has(id) && !hasValidVerification.has(id)
      );

      if (toDowngrade.length > 0) {
        const { data: downgradedRows, error: downgradeErr } = await admin
          .from('suppliers')
          .update({
            verification_level: 0,
            verified_at: null,
            updated_at: nowIso,
          })
          .in('id', toDowngrade)
          .select('id');

        if (downgradeErr) {
          logError('cron_downgrade_suppliers_failed', { error: downgradeErr.message });
        } else {
          downgradedSuppliers = downgradedRows?.length ?? 0;
        }
      }
    }

    const summary = {
      status: 'ok',
      timestamp: nowIso,
      expiredRfqs: expiredRfqRows?.length ?? 0,
      expiredQuotes: expiredQuoteRows?.length ?? 0,
      downgradedSuppliers,
    };

    logInfo('cron_expire_stale_completed', summary);
    return NextResponse.json(summary);
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : 'Maintenance job failed';
    logError('cron_expire_stale_exception', { error: errorMsg });
    return NextResponse.json({ status: 'error', error: errorMsg }, { status: 500 });
  }
}

export async function GET(request: Request) {
  return runMaintenance(request);
}

export async function POST(request: Request) {
  return runMaintenance(request);
}
