import { Page } from '@playwright/test'
import { test as base, expect } from '../fixtures'

/**
 * Simulated-user tests: the shared fixture plus a crash guard.
 *
 * Every page a test opens is watched for uncaught exceptions (`pageerror`)
 * and for `console.error` output. Either one fails the test at the end, with
 * the messages listed, because a person on a phone sees a blank screen or a
 * frozen button where the browser logs one of these.
 *
 * Some console errors are expected when a test deliberately cuts the network,
 * so those tests call `allowConsoleErrors(/pattern/)` first.
 */
type CrashGuard = {
  allowConsoleErrors: (pattern: RegExp) => void
  watch: (page: Page) => void
}

export const test = base.extend<{ crashGuard: CrashGuard }>({
  crashGuard: [
    async ({ page }, runTest) => {
      const problems: string[] = []
      const allowed: RegExp[] = [
        // Fixture aborts third-party requests on purpose (rates API).
        /net::ERR_FAILED|ERR_BLOCKED_BY_CLIENT/,
      ]
      const watch = (p: Page) => {
        p.on('pageerror', (err) => problems.push(`Uncaught: ${err.message}`))
        p.on('console', (msg) => {
          if (msg.type() !== 'error') return
          const text = msg.text()
          if (allowed.some((re) => re.test(text))) return
          problems.push(`console.error: ${text}`)
        })
      }
      watch(page)
      await runTest({
        allowConsoleErrors: (pattern) => allowed.push(pattern),
        watch,
      })
      expect(problems, 'the app crashed or logged errors').toEqual([])
    },
    { auto: true },
  ],
})

export { expect }
