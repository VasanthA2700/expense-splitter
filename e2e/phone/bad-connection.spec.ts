import { EXPENSES_URL } from '../app'
import { expect, test } from './crash-guard'
import { makeGroup, startExpense } from './helpers'

// Phones lose signal: in a lift, on a train, on a beach. Nothing typed should
// be lost, nothing should be saved twice, and the app should say what's up.

test('an expense saved with no signal goes through once signal returns, exactly once', async ({
  page,
  crashGuard,
}) => {
  crashGuard.allowConsoleErrors(/ERR_INTERNET_DISCONNECTED|net::ERR_FAILED/)
  const groupId = await makeGroup(page, ['Asha', 'Ben'])
  const submit = await startExpense(page, groupId, 'Offline chai', '40')

  await page.context().setOffline(true)
  await submit.click()
  await page.waitForTimeout(3_000)
  // Still on the form, with what was typed.
  await expect(page).toHaveURL(/\/expenses\/create/)
  await expect(page.locator('input[name="title"]')).toHaveValue('Offline chai')

  await page.context().setOffline(false)
  await page.waitForURL(EXPENSES_URL, { timeout: 30_000 })
  await expect(
    page.getByTestId('expense-card').filter({ hasText: 'Offline chai' }),
  ).toHaveCount(1)
})

test('opening a page with no signal shows the offline page, not a browser error', async ({
  page,
  crashGuard,
}) => {
  crashGuard.allowConsoleErrors(/ERR_INTERNET_DISCONNECTED|net::ERR_FAILED/)
  const groupId = await makeGroup(page, ['Asha', 'Ben'])
  // Let the service worker take control first, as it would for a returning user.
  await page.waitForFunction(() => navigator.serviceWorker?.controller, null, {
    timeout: 30_000,
  })
  await page.context().setOffline(true)
  await page.goto(`/groups/${groupId}/stats`).catch(() => {})
  await expect(page.getByText(/You.re offline/)).toBeVisible()
  await page.context().setOffline(false)
})

test('a slow 3G connection still lets you add an expense', async ({ page }) => {
  const groupId = await makeGroup(page, ['Asha', 'Ben'])
  const cdp = await page.context().newCDPSession(page)
  // Roughly "slow 3G": 400 ms round trip, 400 kbit/s down, 200 up.
  await cdp.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: 400,
    downloadThroughput: 50 * 1024,
    uploadThroughput: 25 * 1024,
  })
  const submit = await startExpense(page, groupId, 'Slow samosa', '80')
  await submit.click()
  await page.waitForURL(EXPENSES_URL, { timeout: 45_000 })
  await expect(page.getByText('Slow samosa')).toBeVisible()
})
