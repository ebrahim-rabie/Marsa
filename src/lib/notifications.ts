import { createSupabaseAdminClient, isValidUuid } from '@/lib/database';
import { logWarn } from '@/lib/logger';

export interface NotificationPayload {
  userId?: string | null;
  type: string;
  title: string;
  titleAr: string;
  body: string;
  bodyAr: string;
  link?: string;
  email?: string | null;
  phone?: string | null;
}

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export async function sendResendEmail(params: {
  to: string;
  subject: string;
  title: string;
  body: string;
  titleAr?: string;
  bodyAr?: string;
  link?: string;
}): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey || !params.to) return false;

  const from = process.env.RESEND_FROM_EMAIL || 'Marsa Notifications <no-reply@marsa.trade>';
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://marsa.trade';
  const fullLink = params.link
    ? params.link.startsWith('http')
      ? params.link
      : `${appUrl}${params.link}`
    : appUrl;

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; border: 1px solid #D2DDDB; border-radius: 12px; overflow: hidden;">
      <div style="background: #0F4C5C; color: #FFFFFF; padding: 20px 24px;">
        <strong style="font-size: 18px; letter-spacing: 0.5px;">⚓ Marsa | مرسى</strong>
      </div>
      <div style="padding: 24px; background: #FFFFFF; color: #10262C;">
        ${
          params.titleAr
            ? `<div dir="rtl" style="margin-bottom: 18px; padding-bottom: 14px; border-bottom: 1px solid #E3EEED;">
                <h2 style="margin: 0 0 8px; color: #0F4C5C; font-size: 18px;">${escapeHtml(params.titleAr)}</h2>
                <p style="margin: 0; color: #465A60; font-size: 14px; line-height: 1.7;">${escapeHtml(params.bodyAr || params.body)}</p>
              </div>`
            : ''
        }
        <h3 style="margin: 0 0 8px; color: #0F4C5C; font-size: 16px;">${escapeHtml(params.title)}</h3>
        <p style="margin: 0 0 20px; color: #465A60; font-size: 14px; line-height: 1.6;">${escapeHtml(params.body)}</p>
        <a href="${escapeHtml(fullLink)}" style="display: inline-block; background: #F2B01E; color: #2E2200; text-decoration: none; font-weight: 700; padding: 10px 18px; border-radius: 6px; font-size: 13px;">Open Marsa Platform</a>
      </div>
    </div>
  `;

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      signal: AbortSignal.timeout(8000),
      body: JSON.stringify({
        from,
        to: [params.to],
        subject: params.subject,
        html,
      }),
    });
    return res.ok;
  } catch (err) {
    logWarn('resend_email_dispatch_failed', { error: err });
    return false;
  }
}

export async function sendWhatsAppMessage(params: {
  to: string;
  text: string;
}): Promise<boolean> {
  const token = process.env.WHATSAPP_TOKEN;
  const phoneId = process.env.WHATSAPP_PHONE_ID;
  const digits = params.to.replace(/\D/g, '');
  if (!token || !phoneId || digits.length < 10) return false;

  try {
    const res = await fetch(
      `https://graph.facebook.com/v21.0/${encodeURIComponent(phoneId)}/messages`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        signal: AbortSignal.timeout(8000),
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: digits,
          type: 'text',
          text: { body: params.text },
        }),
      }
    );
    return res.ok;
  } catch (err) {
    logWarn('whatsapp_cloud_dispatch_failed', { error: err });
    return false;
  }
}

export async function dispatchNotification(payload: NotificationPayload): Promise<void> {
  const tasks: Promise<unknown>[] = [];

  if (
    payload.userId &&
    isValidUuid(payload.userId) &&
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
    process.env.SUPABASE_SERVICE_ROLE_KEY
  ) {
    const admin = createSupabaseAdminClient();
    tasks.push(
      Promise.resolve(
        admin.from('notifications').insert({
          user_id: payload.userId,
          type: payload.type,
          title: payload.title,
          title_ar: payload.titleAr,
          body: payload.body,
          body_ar: payload.bodyAr,
          link: payload.link || null,
          channel: 'in_app',
        })
      )
    );
  }

  if (payload.email) {
    tasks.push(
      sendResendEmail({
        to: payload.email,
        subject: `[Marsa] ${payload.title}`,
        title: payload.title,
        body: payload.body,
        titleAr: payload.titleAr,
        bodyAr: payload.bodyAr,
        link: payload.link,
      })
    );
  }

  if (payload.phone) {
    tasks.push(
      sendWhatsAppMessage({
        to: payload.phone,
        text: `${payload.titleAr}\n${payload.bodyAr}`,
      })
    );
  }

  await Promise.allSettled(tasks);
}

export async function notifyAdmins(
  payload: Omit<NotificationPayload, 'userId' | 'email' | 'phone'>
): Promise<void> {
  const tasks: Promise<unknown>[] = [];

  if (process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) {
    try {
      const admin = createSupabaseAdminClient();
      const { data: admins } = await admin
        .from('users')
        .select('id, email')
        .eq('role', 'admin')
        .limit(10);

      for (const a of admins || []) {
        tasks.push(
          dispatchNotification({
            ...payload,
            userId: a.id,
            email: a.email,
          })
        );
      }
    } catch (err) {
      logWarn('admin_notification_lookup_failed', { error: err });
    }
  }

  const opsEmail = process.env.ADMIN_NOTIFICATION_EMAIL;
  if (opsEmail) {
    tasks.push(
      sendResendEmail({
        to: opsEmail,
        subject: `[Marsa Ops] ${payload.title}`,
        title: payload.title,
        body: payload.body,
        titleAr: payload.titleAr,
        bodyAr: payload.bodyAr,
        link: payload.link,
      })
    );
  }

  await Promise.allSettled(tasks);
}
