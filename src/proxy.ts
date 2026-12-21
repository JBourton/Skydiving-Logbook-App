import { type NextRequest, NextResponse } from 'next/server'
import { isDemoData, isPrivatePath, isSignInConfigured } from '~/lib/auth-env'
import { canonicalProductionUrl, deploymentEnvironment } from '~/lib/canonical-host'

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
  // 1st, production only answers on its own domain, so sign-in's callback always matches Entra's.
  // 308 rather than 307 so a browser can remember it.
  // the host comes from the headers, since request.nextUrl can report the server's own address rather
  // than the domain the visitor typed, which would redirect the production domain to itself forever
  const visitedHost = request.headers.get('x-forwarded-host') ?? request.headers.get('host') ?? request.nextUrl.host
  const visit = { host: visitedHost, pathname: request.nextUrl.pathname, search: request.nextUrl.search }
  const canonicalUrl = canonicalProductionUrl(visit, deploymentEnvironment())
  if (canonicalUrl) return NextResponse.redirect(canonicalUrl, 308)

  if (isDemoData() || !isSignInConfigured()) return NextResponse.next()
  if (!isPrivatePath(request.nextUrl.pathname)) return NextResponse.next()
  if (SESSION_COOKIES.some((name) => request.cookies.has(name))) return NextResponse.next()

  return NextResponse.redirect(new URL('/login', request.nextUrl))
}

export const config = {
  // everything except Next's own assets, Vercel's analytics routes, the API routes (Auth.js handles its
  // own) and static files
  matcher: ['/((?!api|_vercel|_next/static|_next/image|favicon.ico|manifest.webmanifest|.*\\.(?:png|jpg|jpeg|svg|webp|ico|woff2)$).*)'],
}
