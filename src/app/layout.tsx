import { Analytics } from '@vercel/analytics/next'
import { SpeedInsights } from '@vercel/speed-insights/next'
import type { Metadata, Viewport } from 'next'
import { Fraunces, IBM_Plex_Mono, Plus_Jakarta_Sans } from 'next/font/google'
import { cookies } from 'next/headers'
import type { ReactNode } from 'react'
import { OfflineIndicator } from '~/components/PWAInstall'
import './globals.css'

const editorialSerif = Fraunces({
  weight: ['400', '600', '700'],
  style: ['normal', 'italic'],
  subsets: ['latin'],
  variable: '--font-fraunces',
  display: 'swap',
})

const paperSans = Plus_Jakarta_Sans({
  weight: ['400', '500', '600', '700'],
  subsets: ['latin'],
  variable: '--font-jakarta',
  display: 'swap',
})

const ledgerMono = IBM_Plex_Mono({
  weight: ['400', '500', '600'],
  subsets: ['latin'],
  variable: '--font-plex-mono',
  display: 'swap',
})

export const metadata: Metadata = {
  title: { default: 'Skydive Log', template: '%s – Skydive Log' },
  description: 'A private digital skydiving logbook crafted like a ruled paper ledger.',
  robots: { index: false, follow: false },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'Skydive Log',
  },
  icons: {
    icon: [
      { url: '/icon.svg', type: 'image/svg+xml' },
      { url: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' },
    ],
    apple: [{ url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#FCFBF8' },
    { media: '(prefers-color-scheme: dark)', color: '#0E1116' },
  ],
}

export default async function RootLayout({ children }: { children: ReactNode }) {
  const theme = (await cookies()).get('theme')?.value === 'dark' ? 'dark' : 'light'
  // Vercel sets VERCEL on its own builds & servers, so `pnpm dev` & any other host leave these 2 out,
  // rather than logging debug noise locally or asking for /_vercel/ scripts that don't exist elsewhere
  const hostedOnVercel = process.env.VERCEL === '1'

  return (
    <html
      lang="en-GB"
      data-theme={theme}
      className={`${editorialSerif.variable} ${paperSans.variable} ${ledgerMono.variable}`}
    >
      <body>
        {children}
        <OfflineIndicator />
        {hostedOnVercel && <Analytics />}
        {hostedOnVercel && <SpeedInsights />}
      </body>
    </html>
  )
}
