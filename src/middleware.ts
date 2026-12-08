import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import createMiddleware from 'next-intl/middleware';
import { createServerClient } from '@supabase/ssr';
import { routing } from './i18n/routing';
import { isDemoModeEnabledServer } from './lib/config';

const handleI18nRouting = createMiddleware(routing);

type AppRole = 'buyer' | 'supplier' | 'admin' | 'agent';
const VALID_DEMO_ROLES = new Set<AppRole>(['buyer', 'supplier', 'admin']);

function getHomePathForRole(role: AppRole, locale: string): string {
  if (role === 'admin') return `/${locale}/admin`;
  if (role === 'supplier') return `/${locale}/supplier-portal`;
  return `/${locale}/dashboard`;
}

function isRoleAllowedForSection(role: AppRole, section: string): boolean {
  if (role === 'admin') return true;
  if (section === 'admin') return false;
  if (section === 'supplier-portal') return role === 'supplier';
  if (section === 'dashboard') return role === 'buyer' || role === 'agent';
  return false;
}

export async function middleware(request: NextRequest) {
  const response = handleI18nRouting(request);

  const protectedMatch = request.nextUrl.pathname.match(
    /^\/(ar|en)\/(dashboard|admin|supplier-portal)(?:\/|$)/
  );

  if (!protectedMatch) {
    return response;
  }

  const locale = protectedMatch[1] || 'ar';
  const section = protectedMatch[2];

  let resolvedRole: AppRole | null = null;

  // Demo cookie bypass is strictly opt-in and disabled in production
  if (isDemoModeEnabledServer()) {
    const demoCookie = request.cookies.get('marsa_demo_user')?.value as AppRole | undefined;
    if (demoCookie && VALID_DEMO_ROLES.has(demoCookie)) {
      resolvedRole = demoCookie;
    }
  }

  if (
    !resolvedRole &&
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  ) {
    try {
      const supabase = createServerClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
        {
          cookies: {
            getAll() {
              return request.cookies.getAll();
            },
            setAll(cookiesToSet) {
              cookiesToSet.forEach(({ name, value, options }) => {
                request.cookies.set(name, value);
                response.cookies.set({ name, value, ...options });
              });
            },
          },
        }
      );

      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (user) {
        const { data: profile } = await supabase
          .from('users')
          .select('role')
          .eq('id', user.id)
          .single();

        resolvedRole = (profile?.role as AppRole | undefined) || 'buyer';
      }
    } catch {
      resolvedRole = null;
    }
  }

  if (!resolvedRole) {
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = `/${locale}/auth/login`;
    return NextResponse.redirect(redirectUrl);
  }

  if (!isRoleAllowedForSection(resolvedRole, section)) {
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = getHomePathForRole(resolvedRole, locale);
    return NextResponse.redirect(redirectUrl);
  }

  return response;
}

export const config = {
  matcher: [
    '/((?!api|_next/static|_next/image|favicon.ico|icon|robots.txt|sitemap.xml|.*\\..*).*)',
  ],
};
