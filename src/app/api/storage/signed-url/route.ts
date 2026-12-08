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

    const isAdmin = auth.profile?.role === 'admin';
    const isOwnerPrefix = objectPath.startsWith(`${auth.userId}/`);

    if (!isAdmin && !isOwnerPrefix) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
      return NextResponse.json(
        { error: 'Storage service is not configured' },
        { status: 503 }
      );
    }

    const admin = createSupabaseAdminClient();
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
