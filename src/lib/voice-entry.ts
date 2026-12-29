import { z } from 'zod'
import { supportedCurrencyCodes } from './currency'
import {
  buildSystemPrompt,
  interpretSentenceResponse,
  QuickEntryResult,
  SENTENCE_LIMIT,
  sentenceJsonSchema,
  sentenceResponseSchema,
} from './quick-entry'

// Shared by the spoken-expense action and its UI. Kept out of the 'use server'
// file, which may only export async functions.

/**
 * Languages offered for speaking an expense, as BCP 47 tags the browser's
 * speech recognition understands. English, Malayalam and Tamil come first;
 * any other language Claude reads can be added to this list.
 */
export const VOICE_LANGUAGES = [
  { code: 'en-IN', label: 'English', english: 'English' },
  { code: 'ml-IN', label: 'മലയാളം', english: 'Malayalam' },
  { code: 'ta-IN', label: 'தமிழ்', english: 'Tamil' },
  { code: 'hi-IN', label: 'हिन्दी', english: 'Hindi' },
  { code: 'te-IN', label: 'తెలుగు', english: 'Telugu' },
  { code: 'kn-IN', label: 'ಕನ್ನಡ', english: 'Kannada' },
  { code: 'bn-IN', label: 'বাংলা', english: 'Bengali' },
  { code: 'mr-IN', label: 'मराठी', english: 'Marathi' },
  { code: 'gu-IN', label: 'ગુજરાતી', english: 'Gujarati' },
  { code: 'pa-IN', label: 'ਪੰਜਾਬੀ', english: 'Punjabi' },
  { code: 'ur-IN', label: 'اردو', english: 'Urdu' },
  { code: 'en-US', label: 'English (US)', english: 'English' },
  { code: 'en-GB', label: 'English (UK)', english: 'English' },
  { code: 'ar-SA', label: 'العربية', english: 'Arabic' },
  { code: 'es-ES', label: 'Español', english: 'Spanish' },
  { code: 'fr-FR', label: 'Français', english: 'French' },
  { code: 'de-DE', label: 'Deutsch', english: 'German' },
  { code: 'zh-CN', label: '中文', english: 'Chinese' },
] as const
export type VoiceLanguage = (typeof VOICE_LANGUAGES)[number]['code']

export const DEFAULT_VOICE_LANGUAGE: VoiceLanguage = 'en-IN'

export function isVoiceLanguage(code: string): code is VoiceLanguage {
  return VOICE_LANGUAGES.some((language) => language.code === code)
}

/** The first language to offer: the app's own language when it is listed. */
export function defaultVoiceLanguage(appLocale: string): VoiceLanguage {
  const base = appLocale.split('-')[0]
  const match = VOICE_LANGUAGES.find((l) => l.code.split('-')[0] === base)
  if (match && base !== 'en') return match.code
  return DEFAULT_VOICE_LANGUAGE
}

/** Most things said for one expense: the first try and a few corrections. */
export const MAX_UTTERANCES = 6

/**
 * Tidy what the browser heard: trim, drop empty tries, cap each one like a
 * typed sentence and keep only the latest few.
 */
export function cleanUtterances(utterances: string[]) {
  return utterances
    .map((u) => u.replace(/\s+/g, ' ').trim().substring(0, SENTENCE_LIMIT))
    .filter(Boolean)
    .slice(-MAX_UTTERANCES)
}

// The typed-sentence answer, plus what only speech tends to carry: another
// currency, and the name of the group the speaker had in mind.
export const voiceResponseSchema = sentenceResponseSchema.extend({
  currency: z.string(),
  groupName: z.string(),
})
export type VoiceResponse = z.infer<typeof voiceResponseSchema>

export const voiceJsonSchema = {
  ...sentenceJsonSchema,
  properties: {
    ...sentenceJsonSchema.properties,
    currency: { type: 'string' },
    groupName: { type: 'string' },
  },
  required: [...sentenceJsonSchema.required, 'currency', 'groupName'],
}

export type VoiceEntryResult = QuickEntryResult & {
  /** What was heard, every try, in order. */
  utterances: string[]
  /**
   * The group the speaker named, when it isn't the group being added to.
   * Null when they named none, or named this one.
   */
  otherGroupName: string | null
}

export function buildVoicePrompt({
  memberNames,
  speakerName,
  groupName,
  groupCurrency,
  languageName,
}: {
  memberNames: string[]
  speakerName: string | null
  groupName: string
  groupCurrency: string | null
  languageName: string
}) {
  return `${buildSystemPrompt(memberNames, speakerName)}

This time the input is not typed: it is what speech recognition heard while the person spoke about one expense, set to ${languageName}. They may also mix in English or another language.
- Numbered lines are separate tries, in order. A later line corrects or adds to the earlier ones ("no, Ravi paid", "this one is in US dollars", "make it 500", "split it equally"); where they disagree, the later line wins. Keep everything else from the earlier lines.
- Speech recognition mishears names and may write them in another script (Malayalam, Tamil, Devanagari and so on) or spell them oddly. Match each one to the member whose name sounds the same, and write the member's name exactly as listed above.
- Numbers may be said as words in any language (such as "twenty", "ഇരുപത്", "இருபது", "बीस"). Convert them to digits.
- "A got 20, B got 30", "A's share is 20" or "A owes 20" give each person's own amount: splitMode BY_AMOUNT. When no total is said, the amount is the sum of the shares.
- currency: the ISO 4217 code of the currency the amounts are in, only when the person says one (for example "dollars" or "US dollar" is USD, "rupees", "രൂപ" or "ரூபாய்" is INR, "euro" is EUR, "dirham" is AED). Otherwise "".${
    groupCurrency ? ` The group's own currency is ${groupCurrency}.` : ''
  }
- groupName: the name of the group, only when the person names one ("in the group Friends One"). Otherwise "". The person is adding to the group ${JSON.stringify(groupName)}.
- title: in English, even when the person spoke another language.`
}

/**
 * Number each try so the model can tell the first sentence from corrections.
 */
export function utterancesAsContent(utterances: string[]) {
  return utterances.length === 1
    ? utterances[0]
    : utterances.map((u, i) => `${i + 1}. ${u}`).join('\n')
}

const normaliseGroupName = (name: string) =>
  name
    .toLocaleLowerCase()
    .replace(/\bgroup\b/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, '')

/** Whether a spoken group name is the group, allowing for small differences. */
export function sameGroupName(said: string, groupName: string) {
  const a = normaliseGroupName(said)
  const b = normaliseGroupName(groupName)
  if (!a || !b) return true
  return a === b || a.includes(b) || b.includes(a)
}

/**
 * Check the model's answer against the group, like a typed sentence, and add
 * the currency and group checks speech needs.
 */
export function interpretVoiceResponse(
  parsed: VoiceResponse | null,
  {
    participants,
    groupName,
    groupCurrency,
  }: {
    participants: { id: string; name: string }[]
    groupName: string
    groupCurrency: string | null
  },
): Omit<VoiceEntryResult, 'utterances'> {
  // "A got 20, B got 30" with no total: the total is what the shares add up
  // to, so the split is kept rather than thrown out for not adding up.
  let adjusted = parsed
  if (parsed && parsed.splitMode === 'BY_AMOUNT' && !(parsed.amount > 0)) {
    const sum = parsed.participants.reduce(
      (total, p) => total + (Number.isFinite(p.amount) ? p.amount : 0),
      0,
    )
    if (sum > 0) {
      adjusted = { ...parsed, amount: Math.round(sum * 100) / 100 }
    }
  }

  const base = interpretSentenceResponse(adjusted, participants)

  const code = parsed?.currency.trim().toUpperCase() ?? ''
  const known = (supportedCurrencyCodes as readonly string[]).includes(code)
  // Only another currency the app can convert from is worth carrying. A group
  // with no currency code has nothing to convert to.
  const currencyCode =
    known && groupCurrency && code !== groupCurrency ? code : null

  const said = parsed?.groupName.trim() ?? ''
  const otherGroupName = said && !sameGroupName(said, groupName) ? said : null

  return { ...base, currencyCode, otherGroupName }
}

/** Whether a spoken sentence names a currency, so the free rules can't read it. */
export function mentionsCurrency(text: string) {
  return /(\$|€|£|¥|dollar|usd|euro|eur|pound|gbp|dirham|aed|riyal|yen|ringgit|baht|franc|currency)/i.test(
    text,
  )
}
