import crypto from 'crypto';
import { NextResponse } from 'next/server';
import {
  createSupabaseAdminClient,
  getCurrentAuthContext,
  isValidUuid,
  type DocumentType,
} from '@/lib/database';
import { checkRateLimit, getClientIpFromHeaders } from '@/lib/rate-limit';
import { logError, logWarn } from '@/lib/logger';

export type AllowedStorageBucket =
  | 'rfq-attachments'
  | 'verification-docs'
  | 'inspection-media'
  | 'trade-documents'
  | 'dispute-evidence'
  | 'chat-attachments';

const BUCKET_LIMITS: Record<
  AllowedStorageBucket,
  { maxBytes: number; mimes: string[]; allowGuest: boolean }
> = {
  'rfq-attachments': {
    maxBytes: 10 * 1024 * 1024,
    mimes: ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'],
    allowGuest: true,
  },
  'verification-docs': {
    maxBytes: 15 * 1024 * 1024,
    mimes: ['application/pdf', 'image/jpeg', 'image/png'],
    allowGuest: false,
  },
  'inspection-media': {
    maxBytes: 20 * 1024 * 1024,
    mimes: ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'],
    allowGuest: false,
  },
  'trade-documents': {
    maxBytes: 15 * 1024 * 1024,
    mimes: ['application/pdf', 'image/jpeg', 'image/png'],
    allowGuest: false,
  },
  'dispute-evidence': {
    maxBytes: 15 * 1024 * 1024,
    mimes: ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'],
    allowGuest: false,
  },
  'chat-attachments': {
    maxBytes: 10 * 1024 * 1024,
    mimes: ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'],
    allowGuest: false,
  },
};

const VALID_DOC_TYPES = new Set<DocumentType>([
  'contract',
  'invoice',
  'packing_list',
  'bill_of_lading',
  'acid_cert',
  'customs_form',
  'inspection_report',
  'commercial_reg',
  'tax_card',
  'business_license',
  'other',
]);

function sanitizeExtension(filename: string, mime: string): string {
  const match = filename.toLowerCase().match(/\.([a-z0-9]{1,5})$/);
  if (match) return match[1];
  if (mime === 'application/pdf') return 'pdf';
  if (mime === 'image/png') return 'png';
  if (mime === 'image/webp') return 'webp';
  return 'jpg';
}

export async function POST(request: Request) {
  try {
    const clientIp = getClientIpFromHeaders(request.headers);
    const rl = await checkRateLimit({
      key: `upload:${clientIp}`,
      limit: 20,
      windowMs: 15 * 60 * 1000,
    });
    if (!rl.allowed) {
      logWarn('rate_limit_exceeded', {
        endpoint: '/api/storage/upload',
        clientIp,
        retryAfterSeconds: rl.retryAfterSeconds,
      });
      return NextResponse.json(
        { error: 'Too many upload requests. Please try again later.' },
        {
          status: 429,
          headers: { 'Retry-After': String(rl.retryAfterSeconds) },
        }
      );
    }

    const formData = await request.formData();
    const file = formData.get('file');
    const bucket = (formData.get('bucket') as string)?.trim() as AllowedStorageBucket;
    const documentType = (formData.get('documentType') as string)?.trim() as
      | DocumentType
      | undefined;
    const orderId = (formData.get('orderId') as string)?.trim() || null;

    if (!(file instanceof File)) {
      return NextResponse.json({ error: 'Missing file payload' }, { status: 400 });
    }

    const rules = BUCKET_LIMITS[bucket];
    if (!rules) {
      return NextResponse.json({ error: 'Invalid storage bucket' }, { status: 400 });
    }

    if (file.size <= 0 || file.size > rules.maxBytes) {
      return NextResponse.json(
        {
          error: `File size exceeds maximum limit (${Math.round(
            rules.maxBytes / (1024 * 1024)
          )} MB)`,
        },
        { status: 400 }
      );
    }

    if (!rules.mimes.includes(file.type)) {
      return NextResponse.json(
        { error: `Unsupported file type: ${file.type || 'unknown'}` },
        { status: 400 }
      );
    }

    const auth = await getCurrentAuthContext();
    if (!rules.allowGuest && !auth) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }

    if (bucket === 'inspection-media' && auth?.profile?.role !== 'admin') {
      return NextResponse.json(
        { error: 'Admin privileges required for inspection media uploads' },
        { status: 403 }
      );
    }

    if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
      return NextResponse.json(
        { error: 'Storage service is not configured' },
        { status: 503 }
      );
    }

    const admin = createSupabaseAdminClient();

    // Verify order participation before allowing an upload to link a documents row to orderId
    let verifiedOrderId: string | null = null;
    if (orderId) {
      if (!auth || !isValidUuid(orderId)) {
        return NextResponse.json({ error: 'Invalid or unauthorized orderId' }, { status: 400 });
      }
      const isPrivileged = auth.profile?.role === 'admin' || auth.profile?.role === 'agent';
      if (isPrivileged) {
        verifiedOrderId = orderId;
      } else {
        const { data: targetOrder } = await admin
          .from('orders')
          .select('id, buyer_id, supplier_id')
          .eq('id', orderId)
          .maybeSingle();

        let isParticipant = targetOrder?.buyer_id === auth.userId;
        if (!isParticipant && targetOrder && auth.profile?.company_id) {
          const { data: supplierRow } = await admin
            .from('suppliers')
            .select('id')
            .eq('id', targetOrder.supplier_id)
            .eq('company_id', auth.profile.company_id)
            .maybeSingle();
          isParticipant = Boolean(supplierRow);
        }

        if (!isParticipant) {
          return NextResponse.json(
            { error: 'Forbidden: You are not a participant on this order' },
            { status: 403 }
          );
        }
        verifiedOrderId = orderId;
      }
    }

    const ownerPrefix = auth?.userId || 'guest';
    const ext = sanitizeExtension(file.name, file.type);
    const objectPath = `${ownerPrefix}/${Date.now()}-${crypto.randomUUID()}.${ext}`;
    const buffer = Buffer.from(await file.arrayBuffer());

    const { error: uploadError } = await admin.storage
      .from(bucket)
      .upload(objectPath, buffer, {
        contentType: file.type,
        upsert: false,
      });

    if (uploadError) {
      logError('storage_upload_failed', { bucket, error: uploadError.message });
      return NextResponse.json({ error: uploadError.message }, { status: 500 });
    }

    // Index document record if caller is authenticated and provided a valid documentType
    let documentId: string | null = null;
    if (auth && documentType && VALID_DOC_TYPES.has(documentType)) {
      const { data: docRow } = await admin
        .from('documents')
        .insert({
          order_id: verifiedOrderId,
          company_id: auth.profile?.company_id || null,
          type: documentType,
          name: file.name,
          file_url: `${bucket}/${objectPath}`,
          uploaded_by: auth.userId,
        })
        .select('id')
        .single();
      documentId = docRow?.id ?? null;
    }

    return NextResponse.json({
      success: true,
      bucket,
      path: objectPath,
      storageRef: `${bucket}/${objectPath}`,
      documentId,
      name: file.name,
      size: file.size,
      type: file.type,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Upload failed';
    logError('storage_upload_exception', { error: msg });
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
