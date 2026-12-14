'use server';

import {
  createServerSupabaseClient,
  createSupabaseAdminClient,
  getUserProfile,
  createCompanyRecord,
  createUserRecord,
  createSupplierRecord,
} from '@/lib/database';
import { isDemoModeEnabledServer } from '@/lib/config';
import { checkRateLimit, getClientIpFromHeaders } from '@/lib/rate-limit';
import { logWarn } from '@/lib/logger';
import { redirect } from 'next/navigation';
import { cookies, headers } from 'next/headers';

export interface AuthActionResult {
  success: boolean;
  error?: string;
  redirectTo?: string;
  requiresEmailConfirmation?: boolean;
  message?: string;
}

const ALLOWED_DEMO_ROLES = new Set(['buyer', 'supplier', 'admin']);

async function enforceAuthRateLimit(scope: string, locale: 'ar' | 'en'): Promise<AuthActionResult | null> {
  let clientIp = 'unknown';
  try {
    const hdrs = await headers();
    clientIp = getClientIpFromHeaders(hdrs);
  } catch {
    clientIp = 'unknown';
  }

  const rl = await checkRateLimit({
    key: `auth_${scope}:${clientIp}`,
    limit: 10,
    windowMs: 15 * 60 * 1000,
  });

  if (!rl.allowed) {
    logWarn('rate_limit_exceeded', {
      endpoint: `auth.${scope}`,
      clientIp,
      retryAfterSeconds: rl.retryAfterSeconds,
    });
    return {
      success: false,
      error:
        locale === 'ar'
          ? 'محاولات كثيرة متتالية. يرجى الانتظار عدة دقائق ثم المحاولة مجدداً.'
          : 'Too many attempts. Please wait a few minutes and try again.',
    };
  }
  return null;
}

export async function loginAction(formData: FormData): Promise<AuthActionResult> {
  const email = (formData.get('email') as string)?.trim();
  const password = formData.get('password') as string;
  const locale = (formData.get('locale') as string) === 'en' ? 'en' : 'ar';
  const demoRole = (formData.get('demoRole') as string)?.trim() || '';

  const rateLimited = await enforceAuthRateLimit('login', locale);
  if (rateLimited) return rateLimited;

  // Quick Demo Login Handler — strictly gated behind non-production ENABLE_DEMO_MODE=true
  if (demoRole) {
    if (!isDemoModeEnabledServer() || !ALLOWED_DEMO_ROLES.has(demoRole)) {
      return {
        success: false,
        error:
          locale === 'ar'
            ? 'وضع التجربة السريعة غير مفعل في هذه البيئة'
            : 'Demo login is disabled in this environment',
      };
    }

    const cookieStore = await cookies();
    cookieStore.set('marsa_demo_user', demoRole, {
      path: '/',
      maxAge: 60 * 60 * 24 * 7,
      sameSite: 'lax',
      httpOnly: false,
    });

    if (demoRole === 'admin') {
      return { success: true, redirectTo: `/${locale}/admin` };
    } else if (demoRole === 'supplier') {
      return { success: true, redirectTo: `/${locale}/supplier-portal` };
    }
    return { success: true, redirectTo: `/${locale}/dashboard` };
  }

  if (!email || !password) {
    return {
      success: false,
      error:
        locale === 'ar'
          ? 'يرجى إدخال البريد الإلكتروني وكلمة المرور'
          : 'Email and password are required',
    };
  }

  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    return {
      success: false,
      error:
        locale === 'ar'
          ? 'خدمة المصادقة غير مهيأة حالياً. يرجى التواصل مع الدعم الفني.'
          : 'Authentication service is not configured yet.',
    };
  }

  try {
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error || !data.user) {
      const rawMsg = error?.message || '';
      const isUnconfirmed = /email not confirmed/i.test(rawMsg);
      return {
        success: false,
        error: isUnconfirmed
          ? locale === 'ar'
            ? 'يرجى تأكيد بريدك الإلكتروني أولاً عبر رابط التفعيل المرسل إلى بريدك (تحقق من البريد الوارد أو الرسائل غير المرغوب فيها).'
            : 'Please confirm your email address first using the verification link sent to your inbox (check spam if not found).'
          : rawMsg ||
            (locale === 'ar' ? 'بيانات الدخول غير صحيحة' : 'Invalid email or password'),
      };
    }

    const userProfile = await getUserProfile(data.user.id);
    const userRole = userProfile?.role || 'buyer';
    let targetPath = `/${locale}/dashboard`;
    if (userRole === 'admin') targetPath = `/${locale}/admin`;
    else if (userRole === 'supplier') targetPath = `/${locale}/supplier-portal`;

    return { success: true, redirectTo: targetPath };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Login failed';
    return { success: false, error: msg };
  }
}

export async function registerAction(formData: FormData): Promise<AuthActionResult> {
  const fullName = (formData.get('fullName') as string)?.trim();
  const companyName = (formData.get('companyName') as string)?.trim();
  const email = (formData.get('email') as string)?.trim();
  const phone = (formData.get('phone') as string)?.trim();
  const password = formData.get('password') as string;
  const rawRole = (formData.get('role') as string)?.trim();
  // Strictly allowlist public signup roles (never allow self-registration as admin/agent)
  const role: 'buyer' | 'supplier' = rawRole === 'supplier' ? 'supplier' : 'buyer';
  const rawCountry = (formData.get('country') as string)?.trim();
  const country: 'EG' | 'CN' = rawCountry === 'CN' ? 'CN' : 'EG';
  const locale = (formData.get('locale') as string) === 'en' ? 'en' : 'ar';

  const rateLimited = await enforceAuthRateLimit('register', locale);
  if (rateLimited) return rateLimited;

  if (!fullName || !companyName || !email || !password || !phone) {
    return {
      success: false,
      error:
        locale === 'ar'
          ? 'يرجى ملء جميع الحقول الإلزامية'
          : 'Please fill all required fields',
    };
  }

  if (password.length < 8) {
    return {
      success: false,
      error:
        locale === 'ar'
          ? 'يجب أن تتكون كلمة المرور من 8 أحرف على الأقل'
          : 'Password must be at least 8 characters long',
    };
  }

  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    if (isDemoModeEnabledServer()) {
      const cookieStore = await cookies();
      cookieStore.set('marsa_demo_user', role, { path: '/', maxAge: 60 * 60 * 24 * 7 });
      const dest = role === 'supplier' ? `/${locale}/supplier-portal` : `/${locale}/dashboard`;
      return { success: true, redirectTo: dest };
    }
    return {
      success: false,
      error:
        locale === 'ar'
          ? 'خدمة التسجيل غير مهيأة حالياً. يرجى المحاولة لاحقاً.'
          : 'Registration service is not configured yet.',
    };
  }

  try {
    const supabase = await createServerSupabaseClient();
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://marsa.trade';
    const { data: authData, error: authError } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: `${baseUrl}/${locale}/auth/login`,
        data: {
          full_name: fullName,
          phone,
          role,
        },
      },
    });

    if (authError) {
      return { success: false, error: authError.message };
    }

    if (authData.user && process.env.SUPABASE_SERVICE_ROLE_KEY) {
      const comp = await createCompanyRecord({
        name: companyName,
        type: role === 'supplier' ? (country === 'CN' ? 'supplier_cn' : 'supplier_eg') : 'buyer',
        country,
        phone,
      });

      await createUserRecord({
        id: authData.user.id,
        email,
        phone,
        full_name: fullName,
        role,
        locale,
        company_id: comp?.id || null,
      });

      if (role === 'supplier' && comp?.id) {
        await createSupplierRecord({
          company_id: comp.id,
          verification_level: 0,
          active: true,
        });
      }

      // Claim any historical Phase 0/1 guest RFQs matching this buyer's email or phone
      if (role === 'buyer') {
        try {
          const admin = createSupabaseAdminClient();
          const claimPayload = {
            buyer_id: authData.user.id,
            company_id: comp?.id || null,
            updated_at: new Date().toISOString(),
          };
          await admin
            .from('buy_requests')
            .update(claimPayload)
            .is('buyer_id', null)
            .ilike('contact_email', email);
          if (phone.length >= 8) {
            await admin
              .from('buy_requests')
              .update(claimPayload)
              .is('buyer_id', null)
              .eq('contact_phone', phone);
          }
        } catch {
          // Non-blocking: registration still succeeds if claim query fails
        }
      }
    }

    if (!authData.session) {
      return {
        success: true,
        requiresEmailConfirmation: true,
        message:
          locale === 'ar'
            ? 'تم إنشاء حسابك بنجاح! يرجى فتح بريدك الإلكتروني والضغط على رابط التفعيل ثم تسجيل الدخول.'
            : 'Account created! Please check your email inbox and click the confirmation link before signing in.',
      };
    }

    const dest = role === 'supplier' ? `/${locale}/supplier-portal` : `/${locale}/dashboard`;
    return { success: true, redirectTo: dest };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Registration failed';
    return { success: false, error: msg };
  }
}

export async function resetPasswordAction(formData: FormData): Promise<AuthActionResult> {
  const email = (formData.get('email') as string)?.trim();
  const locale = (formData.get('locale') as string) === 'en' ? 'en' : 'ar';

  const rateLimited = await enforceAuthRateLimit('reset_password', locale);
  if (rateLimited) return rateLimited;

  if (!email) {
    return {
      success: false,
      error:
        locale === 'ar'
          ? 'يرجى إدخال البريد الإلكتروني المسجل'
          : 'Please enter your registered email address',
    };
  }

  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    return {
      success: false,
      error:
        locale === 'ar'
          ? 'خدمة استعادة كلمة المرور غير مهيأة حالياً'
          : 'Password reset service is not configured yet.',
    };
  }

  try {
    const supabase = await createServerSupabaseClient();
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://marsa.trade';
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${baseUrl}/${locale}/auth/login`,
    });

    if (error) {
      logWarn('supabase_password_reset_error', { error: error.message });
    }

    // Always return generic success to prevent email enumeration
    return { success: true };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Password reset failed';
    return { success: false, error: msg };
  }
}

export async function logoutAction(locale: string = 'ar') {
  const safeLocale = locale === 'en' ? 'en' : 'ar';
  if (process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    try {
      const supabase = await createServerSupabaseClient();
      await supabase.auth.signOut();
    } catch {
      // ignore
    }
  }

  const cookieStore = await cookies();
  cookieStore.delete('marsa_demo_user');
  redirect(`/${safeLocale}`);
}

export async function switchRoleAction(
  role: 'buyer' | 'supplier' | 'admin',
  locale: string = 'ar'
) {
  const safeLocale = locale === 'en' ? 'en' : 'ar';
  if (!isDemoModeEnabledServer() || !ALLOWED_DEMO_ROLES.has(role)) {
    redirect(`/${safeLocale}/auth/login`);
  }

  const cookieStore = await cookies();
  cookieStore.set('marsa_demo_user', role, { path: '/', maxAge: 60 * 60 * 24 * 7 });
  let dest = `/${safeLocale}/dashboard`;
  if (role === 'supplier') dest = `/${safeLocale}/supplier-portal`;
  if (role === 'admin') dest = `/${safeLocale}/admin`;
  redirect(dest);
}
