import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { OfflineIndicator } from '~/components/PWAInstall'

describe('OfflineIndicator', () => {
  // Node 21+ has a global navigator with no onLine, which is how the notice got into every page.
  // React then leaves stray tags in <body> alone when it hydrates, so it never went away.
  it('leaves the offline notice out of server-rendered HTML', () => {
    expect(renderToStaticMarkup(createElement(OfflineIndicator))).toBe('')
  })
})
