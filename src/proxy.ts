import { type NextRequest, NextResponse } from 'next/server'
import { isDemoData, isPrivatePath, isSignInConfigured } from '~/lib/auth-env'

// Next.js 16 renamed middleware.ts to proxy.ts. This runs before every matched request and sends
// signed-out visitors to /login instead of letting them hit an error page.
//
// It checks that a session cookie is *there*, not that it's valid, and that is deliberate. The real
// guard is getCurrentUserId(), which has Auth.js verify the cookie and throws when it can't, so a
// forged cookie gets a visitor as far as an error page and no further. Keeping the proxy to a
// cookie lookup means it needs neither Auth.js nor AUTH_SECRET, so it can't fail open on a config
// problem and it adds nothing to the bundle that runs on every single request.
const SESSION_COOKIES = ['authjs.session-token', '__Secure-authjs.session-token'] as const

export default function proxy(request: NextRequest): NextResponse {
  if (isDemoData() || !isSignInConfigured()) return NextResponse.next()
  if (!isPrivatePath(request.nextUrl.pathname)) return NextResponse.next()
  if (SESSION_COOKIES.some((name) => request.cookies.has(name))) return NextResponse.next()

  return NextResponse.redirect(new URL('/login', request.nextUrl))
}

export const config = {
  // everything except Next's own assets, the API routes (Auth.js handles its own) and static files
  matcher: ['/((?!api|_next/static|_next/image|favicon.ico|manifest.webmanifest|.*\\.(?:png|jpg|jpeg|svg|webp|ico|woff2)$).*)'],
}
