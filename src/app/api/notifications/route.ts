import { NextResponse } from 'next/server';
import {
  createServerSupabaseClient,
  getCurrentAuthContext,
  isValidUuid,
} from '@/lib/database';

export async function GET() {
  try {
    const auth = await getCurrentAuthContext();
    if (!auth) {
      return NextResponse.json({
        authenticated: false,
        notifications: [],
        unreadCount: 0,
      });
    }

    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase
      .from('notifications')
      .select('*')
      .eq('user_id', auth.userId)
      .order('created_at', { ascending: false })
      .limit(15);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const list = data || [];
    const unreadCount = list.filter((n) => !n.read).length;

    return NextResponse.json({
      authenticated: true,
      notifications: list,
      unreadCount,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Failed to fetch notifications';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const auth = await getCurrentAuthContext();
    if (!auth) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }

    const body = (await request.json()) as { id?: string; markAll?: boolean };
    const supabase = await createServerSupabaseClient();

    if (body.markAll) {
      const { error } = await supabase
        .from('notifications')
        .update({ read: true })
        .eq('user_id', auth.userId)
        .eq('read', false);

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
      return NextResponse.json({ success: true });
    }

    if (!body.id || !isValidUuid(body.id)) {
      return NextResponse.json({ error: 'Invalid notification ID' }, { status: 400 });
    }

    const { error } = await supabase
      .from('notifications')
      .update({ read: true })
      .eq('id', body.id)
      .eq('user_id', auth.userId);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Failed to update notification';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
