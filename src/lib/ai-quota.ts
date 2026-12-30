import 'server-only'
import { cookies, headers } from 'next/headers'
import { DEVICE_COOKIE } from './device-cookie'
import { env } from './env'
import { prisma } from './prisma'

/** The key for the app-wide count. */
export const TOTAL_KEY = '*'

/** Today's date in India, as the day a count belongs to (YYYY-MM-DD). */
export function quotaDay(now = new Date()) {
  return new Date(now.getTime() + 330 * 60 * 1000).toISOString().slice(0, 10)
}

/**
 * Who is asking: the browser's device cookie, else the client's address, else
 * one shared bucket. Prefixed so a cookie value can't pose as an address.
 */
export function quotaKey(device?: string | null, forwardedFor?: string | null) {
  if (device) return `d:${device.slice(0, 64)}`
  const ip = forwardedFor?.split(',')[0]?.trim()
  if (ip) return `ip:${ip.slice(0, 64)}`
  return 'anon'
}

/** Whether a count that has just reached `count` is still within `limit`. */
export function withinLimit(count: number, limit: number) {
  return count <= limit
}

async function bump(key: string, day: string) {
  const row = await prisma.aiUsage.upsert({
    where: { key_day: { key, day } },
    create: { key, day, count: 1 },
    update: { count: { increment: 1 } },
  })
  return row.count
}

/**
 * Count one request to Claude, and say whether it may go ahead. Counts the
 * browser and the whole app; past either day's limit it says no, and the
 * caller falls back to the free reading. Any database trouble also says no:
 * when in doubt, don't spend.
 */
export async function takeAiQuota(): Promise<boolean> {
  try {
    const day = quotaDay()
    const key = quotaKey(
      (await cookies()).get(DEVICE_COOKIE)?.value,
      (await headers()).get('x-forwarded-for'),
    )
    const mine = await bump(key, day)
    if (!withinLimit(mine, env.AI_DAILY_LIMIT_PER_DEVICE)) return false
    const total = await bump(TOTAL_KEY, day)
    if (!withinLimit(total, env.AI_DAILY_LIMIT_TOTAL)) return false
    // Clear out earlier days now and then (about one call in 50).
    if (Math.random() < 0.02) {
      await prisma.aiUsage.deleteMany({ where: { day: { lt: day } } })
    }
    return true
  } catch (error) {
    console.warn('[ai-quota] Could not count the request, skipping AI:', error)
    return false
  }
}
