import { EXPENSES_URL } from '../app'
import { expect, test } from './crash-guard'
import { fieldErrors, makeGroup, startExpense, submitGroup } from './helpers'

// People type all sorts of things. Each test is one thing a real person might
// type, and checks the app either accepts it sensibly or says what's wrong.

test.describe('names', () => {
  test('a group name of only spaces is refused', async ({ page }) => {
    await submitGroup(page, '     ', ['Asha', 'Ben'])
    await expect(fieldErrors(page).first()).toBeVisible()
    await expect(page).toHaveURL(/\/groups\/create/)
  })

  test('a person whose name is only spaces is refused', async ({ page }) => {
    await submitGroup(page, 'Spaces trip', ['Asha', '    '])
    await expect(fieldErrors(page).first()).toBeVisible()
    await expect(page).toHaveURL(/\/groups\/create/)
  })

  for (const [label, second] of [
    ['different case', 'asha'],
    ['a trailing space', 'Asha '],
  ]) {
    test(`the same person twice with ${label} is refused`, async ({ page }) => {
      await submitGroup(page, 'Twins trip', ['Asha', second])
      await expect(fieldErrors(page).first()).toContainText(
        'Another participant already has this name.',
      )
      await expect(page).toHaveURL(/\/groups\/create/)
    })
  }

  test('emoji and the longest allowed names fit on a phone', async ({
    page,
  }) => {
    const long = 'Bartholomew Maximilian Fitzgerald-Montgomery III'
    const groupId = await makeGroup(page, ['😀😀', long, 'Ann'])
    const submit = await startExpense(page, groupId, '🍕🍕🍕', '33')
    await submit.click()
    await page.waitForURL(EXPENSES_URL)
    for (const tab of ['expenses', 'balances', 'stats']) {
      await page.goto(`/groups/${groupId}/${tab}`)
      await expect(page.getByText(long).first()).toBeVisible()
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      )
      expect(overflow, `${tab} is wider than the phone`).toBeLessThanOrEqual(1)
    }
  })

  test('an expense title of only spaces is refused', async ({ page }) => {
    const groupId = await makeGroup(page, ['Asha', 'Ben'])
    const submit = await startExpense(page, groupId, '    ', '50')
    await submit.click()
    await expect(fieldErrors(page).first()).toBeVisible()
    await expect(page).toHaveURL(/\/expenses\/create/)
  })
})

test.describe('amounts', () => {
  let groupId: string
  test.beforeEach(async ({ page }) => {
    groupId = await makeGroup(page, ['Asha', 'Ben'])
  })

  test('zero is refused', async ({ page }) => {
    const submit = await startExpense(page, groupId, 'Nothing', '0')
    await submit.click()
    await expect(fieldErrors(page)).toContainText([
      'The amount must not be zero.',
    ])
  })

  test('ten million or more is refused', async ({ page }) => {
    const submit = await startExpense(page, groupId, 'Mansion', '99999999999')
    await submit.click()
    await expect(fieldErrors(page)).toContainText([
      'The amount must be lower than 10,000,000.',
    ])
  })

  test('letters never reach the amount', async ({ page }) => {
    await startExpense(page, groupId, 'Letters', 'abc')
    await expect(page.locator('input[name="amount"]')).toHaveValue('')
  })

  for (const [typed, kept] of [
    ['1,500', '1500'],
    ['1,50,000', '150000'],
    ['1,234.50', '1234.50'],
    ['10.555', '10.55'],
    ['12,5', '12.5'],
  ]) {
    test(`a pasted ${typed} is kept as ${kept}`, async ({ page }) => {
      await startExpense(page, groupId, 'Pasted', typed)
      await expect(page.locator('input[name="amount"]')).toHaveValue(kept)
    })
  }

  test('a negative amount saves as money received, with its own wording', async ({
    page,
  }) => {
    const submit = await startExpense(page, groupId, 'Refund', '-200')
    // The form switches to "Received by" wording; every label must exist.
    await expect(page.getByText('Received by').first()).toBeVisible()
    await expect(page.getByText(/ExpenseForm\./)).toHaveCount(0)
    await submit.click()
    await page.waitForURL(EXPENSES_URL)
    await expect(page.getByText('Refund')).toBeVisible()
  })
})
