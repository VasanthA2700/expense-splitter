'use client'

import { extractExpenseFromSentence } from '@/app/groups/[groupId]/expenses/quick-entry-actions'
import { getRecentGroups } from '@/app/groups/recent-groups-helpers'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Locale } from '@/i18n/request'
import { Currency, getCurrency } from '@/lib/currency'
import {
  QuickEntryField,
  QuickEntryResult,
  SENTENCE_LIMIT,
} from '@/lib/quick-entry'
import { amountAsMinorUnits, cn, formatCurrency } from '@/lib/utils'
import {
  sameGroupName,
  VoiceEntryResult,
  VoiceLanguage,
} from '@/lib/voice-entry'
import {
  AlertTriangle,
  ArrowRight,
  Check,
  Loader2,
  Pencil,
  Sparkles,
} from 'lucide-react'
import { useLocale, useTranslations } from 'next-intl'
import { useRouter } from 'next/navigation'
import { FormEvent, ReactNode, useEffect, useState } from 'react'
import { VoiceButton } from './voice-button'
import { extractExpenseFromSpeech } from './voice-entry-actions'

/** What was said, carried to another group's page when the speaker named it. */
const PENDING_VOICE_KEY = 'pendingVoiceEntry'
type PendingVoice = {
  groupId: string
  utterances: string[]
  language: VoiceLanguage
}

const isVoiceResult = (
  result: QuickEntryResult | VoiceEntryResult | null,
): result is VoiceEntryResult => !!result && 'utterances' in result

/**
 * A box at the top of Add expense: type "paid 1240 for dinner with Ravi and
 * Anu", check what was understood, then confirm it or edit it in the form.
 */
export function QuickEntry({
  groupId,
  participants,
  currency,
  activeUserId,
  onEdit,
  onConfirm,
  onCheckingChange,
}: {
  groupId: string
  participants: { id: string; name: string }[]
  currency: Currency
  activeUserId: string | null
  /** Fill the form with the result, for the user to change. */
  onEdit: (result: QuickEntryResult) => void
  /** Fill the form with the result and save it. */
  onConfirm: (result: QuickEntryResult) => Promise<void>
  /** Told when a result is shown for checking, and when it is gone again. */
  onCheckingChange?: (checking: boolean) => void
}) {
  const t = useTranslations('QuickEntry')
  const tv = useTranslations('VoiceEntry')
  const locale = useLocale() as Locale
  const router = useRouter()
  const [sentence, setSentence] = useState('')
  const [state, setState] = useState<'idle' | 'loading' | 'error' | 'saving'>(
    'idle',
  )
  const [result, setResult] = useState<
    QuickEntryResult | VoiceEntryResult | null
  >(null)
  const [voiceLanguage, setVoiceLanguage] = useState<VoiceLanguage | null>(null)
  const checking = result !== null
  useEffect(() => {
    onCheckingChange?.(checking)
  }, [checking, onCheckingChange])

  const nameOf = (id: string) =>
    participants.find((p) => p.id === id)?.name ?? '?'
  // Amounts are shown in the currency they were spoken in.
  const shownCurrency = result?.currencyCode
    ? getCurrency(result.currencyCode, locale)
    : currency
  const money = (amount: number) =>
    formatCurrency(
      shownCurrency,
      amountAsMinorUnits(amount, shownCurrency),
      locale,
    )

  /** Read every try so far: the first sentence and any spoken corrections. */
  const understandSpeech = async (
    utterances: string[],
    language: VoiceLanguage,
  ) => {
    setState('loading')
    setVoiceLanguage(language)
    if (utterances.length === 1) {
      setSentence(utterances[0])
      setResult(null)
    }
    try {
      setResult(
        await extractExpenseFromSpeech({
          groupId,
          utterances,
          language,
          activeUserId,
        }),
      )
      setState('idle')
    } catch {
      setState('error')
    }
  }

  // A later try corrects the one being checked; otherwise it starts afresh.
  const hear = (text: string, language: VoiceLanguage) =>
    understandSpeech(
      isVoiceResult(result) ? [...result.utterances, text] : [text],
      language,
    )

  // Picked up after switching here from another group (see below).
  useEffect(() => {
    const raw = sessionStorage.getItem(PENDING_VOICE_KEY)
    if (!raw) return
    sessionStorage.removeItem(PENDING_VOICE_KEY)
    try {
      const pending = JSON.parse(raw) as PendingVoice
      if (pending.groupId === groupId && pending.utterances?.length) {
        understandSpeech(pending.utterances, pending.language)
      }
    } catch {
      // Ignore anything unreadable.
    }
    // Once, on arrival.
  }, [groupId])

  // The group the speaker named, when it is one of theirs on this device.
  const namedGroup =
    isVoiceResult(result) && result.otherGroupName
      ? (getRecentGroups().find(
          (g) =>
            g.id !== groupId &&
            sameGroupName(result.otherGroupName as string, g.name),
        ) ?? null)
      : null

  const switchGroup = () => {
    if (!namedGroup || !isVoiceResult(result) || !voiceLanguage) return
    const pending: PendingVoice = {
      groupId: namedGroup.id,
      utterances: result.utterances,
      language: voiceLanguage,
    }
    sessionStorage.setItem(PENDING_VOICE_KEY, JSON.stringify(pending))
    router.push(`/groups/${namedGroup.id}/expenses/create`)
  }

  const understand = async (event: FormEvent) => {
    event.preventDefault()
    if (!sentence.trim()) return
    setState('loading')
    setResult(null)
    try {
      setResult(
        await extractExpenseFromSentence({ groupId, sentence, activeUserId }),
      )
      setState('idle')
    } catch {
      setState('error')
    }
  }

  // Confirm saves straight away, so it needs everything the form requires.
  const canConfirm =
    !!result &&
    result.amount !== null &&
    result.paidBy !== null &&
    result.title !== ''

  return (
    <Card className="mb-4">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <Sparkles className="w-4 h-4" />
          {t('title')}
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {/* Not a nested <form>: this card sits inside the expense form. */}
        <div className="flex gap-2">
          <Input
            aria-label={t('title')}
            className="text-base"
            placeholder={t('placeholder')}
            maxLength={SENTENCE_LIMIT}
            value={sentence}
            onChange={(e) => setSentence(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') understand(e)
            }}
          />
          <Button
            type="button"
            variant="secondary"
            disabled={state === 'loading' || !sentence.trim()}
            onClick={understand}
          >
            {state === 'loading' ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              t('fill')
            )}
          </Button>
        </div>

        {!result && (
          <VoiceButton
            label={tv('speak')}
            disabled={state === 'loading'}
            onHeard={hear}
          />
        )}

        {state === 'error' && (
          <p className="text-sm text-destructive">{t('error')}</p>
        )}

        {result && (
          <div
            className="rounded-md border p-4 flex flex-col gap-3"
            data-testid="quick-entry-check"
          >
            <div className="font-medium">{t('checkTitle')}</div>
            {isVoiceResult(result) && (
              <div className="text-sm text-muted-foreground">
                <span>{tv('heard')}</span>
                <ol
                  className="list-decimal ml-5"
                  data-testid="voice-entry-heard"
                >
                  {result.utterances.map((u, i) => (
                    <li key={i} lang={voiceLanguage ?? undefined}>
                      “{u}”
                    </li>
                  ))}
                </ol>
              </div>
            )}
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
              <Row
                label={t('what')}
                guessed={result.guessed.includes('title')}
                guessLabel={t('guess')}
              >
                {result.title || t('missing')}
              </Row>
              <Row
                label={t('amount')}
                guessed={result.guessed.includes('amount')}
                guessLabel={t('guess')}
              >
                {result.amount !== null ? money(result.amount) : t('missing')}
              </Row>
              {result.currencyCode && (
                <Row label={tv('currency')} guessed={false} guessLabel="">
                  {tv('converted', {
                    from: result.currencyCode,
                    to: currency.code,
                  })}
                </Row>
              )}
              <Row
                label={t('paidBy')}
                guessed={result.guessed.includes('payer')}
                guessLabel={t('guess')}
              >
                {result.paidBy ? nameOf(result.paidBy) : t('missing')}
              </Row>
              <Row
                label={t('split')}
                guessed={hasAny(result.guessed, ['participants', 'splitMode'])}
                guessLabel={t('guess')}
              >
                {result.splitMode === 'EVENLY'
                  ? t('evenly', {
                      names: result.paidFor
                        .map((p) => nameOf(p.participantId))
                        .join(', '),
                    })
                  : result.paidFor
                      .map(
                        (p) =>
                          `${nameOf(p.participantId)} ${money(p.amount ?? 0)}`,
                      )
                      .join(', ')}
              </Row>
            </dl>

            {result.unknownNames.length > 0 && (
              <p className="flex gap-2 text-sm text-amber-700 dark:text-amber-400">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                {t('unknownNames', { names: result.unknownNames.join(', ') })}
              </p>
            )}

            {isVoiceResult(result) && result.otherGroupName && (
              <div className="flex flex-col gap-2 text-sm text-amber-700 dark:text-amber-400">
                <p className="flex gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  {tv('otherGroup', { name: result.otherGroupName })}
                </p>
                {namedGroup && (
                  <Button
                    type="button"
                    variant="outline"
                    className="w-fit"
                    onClick={switchGroup}
                  >
                    {tv('switchGroup', { name: namedGroup.name })}
                    <ArrowRight className="w-4 h-4 ml-2" />
                  </Button>
                )}
              </div>
            )}

            {isVoiceResult(result) && (
              <div className="flex flex-col gap-1">
                <p className="text-sm text-muted-foreground">
                  {tv('correctHint')}
                </p>
                <VoiceButton
                  label={tv('correct')}
                  disabled={state === 'loading' || state === 'saving'}
                  onHeard={hear}
                />
                {state === 'loading' && (
                  <Loader2 className="w-4 h-4 animate-spin" />
                )}
              </div>
            )}

            <div className="flex gap-2">
              <Button
                type="button"
                disabled={!canConfirm || state !== 'idle'}
                onClick={async () => {
                  setState('saving')
                  try {
                    await onConfirm(result)
                  } finally {
                    setState('idle')
                  }
                }}
              >
                {state === 'saving' ? (
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                ) : (
                  <Check className="w-4 h-4 mr-2" />
                )}
                {t('confirm')}
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  onEdit(result)
                  setResult(null)
                  setSentence('')
                }}
              >
                <Pencil className="w-4 h-4 mr-2" />
                {t('edit')}
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

function hasAny(guessed: QuickEntryField[], fields: QuickEntryField[]) {
  return fields.some((field) => guessed.includes(field))
}

function Row({
  label,
  guessed,
  guessLabel,
  children,
}: {
  label: string
  guessed: boolean
  guessLabel: string
  children: ReactNode
}) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd
        className={cn(
          guessed &&
            'rounded bg-amber-100 dark:bg-amber-900/40 px-1 -mx-1 w-fit',
        )}
        data-guessed={guessed || undefined}
      >
        {children}
        {guessed && (
          <span className="ml-2 text-xs text-amber-700 dark:text-amber-400">
            {guessLabel}
          </span>
        )}
      </dd>
    </>
  )
}
