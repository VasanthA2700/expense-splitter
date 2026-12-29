'use server'

import { getGroup } from '@/lib/api'
import { tryClaudeForJson } from '@/lib/claude'
import { getRuntimeFeatureFlags } from '@/lib/featureFlags'
import { parseSentenceLocally } from '@/lib/local-sentence'
import {
  buildVoicePrompt,
  cleanUtterances,
  DEFAULT_VOICE_LANGUAGE,
  interpretVoiceResponse,
  mentionsCurrency,
  utterancesAsContent,
  VOICE_LANGUAGES,
  VoiceEntryResult,
  voiceJsonSchema,
  voiceResponseSchema,
} from '@/lib/voice-entry'

/**
 * Turn what was said into a filled-in expense for the group. `utterances` is
 * every try in order: the first sentence, then any spoken corrections such as
 * "this one is in US dollars".
 */
export async function extractExpenseFromSpeech({
  groupId,
  utterances,
  language,
  activeUserId,
}: {
  groupId: string
  utterances: string[]
  language: string
  activeUserId?: string | null
}): Promise<VoiceEntryResult> {
  'use server'

  // Speaking is another way into the typed-sentence box, under the same flag,
  // enforced here as well as in the UI.
  const { enableSentenceExtract } = await getRuntimeFeatureFlags()
  if (!enableSentenceExtract) {
    throw new Error('Spoken entry is not enabled.')
  }

  const heard = cleanUtterances(Array.isArray(utterances) ? utterances : [])
  if (heard.length === 0) throw new Error('Nothing was heard.')
  const voiceLanguage =
    VOICE_LANGUAGES.find((l) => l.code === language) ??
    VOICE_LANGUAGES.find((l) => l.code === DEFAULT_VOICE_LANGUAGE)!

  // Member names come from the database, never from the caller.
  const group = await getGroup(groupId)
  if (!group) throw new Error('Group not found.')
  const participants = group.participants.map(({ id, name }) => ({ id, name }))
  const speaker = participants.find((p) => p.id === activeUserId) ?? null
  const context = {
    participants,
    groupName: group.name,
    groupCurrency: group.currencyCode ?? null,
  }

  // Free first, as for typing: one plain English sentence in the group's own
  // currency is read by rules, with no API call.
  const local = parseSentenceLocally(
    heard.join('. '),
    participants,
    speaker?.id ?? null,
  )
  const { confident, ...localResult } = local
  const simple =
    heard.length === 1 &&
    voiceLanguage.english === 'English' &&
    !mentionsCurrency(heard[0]) &&
    !/\bgroup\b/i.test(heard[0])
  const fallback: VoiceEntryResult = {
    ...localResult,
    source: 'local',
    currencyCode: null,
    otherGroupName: null,
    utterances: heard,
  }
  if (simple && confident) return fallback

  const parsed = await tryClaudeForJson({
    system: buildVoicePrompt({
      memberNames: participants.map((p) => p.name),
      speakerName: speaker?.name ?? null,
      groupName: group.name,
      groupCurrency: group.currencyCode ?? null,
      languageName: voiceLanguage.english,
    }),
    content: utterancesAsContent(heard),
    jsonSchema: voiceJsonSchema,
    zodSchema: voiceResponseSchema,
  })
  if (parsed) {
    return {
      ...interpretVoiceResponse(parsed, context),
      source: 'claude',
      utterances: heard,
    }
  }

  // No Claude: show the rules' best guesses, flagged, for the user to fix.
  return fallback
}
