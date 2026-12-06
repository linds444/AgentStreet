import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { readConfig } from '@/lib/env';

export async function proxy(request: NextRequest) {
  const config = readConfig();
  if (config.state !== 'ready') return NextResponse.next();
  const hasAuthCookie = request.cookies.getAll().some(({ name }) => name.startsWith('sb-') && name.includes('-auth-token'));
  if (!hasAuthCookie && request.nextUrl.pathname.startsWith('/marketplace')) return NextResponse.next();
  let response = NextResponse.next({ request });

  const client = createServerClient(config.url, config.key, {
    cookieOptions: { httpOnly: true, secure: config.origin.startsWith('https:') },
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (cookies, headers) => {
        for (const { name, value } of cookies) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookies) response.cookies.set(name, value, options);
        for (const [name, value] of Object.entries(headers ?? {})) response.headers.set(name, value);
      },
    },
  });
  if (hasAuthCookie) {
    await client.auth.getClaims();
  }
  response.headers.set('Cache-Control', 'private, no-store');
  return response;
}

export const config = { matcher: ['/auth', '/auth/confirm', '/dashboard', '/admin', '/marketplace/:path*'] };
