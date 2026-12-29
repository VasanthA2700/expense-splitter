import { quotaDay, quotaKey, withinLimit } from './ai-quota'

jest.mock('server-only', () => ({}))
jest.mock('./prisma', () => ({ prisma: {} }))
jest.mock('next/headers', () => ({}))
jest.mock('./env', () => ({ env: {} }))

describe('quotaDay', () => {
  it('uses the date in India', () => {
    // 20:00 UTC on the 28th is 01:30 on the 29th in India.
    expect(quotaDay(new Date('2026-12-28T20:00:00Z'))).toBe('2026-12-29')
    expect(quotaDay(new Date('2026-12-28T10:00:00Z'))).toBe('2026-12-28')
  })
})

describe('quotaKey', () => {
  it('prefers the device cookie', () => {
    expect(quotaKey('abc', '1.2.3.4')).toBe('d:abc')
  })
  it('falls back to the first forwarded address', () => {
    expect(quotaKey(undefined, '1.2.3.4, 10.0.0.1')).toBe('ip:1.2.3.4')
  })
  it('uses one shared bucket with neither', () => {
    expect(quotaKey(null, null)).toBe('anon')
    expect(quotaKey('', '')).toBe('anon')
  })
})

describe('withinLimit', () => {
  it('allows up to and including the limit', () => {
    expect(withinLimit(30, 30)).toBe(true)
    expect(withinLimit(31, 30)).toBe(false)
  })
  it('allows nothing when the limit is 0', () => {
    expect(withinLimit(1, 0)).toBe(false)
  })
})
