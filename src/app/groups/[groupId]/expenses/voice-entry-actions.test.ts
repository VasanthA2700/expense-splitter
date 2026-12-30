import type { VoiceResponse } from '@/lib/voice-entry'
import { extractExpenseFromSpeech } from './voice-entry-actions'

// See the note in src/components/expense-form-actions.test.ts on why this is a
// `var` reached through an arrow.
var mockCreate = jest.fn()
var mockFlags = { enableSentenceExtract: true }

jest.mock('@anthropic-ai/sdk', () => ({
  __esModule: true,
  default: class {
    beta = {
      messages: { create: (...args: unknown[]) => mockCreate(...args) },
    }
  },
}))
var mockEnv: { ANTHROPIC_API_KEY?: string } = {
  ANTHROPIC_API_KEY: 'sk-ant-test',
}
jest.mock('../../../../lib/env', () => ({
  get env() {
    return mockEnv
  },
}))
// The daily AI limit reads the request's cookies, which tests don't have.
jest.mock('../../../../lib/ai-quota', () => ({
  takeAiQuota: jest.fn(async () => true),
}))
jest.mock('../../../../lib/featureFlags', () => ({
  getRuntimeFeatureFlags: async () => mockFlags,
}))
jest.mock('../../../../lib/api', () => ({
  getGroup: async (groupId: string) =>
    groupId === 'g1'
      ? {
          id: 'g1',
          name: 'Goa trip',
          currencyCode: 'INR',
          participants: [
            { id: 'p-me', name: 'Vasanth' },
            { id: 'p-ravi', name: 'Ravi' },
            { id: 'p-anu', name: 'Anu' },
          ],
        }
      : null,
}))

function respondWith(answer: Partial<VoiceResponse> | null) {
  mockCreate.mockResolvedValue({
    stop_reason: 'end_turn',
    content:
      answer === null
        ? []
        : [
            {
              type: 'text',
              text: JSON.stringify({
                title: '',
                amount: 0,
                payer: '',
                splitMode: 'EVENLY',
                participants: [],
                unknownNames: [],
                guessed: [],
                currency: '',
                groupName: '',
                ...answer,
              }),
            },
          ],
  })
}

const run = (utterances: string[], language = 'en-IN') =>
  extractExpenseFromSpeech({
    groupId: 'g1',
    utterances,
    language,
    activeUserId: 'p-me',
  })

beforeEach(() => {
  mockCreate.mockReset()
  mockFlags.enableSentenceExtract = true
  mockEnv.ANTHROPIC_API_KEY = 'sk-ant-test'
})

describe('extractExpenseFromSpeech', () => {
  it('reads a plain English sentence free, with no Claude', async () => {
    const result = await run(['paid 1240 for dinner with Ravi and Anu'])
    expect(result.source).toBe('local')
    expect(result.amount).toBe(1240)
    expect(result.utterances).toEqual([
      'paid 1240 for dinner with Ravi and Anu',
    ])
    expect(result.currencyCode).toBeNull()
    expect(mockCreate).not.toHaveBeenCalled()
  })

  it('"A got 20, B got 30" with no total: by amount, adding up to 50', async () => {
    respondWith({
      title: 'Snacks',
      amount: 0,
      payer: 'Vasanth',
      splitMode: 'BY_AMOUNT',
      participants: [
        { name: 'Ravi', amount: 20 },
        { name: 'Anu', amount: 30 },
      ],
    })
    const result = await run(
      ['ഫ്രണ്ട്സ് ഗ്രൂപ്പിൽ രവിക്ക് 20 രൂപ, അനുവിന് 30 രൂപ, ഞാൻ കൊടുത്തു'],
      'ml-IN',
    )
    expect(result.source).toBe('claude')
    expect(result.amount).toBe(50)
    expect(result.splitMode).toBe('BY_AMOUNT')
    expect(result.paidFor).toEqual([
      { participantId: 'p-ravi', amount: 20 },
      { participantId: 'p-anu', amount: 30 },
    ])
    // Told the model which language was spoken.
    expect(mockCreate.mock.calls[0][0].system).toContain('Malayalam')
  })

  it('a spoken correction is sent after the first try, numbered', async () => {
    respondWith({
      title: 'Taxi',
      amount: 40,
      payer: 'Ravi',
      currency: 'USD',
      participants: [
        { name: 'Vasanth', amount: 0 },
        { name: 'Ravi', amount: 0 },
      ],
    })
    const result = await run([
      'Ravi paid 40 for taxi with me',
      'this one is in US dollars',
    ])
    expect(mockCreate.mock.calls[0][0].messages[0].content).toBe(
      '1. Ravi paid 40 for taxi with me\n2. this one is in US dollars',
    )
    expect(result.currencyCode).toBe('USD')
    expect(result.paidBy).toBe('p-ravi')
    expect(result.utterances).toHaveLength(2)
  })

  it('drops a currency that is the group own, or unknown', async () => {
    respondWith({ title: 'Tea', amount: 30, payer: 'Vasanth', currency: 'INR' })
    expect((await run(['tea 30 rupees, I paid'], 'ta-IN')).currencyCode).toBe(
      null,
    )
    respondWith({ title: 'Tea', amount: 30, payer: 'Vasanth', currency: 'XYZ' })
    expect((await run(['tea 30, I paid'], 'ta-IN')).currencyCode).toBe(null)
  })

  it('flags another group named, but not this one', async () => {
    respondWith({ title: 'Lunch', amount: 300, groupName: 'Friends One' })
    expect((await run(['in Friends One group lunch 300'])).otherGroupName).toBe(
      'Friends One',
    )
    respondWith({ title: 'Lunch', amount: 300, groupName: 'goa trip group' })
    expect(
      (await run(['in goa trip group lunch 300'])).otherGroupName,
    ).toBeNull()
  })

  it('without Claude, falls back to the free reading, flagged', async () => {
    mockEnv.ANTHROPIC_API_KEY = undefined
    const result = await run(['ரவி 200 கொடுத்தார்'], 'ta-IN')
    expect(result.source).toBe('local')
    expect(mockCreate).not.toHaveBeenCalled()
  })

  it('refuses when the feature is off, or nothing was heard', async () => {
    await expect(run(['   '])).rejects.toThrow()
    mockFlags.enableSentenceExtract = false
    await expect(run(['paid 10 for tea'])).rejects.toThrow()
  })
})
