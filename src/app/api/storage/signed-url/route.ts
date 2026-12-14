import { NextResponse } from 'next/server';
import {
  createSupabaseAdminClient,
  getCurrentAuthContext,
} from '@/lib/database';

const ALLOWED_BUCKETS = new Set([
  'rfq-attachments',
  'verification-docs',
  'inspection-media',
  'trade-documents',
  'dispute-evidence',
  'chat-attachments',
]);

const ORDER_SCOPED_BUCKETS = new Set([
  'inspection-media',
  'trade-documents',
  'dispute-evidence',
  'chat-attachments',
]);

async function isUserOrderParticipant(
  admin: ReturnType<typeof createSupabaseAdminClient>,
  orderId: string,
  userId: string,
  companyId: string | null | undefined
): Promise<boolean> {
  const { data: order } = await admin
    .from('orders')
    .select('buyer_id, supplier_id')
    .eq('id', orderId)
    .maybeSingle();

  if (!order) return false;
  if (order.buyer_id === userId) return true;

  if (companyId) {
    const { data: supplier } = await admin
      .from('suppliers')
      .select('id')
      .eq('id', order.supplier_id)
      .eq('company_id', companyId)
      .maybeSingle();
    if (supplier) return true;
  }

  return false;
}

async function isAuthorizedForStorageRef(
  admin: ReturnType<typeof createSupabaseAdminClient>,
  bucket: string,
  storageRef: string,
  userId: string,
  companyId: string | null | undefined
): Promise<boolean> {
  if (ORDER_SCOPED_BUCKETS.has(bucket)) {
    const orderIds = new Set<string>();

    const [{ data: docs }, { data: reports }, { data: disputes }] = await Promise.all([
      admin.from('documents').select('order_id, company_id').eq('file_url', storageRef).limit(5),
      admin
        .from('inspection_reports')
        .select('order_id')
        .or(`report_url.eq.${storageRef},photo_urls.cs.{${storageRef}}`)
        .limit(5),
      admin
        .from('disputes')
        .select('order_id')
        .contains('evidence_urls', [storageRef])
        .limit(5),
    ]);

    for (const d of docs || []) {
      if (d.order_id) orderIds.add(d.order_id);
      if (d.company_id && companyId && d.company_id === companyId) return true;
    }
    for (const r of reports || []) {
      if (r.order_id) orderIds.add(r.order_id);
    }
    for (const dsp of disputes || []) {
      if (dsp.order_id) orderIds.add(dsp.order_id);
    }

    for (const oid of orderIds) {
      if (await isUserOrderParticipant(admin, oid, userId, companyId)) {
        return true;
      }
    }
    return false;
  }

  if (bucket === 'rfq-attachments') {
    const { data: rfqs } = await admin
      .from('buy_requests')
      .select('id, buyer_id, status')
      .contains('attachments', [storageRef])
      .limit(5);

    if (!rfqs || rfqs.length === 0) return false;

    for (const rfq of rfqs) {
      if (rfq.buyer_id === userId) return true;
    }

    if (companyId) {
      const { data: supplier } = await admin
        .from('suppliers')
        .select('id')
        .eq('company_id', companyId)
        .eq('active', true)
        .gte('verification_level', 1)
        .maybeSingle();

      if (
        supplier &&
        rfqs.some((r) =>
          ['sourcing', 'quotes_ready', 'buyer_reviewing', 'accepted'].includes(r.status)
        )
      ) {
        return true;
      }
    }
  }

  return false;
}

export async function GET(request: Request) {
  try {
    const auth = await getCurrentAuthContext();
    if (!auth) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const bucket = searchParams.get('bucket')?.trim() || '';
    const objectPath = searchParams.get('path')?.trim() || '';

    if (!ALLOWED_BUCKETS.has(bucket) || !objectPath || objectPath.includes('..')) {
      return NextResponse.json({ error: 'Invalid bucket or file path' }, { status: 400 });
    }

    if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
      return NextResponse.json(
        { error: 'Storage service is not configured' },
        { status: 503 }
      );
    }

    const admin = createSupabaseAdminClient();
    const isAdmin = auth.profile?.role === 'admin' || auth.profile?.role === 'agent';
    const isOwnerPrefix = objectPath.startsWith(`${auth.userId}/`);
    const storageRef = `${bucket}/${objectPath}`;

    let allowed = isAdmin || isOwnerPrefix;
    if (!allowed && bucket !== 'verification-docs') {
      allowed = await isAuthorizedForStorageRef(
        admin,
        bucket,
        storageRef,
        auth.userId,
        auth.profile?.company_id
      );
    }

    if (!allowed) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const { data, error } = await admin.storage
      .from(bucket)
      .createSignedUrl(objectPath, 60 * 15); // 15-minute signed URL

    if (error || !data?.signedUrl) {
      return NextResponse.json(
        { error: error?.message || 'Failed to sign URL' },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      signedUrl: data.signedUrl,
      expiresInSeconds: 900,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Failed to generate signed URL';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
