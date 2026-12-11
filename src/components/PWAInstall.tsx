'use client'

import { Download, Share, WifiOff, X } from 'lucide-react'
import { useEffect, useState, useSyncExternalStore } from 'react'

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null)
  const [isInstalled, setIsInstalled] = useState(false)
  const [isIOS, setIsIOS] = useState(false)

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true
    setIsInstalled(isStandalone)

    const userAgent = window.navigator.userAgent.toLowerCase()
    setIsIOS(/iphone|ipad|ipod/.test(userAgent))

    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault()
      setDeferredPrompt(event as BeforeInstallPromptEvent)
    }

    const handleAppInstalled = () => {
      setIsInstalled(true)
      setDeferredPrompt(null)
    }

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt)
    window.addEventListener('appinstalled', handleAppInstalled)

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt)
      window.removeEventListener('appinstalled', handleAppInstalled)
    }
  }, [])

  const install = async () => {
    if (!deferredPrompt) return false
    await deferredPrompt.prompt()
    const { outcome } = await deferredPrompt.userChoice
    if (outcome === 'accepted') {
      setIsInstalled(true)
      setDeferredPrompt(null)
      return true
    }
    return false
  }

  return {
    isInstallable: !!deferredPrompt,
    isInstalled,
    isIOS,
    install,
  }
}

export function PWAInstallButton({ compact = false }: { compact?: boolean }) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall()
  const [showIOSGuide, setShowIOSGuide] = useState(false)

  if (isInstalled) return null

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-control border border-line bg-paper font-semibold text-ink transition-colors duration-150 hover:border-ink hover:bg-haze whitespace-nowrap shrink-0 ${compact ? 'px-3 text-meta' : 'px-4 text-meta'}`}
      >
        <Download className="h-4 w-4" aria-hidden="true" />
        Install app
      </button>
    )
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-control border border-line bg-paper font-semibold text-ink transition-colors duration-150 hover:border-ink hover:bg-haze whitespace-nowrap shrink-0 ${compact ? 'px-3 text-meta' : 'px-4 text-meta'}`}
        >
          <Share className="h-4 w-4" aria-hidden="true" />
          Install on iOS
        </button>

        {showIOSGuide ? (
          <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 p-4 sm:items-center" role="dialog" aria-modal="true" aria-labelledby="ios-install-title">
            <div className="w-full max-w-sm rounded-panel border border-line bg-paper p-6">
              <div className="flex items-start justify-between gap-4">
                <h3 id="ios-install-title" className="font-serif text-title font-semibold">
                  Add to Home Screen
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close"
                  className="flex min-h-11 min-w-11 items-center justify-center rounded-control text-ink-soft hover:bg-haze hover:text-ink"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>
              <ol className="mt-4 flex flex-col gap-2.5 border-t border-line pt-4 text-body text-ink-soft">
                <li>1. Tap the Share button in Safari.</li>
                <li>2. Choose Add to Home Screen.</li>
                <li>3. Open Skydive Log directly from your home screen.</li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-6 min-h-12 w-full rounded-control bg-ink px-4 font-semibold text-paper transition-colors hover:bg-ink-soft"
              >
                Done
              </button>
            </div>
          </div>
        ) : null}
      </>
    )
  }

  return null
}

function subscribeToConnectionChanges(onConnectionChange: () => void): () => void {
  window.addEventListener('online', onConnectionChange)
  window.addEventListener('offline', onConnectionChange)
  return () => {
    window.removeEventListener('online', onConnectionChange)
    window.removeEventListener('offline', onConnectionChange)
  }
}

function readBrowserConnection(): boolean {
  return navigator.onLine
}

// the server can't know the visitor's connection, so it always says online. Reading navigator
// there was the bug: Node 21+ has a navigator of its own with no onLine, so every page came out of
// the server with the offline notice in it, & React leaves stray tags in <body> alone when it hydrates.
function assumeOnlineOnTheServer(): boolean {
  return true
}

export function useOnlineStatus(): boolean {
  return useSyncExternalStore(subscribeToConnectionChanges, readBrowserConnection, assumeOnlineOnTheServer)
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus()
  if (isOnline) return null

  return (
    <div
      role="status"
      className="fixed bottom-20 left-4 z-40 flex items-center gap-2 rounded-control border border-caution/35 bg-caution-soft px-3.5 py-2 text-meta font-semibold text-caution md:bottom-5"
    >
      <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span>Offline — changes may not save until reconnected</span>
    </div>
  )
}
