import type { MetadataRoute } from 'next'

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'Skydive Log',
    short_name: 'Skydive Log',
    description: 'A private digital skydiving logbook crafted like a ruled paper ledger.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#FCFBF8',
    theme_color: '#FCFBF8',
    icons: [
      {
        src: '/pwa-192x192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/pwa-512x512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/pwa-maskable-512x512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  }
}
