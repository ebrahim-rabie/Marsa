import { NextResponse } from 'next/server';
import { createSupabaseAdminClient, getCurrentAuthContext } from '@/lib/database';
import { buildCsvString } from '@/lib/csv';
import { logError, logInfo } from '@/lib/logger';

type ExportEntity = 'orders' | 'rfqs' | 'payments';

const ALLOWED_ENTITIES = new Set<ExportEntity>(['orders', 'rfqs', 'payments']);

export async function GET(request: Request) {
  try {
    const auth = await getCurrentAuthContext();
    if (!auth) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }
    if (auth.profile?.role !== 'admin') {
      return NextResponse.json({ error: 'Admin privileges required' }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const entity = (searchParams.get('entity') || 'orders').trim() as ExportEntity;
    if (!ALLOWED_ENTITIES.has(entity)) {
      return NextResponse.json(
        { error: 'Invalid entity. Allowed values: orders, rfqs, payments' },
        { status: 400 }
      );
    }

    if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
      return NextResponse.json({ error: 'Database service not configured' }, { status: 503 });
    }

    const admin = createSupabaseAdminClient();
    let csvContent = '';
    let rowCount = 0;

    if (entity === 'orders') {
      const { data, error } = await admin
        .from('orders')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(500);
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      const rows = data || [];
      rowCount = rows.length;
      csvContent = buildCsvString(
        [
          'Order Number',
          'Status',
          'Stage',
          'Total Value',
          'Currency',
          'Commission Amount',
          'Deposit Paid',
          'Balance Released',
          'ACID Number',
          'Port of Entry',
          'Customs Status',
          'Created At',
        ],
        rows.map((o) => [
          o.order_number,
          o.status,
          o.current_stage,
          o.total_value,
          o.currency,
          o.commission_amount,
          o.deposit_paid ? 'Yes' : 'No',
          o.balance_released ? 'Yes' : 'No',
          o.acid_number,
          o.port_of_entry,
          o.customs_status,
          o.created_at,
        ])
      );
    } else if (entity === 'rfqs') {
      const { data, error } = await admin
        .from('buy_requests')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(500);
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      const rows = data || [];
      rowCount = rows.length;
      csvContent = buildCsvString(
        [
          'Request Number',
          'Product Name',
          'Category',
          'Quantity',
          'Unit',
          'Budget Min',
          'Budget Max',
          'Currency',
          'Supplier Preference',
          'Status',
          'Contact Company',
          'Contact Name',
          'Contact Phone',
          'Created At',
        ],
        rows.map((r) => [
          r.request_number,
          r.product_name,
          r.category,
          r.quantity,
          r.unit,
          r.budget_min,
          r.budget_max,
          r.budget_currency,
          r.supplier_pref,
          r.status,
          r.contact_company,
          r.contact_name,
          r.contact_phone,
          r.created_at,
        ])
      );
    } else {
      const { data, error } = await admin
        .from('payments')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(500);
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      const rows = data || [];
      rowCount = rows.length;
      csvContent = buildCsvString(
        [
          'Payment ID',
          'Order ID',
          'Type',
          'Amount',
          'Currency',
          'Status',
          'Method',
          'Reference',
          'Paid At',
          'Created At',
        ],
        rows.map((p) => [
          p.id,
          p.order_id,
          p.type,
          p.amount,
          p.currency,
          p.status,
          p.method,
          p.reference,
          p.paid_at,
          p.created_at,
        ])
      );
    }

    logInfo('admin_csv_export', { adminId: auth.userId, entity, rowCount });

    const today = new Date().toISOString().split('T')[0];
    return new NextResponse(csvContent, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="marsa-${entity}-${today}.csv"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Export failed';
    logError('admin_csv_export_failed', { error: msg });
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
