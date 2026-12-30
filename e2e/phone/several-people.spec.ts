import { devices } from '@playwright/test'
import { EXPENSES_URL } from '../app'
import { expect, test } from './crash-guard'
import { friendsPhone, makeGroup, startExpense } from './helpers'

// Several people in one group, each on their own phone, doing things at the
// same time: the shape of a real trip or a shared flat.

test('three friends add expenses at the same moment and all of them count', async ({
  page,
  browser,
  baseURL,
  crashGuard,
}) => {
  const groupId = await makeGroup(page, ['Asha', 'Ben', 'Chitra'])

  const friends = await Promise.all(
    ['Ben', 'Chitra'].map(async (name) => {
      const context = await friendsPhone(browser, baseURL!, devices['Pixel 7'])
      const phone = await context.newPage()
      crashGuard.watch(phone)
      // Opening the shared link asks who you are; each friend picks themself.
      await phone.goto(`/groups/${groupId}/expenses`)
      const dialog = phone.getByRole('dialog')
      await expect(dialog).toContainText('Who are you?')
      await dialog.getByText(name, { exact: true }).click()
      await dialog.getByRole('button', { name: 'Save changes' }).click()
      await expect(dialog).toHaveCount(0)
      return { name, phone, context }
    }),
  )

  const everyone = [{ name: 'Asha', phone: page }, ...friends]
  const submits = await Promise.all(
    everyone.map(({ name, phone }) =>
      startExpense(phone, groupId, `${name}'s round`, '300'),
    ),
  )
  await Promise.all(submits.map((s) => s.click()))
  await Promise.all(everyone.map(({ phone }) => phone.waitForURL(EXPENSES_URL)))

  // Everyone sees all three, and each paid 300 for 300 of shared spend.
  for (const { phone } of everyone) {
    await phone.goto(`/groups/${groupId}/expenses`)
    await expect(phone.getByTestId('expense-card')).toHaveCount(3)
    await phone.goto(`/groups/${groupId}/balances`)
    for (const who of ['Asha', 'Ben', 'Chitra']) {
      await expect(
        phone.locator(`[data-testid="balance-row"][data-participant="${who}"]`),
      ).toContainText('$0.00')
    }
  }
  await Promise.all(friends.map((f) => f.context.close()))
})

test('saving an expense that was deleted in another tab says so', async ({
  page,
  crashGuard,
}) => {
  const groupId = await makeGroup(page, ['Asha', 'Ben'])
  const submit = await startExpense(page, groupId, 'Groceries', '600')
  await submit.click()
  await page.waitForURL(EXPENSES_URL)

  await page
    .getByTestId('expense-card')
    .filter({ hasText: 'Groceries' })
    .click()
  await page.waitForURL(/\/edit/)
  await expect(page.getByRole('button', { name: 'Save' })).toBeVisible()

  // The same person on a second tab (or laptop) deletes it meanwhile. The
  // 404s that follow are expected; a crash or silence is not.
  crashGuard.allowConsoleErrors(/status of 404/)
  const other = await page.context().newPage()
  crashGuard.watch(other)
  await other.goto(page.url())
  await other.getByRole('button', { name: 'Delete', exact: true }).click()
  await other.getByRole('dialog').getByRole('button', { name: 'Yes' }).click()
  await other.waitForURL(EXPENSES_URL)

  await page.locator('input[name="amount"]').fill('650')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(
    // .first(): the toast's text is also repeated for screen readers.
    page
      .getByText('This was deleted by someone else, so it can’t be saved.')
      .first(),
  ).toBeVisible()
})
