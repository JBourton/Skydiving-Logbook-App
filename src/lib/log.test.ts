import { afterEach, describe, expect, it, vi } from 'vitest'
import { log } from './log'

afterEach(() => {
  vi.restoreAllMocks()
})

describe('log', () => {
  it('writes 1 JSON line with the time, level, message & context', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    log.warn('drop zone request not sent', { requestId: 'request-1', error: new TypeError('fetch failed') })

    expect(warn).toHaveBeenCalledTimes(1)
    const line = JSON.parse(String(warn.mock.calls[0]?.[0]))
    expect(line).toMatchObject({ level: 'warn', message: 'drop zone request not sent', requestId: 'request-1', error: { name: 'TypeError', message: 'fetch failed' } })
    expect(new Date(line.time).toISOString()).toBe(line.time)
  })

  it('sends each level to the matching console stream', () => {
    const info = vi.spyOn(console, 'info').mockImplementation(() => {})
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    log.info('started')
    log.error('stopped')

    expect(JSON.parse(String(info.mock.calls[0]?.[0])).level).toBe('info')
    expect(JSON.parse(String(error.mock.calls[0]?.[0])).level).toBe('error')
  })
})
