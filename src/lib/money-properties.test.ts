import fc from 'fast-check'
import { getBalances, getSuggestedReimbursements } from './balances'
import { parseSentenceLocally } from './local-sentence'
import { parseReceiptText } from './receipt-text'
import { getExpenseShares } from './shares'

/**
 * Property tests: instead of a few hand-picked examples, fast-check makes up
 * thousands of random groups and expenses and checks rules that must always
 * hold, such as "nobody's money appears or disappears". When a rule breaks it
 * shrinks the case to the smallest one that still fails.
 */

const people = ['asha', 'ben', 'chitra', 'dev', 'esha', 'farid']
const RUNS = { numRuns: 2000 }

const paidForArb = fc.subarray(people, { minLength: 1 })
const amountArb = fc.oneof(
  fc.integer({ min: 1, max: 1_000_000_000 }), // up to the ten-million cap
  fc.integer({ min: -1_000_000_000, max: -1 }), // money received
)

const expenseArb = fc
  .record({
    id: fc.string({ minLength: 1, maxLength: 12 }),
    amount: amountArb,
    paidBy: fc.constantFrom(...people),
    paidFor: paidForArb,
    splitMode: fc.constantFrom(
      'EVENLY',
      'BY_SHARES',
      'BY_PERCENTAGE',
      'BY_AMOUNT',
    ),
    weights: fc.array(fc.integer({ min: 1, max: 10_000 }), {
      minLength: people.length,
      maxLength: people.length,
    }),
    isReimbursement: fc.boolean(),
  })
  .map((e) => ({
    id: e.id,
    amount: e.amount,
    isReimbursement: e.isReimbursement,
    splitMode: e.splitMode,
    paidBy: { id: e.paidBy, name: e.paidBy },
    paidFor: e.paidFor.map((id, i) => ({
      participant: { id, name: id },
      shares: e.weights[i],
    })),
  }))

type Expenses = Parameters<typeof getBalances>[0]

describe('money never appears or disappears', () => {
  it('an expense splits into whole paise that add up to exactly its amount', () => {
    fc.assert(
      fc.property(expenseArb, (e) => {
        const shares = getExpenseShares({
          id: e.id,
          amount: e.amount,
          splitMode: e.splitMode as 'EVENLY',
          paidFor: e.paidFor.map((p) => ({
            participantId: p.participant.id,
            shares: p.shares,
          })),
        })
        const values = [...shares.values()]
        expect(values.every(Number.isInteger)).toBe(true)
        expect(values.reduce((a, b) => a + b, 0)).toBe(e.amount)
        expect(shares.size).toBe(e.paidFor.length)
      }),
      RUNS,
    )
  })

  it('balances across a group always add up to zero', () => {
    fc.assert(
      fc.property(fc.array(expenseArb, { maxLength: 40 }), (expenses) => {
        const balances = getBalances(expenses as unknown as Expenses)
        const totals = Object.values(balances).map((b) => b.total)
        expect(totals.reduce((a, b) => a + b, 0)).toBe(0)
        for (const b of Object.values(balances)) {
          expect(b.total).toBe(b.paid - b.paidFor)
        }
      }),
      RUNS,
    )
  })

  it('doing the suggested payments settles everyone, in at most one payment fewer than people', () => {
    fc.assert(
      fc.property(fc.array(expenseArb, { maxLength: 40 }), (expenses) => {
        const balances = getBalances(expenses as unknown as Expenses)
        const payments = getSuggestedReimbursements(balances)
        const left: Record<string, number> = {}
        for (const [id, b] of Object.entries(balances)) left[id] = b.total
        for (const p of payments) {
          expect(p.amount).toBeGreaterThan(0)
          expect(p.from).not.toBe(p.to)
          left[p.from] += p.amount
          left[p.to] -= p.amount
        }
        for (const v of Object.values(left)) expect(v).toBe(0)
        const owing = Object.values(balances).filter((b) => b.total !== 0)
        expect(payments.length).toBeLessThanOrEqual(
          Math.max(0, owing.length - 1),
        )
      }),
      RUNS,
    )
  })
})

describe('the free readers never crash, whatever they are given', () => {
  const group = [
    { id: 'v', name: 'Vasu' },
    { id: 'r', name: 'Ravi' },
    { id: 'p', name: 'Priya Sharma' },
  ]

  it('typed sentences', () => {
    fc.assert(
      fc.property(
        fc.oneof(
          fc.string({ maxLength: 300 }),
          fc.string({ unit: 'grapheme', maxLength: 120 }),
          fc
            .tuple(
              fc.constantFrom('paid', 'Ravi paid', 'maine', 'spent', ''),
              fc.integer({ min: 0, max: 9_999_999 }),
              fc.constantFrom('for chai', 'with Priya', 'sab ke saath', ''),
            )
            .map((parts) => parts.join(' ')),
        ),
        (sentence) => {
          const r = parseSentenceLocally(sentence, group, 'v')
          expect(r.amount === null || r.amount > 0).toBe(true)
          expect(r.paidFor.length).toBeGreaterThan(0)
          for (const p of r.paidFor) {
            expect(group.some((g) => g.id === p.participantId)).toBe(true)
          }
        },
      ),
      RUNS,
    )
  })

  it('bill text', () => {
    const line = fc.oneof(
      fc.string({ maxLength: 40 }),
      fc
        .tuple(
          fc.constantFrom('Dosa', 'Total', 'CGST 2.5%', 'Discount', 'Items:'),
          fc.integer({ min: 0, max: 99_999_99 }),
        )
        .map(([n, p]) => `${n} ${(p / 100).toFixed(2)}`),
    )
    fc.assert(
      fc.property(fc.array(line, { maxLength: 40 }), (lines) => {
        const r = parseReceiptText(lines.join('\n'))
        expect(r.total === null || Number.isFinite(r.total)).toBe(true)
        for (const i of r.items) expect(Number.isFinite(i.price)).toBe(true)
      }),
      { numRuns: 500 },
    )
  })
})
