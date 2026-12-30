import { EXPENSES_URL, uniqueSuffix } from '../app'
import { fillStable } from '../ui'
import { expect, test } from './crash-guard'

// A new person on a phone: opens the app, makes a group for a trip, shares it,
// adds the first expense, and checks who owes what. No helper shortcuts here;
// every step is a tap a real person would make.

test('a first-time user sets up a group and adds an expense on a phone', async ({
  page,
}) => {
  await page.goto('/groups/create')

  await fillStable(
    page.locator('input[name="name"]'),
    `Goa trip 🌴 ${uniqueSuffix()}`,
  )
  // The form starts with two empty rows: yours first, then a friend.
  await expect(page.locator('input[name^="participants."]')).toHaveCount(2)
  await fillStable(page.locator('input[name="participants.0.name"]'), 'Priya')
  await fillStable(page.locator('input[name="participants.1.name"]'), 'Rahul')
  await page.getByRole('button', { name: 'Add participant' }).click()
  await fillStable(page.locator('input[name="participants.2.name"]'), 'Ananya')

  await page.getByRole('button', { name: 'Create', exact: true }).click()
  await page.waitForURL(EXPENSES_URL, { timeout: 30_000 })

  // The share sheet opens straight after creating, so the link can go out.
  await expect(page.getByTestId('invite-group-whatsapp')).toBeVisible()
  await page.keyboard.press('Escape')

  // Nothing on the page is wider than the phone.
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  )
  expect(overflow).toBeLessThanOrEqual(1)

  // All six group sections fit on screen without sideways scrolling.
  const nav = page.getByRole('navigation', { name: 'Group sections' })
  for (const link of await nav.getByRole('link').all()) {
    await expect(link).toBeInViewport()
  }

  const groupId = /\/groups\/([^/]+)\/expenses/.exec(page.url())![1]
  await page.goto(`/groups/${groupId}/expenses/create`)
  const submit = page.getByRole('button', { name: 'Create', exact: true })
  await expect(submit).toBeVisible({ timeout: 30_000 })
  await fillStable(page.locator('input[name="title"]'), 'Beach shack dinner')
  await fillStable(page.locator('input[name="amount"]'), '1500')
  // Paid by is already the creator, so a first expense needs no extra taps.
  await expect(page.getByTestId('paid-by')).toContainText('Priya')
  await submit.click()
  await page.waitForURL(EXPENSES_URL, { timeout: 30_000 })
  await expect(page.getByText('Beach shack dinner')).toBeVisible()

  await page.goto(`/groups/${groupId}/balances`)
  const priya = page.locator(
    '[data-testid="balance-row"][data-participant="Priya"]',
  )
  await expect(priya).toContainText('1,000.00')
})
