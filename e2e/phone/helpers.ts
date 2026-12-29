import { Browser, Page } from '@playwright/test'
import { EXPENSES_URL, uniqueSuffix } from '../app'
import { fillStable } from '../ui'
import { expect } from './crash-guard'

/** Fills in and submits the new-group form; returns where it ended up. */
export async function submitGroup(
  page: Page,
  name: string,
  people: string[],
): Promise<void> {
  await page.goto('/groups/create')
  await fillStable(page.locator('input[name="name"]'), name)
  for (let i = 2; i < people.length; i++) {
    await page.getByRole('button', { name: 'Add participant' }).click()
  }
  for (let i = 0; i < people.length; i++) {
    await fillStable(
      page.locator(`input[name="participants.${i}.name"]`),
      people[i],
    )
  }
  await page.getByRole('button', { name: 'Create', exact: true }).click()
}

export async function makeGroup(page: Page, people: string[]) {
  await submitGroup(page, `Sim ${uniqueSuffix()}`, people)
  await page.waitForURL(EXPENSES_URL, { timeout: 30_000 })
  const groupId = /\/groups\/([^/]+)\/expenses/.exec(page.url())![1]
  // The creator becomes "you" once the expenses page has loaded; wait for it,
  // as a person would by glancing at the page, before moving on.
  await expect
    .poll(() =>
      page.evaluate((id) => localStorage.getItem(`${id}-activeUser`), groupId),
    )
    .toBeTruthy()
  return groupId
}

/** Opens the new-expense form and fills title and amount, without saving. */
export async function startExpense(
  page: Page,
  groupId: string,
  title: string,
  amount: string,
) {
  await page.goto(`/groups/${groupId}/expenses/create`)
  const submit = page.getByRole('button', { name: 'Create', exact: true })
  await expect(submit).toBeVisible({ timeout: 30_000 })
  await fillStable(page.locator('input[name="title"]'), title)
  await page.locator('input[name="amount"]').fill(amount)
  return submit
}

/** The form's own error text under each field. */
export function fieldErrors(page: Page) {
  return page.locator('[id$="-form-item-message"]')
}

/**
 * A second person on their own phone: a separate browser context, so a
 * separate device cookie and localStorage, as if a friend opened the link.
 */
export async function friendsPhone(
  browser: Browser,
  baseURL: string,
  phone: Parameters<Browser['newContext']>[0],
) {
  const context = await browser.newContext(phone)
  await context.addCookies([
    { name: 'NEXT_LOCALE', value: 'en-US', url: baseURL },
  ])
  await context.route('https://api.frankfurter.dev/**', (r) => r.abort())
  return context
}
