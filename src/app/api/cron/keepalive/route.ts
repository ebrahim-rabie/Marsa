import { NextResponse } from 'next/server';
import { pingSupabaseKeepalive } from '@/lib/database';
import { isAuthorizedCronRequest } from '@/lib/cron-auth';
import { logError, logInfo, logWarn } from '@/lib/logger';

export async function GET(request: Request) {
  try {
    if (!isAuthorizedCronRequest(request)) {
      logWarn('cron_keepalive_unauthorized');
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
      return NextResponse.json({
        status: 'skipped',
        message: 'Supabase credentials not configured yet',
      });
    }

    const result = await pingSupabaseKeepalive();

    if (!result.success) {
      logError('cron_keepalive_failed', { error: result.error });
      return NextResponse.json({ status: 'error', error: result.error }, { status: 500 });
    }

    logInfo('cron_keepalive_ok', { rowsChecked: result.rowsChecked });
    return NextResponse.json({
      status: 'ok',
      message: 'Supabase keepalive ping successful',
      timestamp: new Date().toISOString(),
      rowsChecked: result.rowsChecked,
    });
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : 'Unknown error';
    logError('cron_keepalive_exception', { error: errorMsg });
    return NextResponse.json({ status: 'error', message: errorMsg }, { status: 500 });
  }
}
