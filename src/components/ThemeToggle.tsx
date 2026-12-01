'use client'

import { Moon, Sun } from 'lucide-react'
import { useState } from 'react'

export type Theme = 'light' | 'dark'

export function ThemeToggle({ initialTheme }: { initialTheme: Theme }) {
  const [theme, setTheme] = useState<Theme>(initialTheme)

  function switchTheme() {
    const nextTheme: Theme = theme === 'dark' ? 'light' : 'dark'
    document.documentElement.dataset.theme = nextTheme
    document.cookie = `theme=${nextTheme}; path=/; max-age=31536000; samesite=lax`
    setTheme(nextTheme)
  }

  return (
    <button
      type="button"
      role="switch"
      aria-checked={theme === 'dark'}
      onClick={switchTheme}
      className="inline-flex min-h-11 items-center gap-2.5 whitespace-nowrap shrink-0 rounded-control border border-line bg-paper px-3.5 text-meta font-semibold text-ink-soft transition-colors duration-150 hover:border-ink hover:text-ink"
    >
      {theme === 'dark' ? <Moon className="h-4 w-4 text-ink" aria-hidden="true" /> : <Sun className="h-4 w-4 text-ink" aria-hidden="true" />}
      <span>{theme === 'dark' ? 'Night paper' : 'Daylight paper'}</span>
    </button>
  )
}
