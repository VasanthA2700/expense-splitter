'use client'

import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import {
  defaultVoiceLanguage,
  isVoiceLanguage,
  VOICE_LANGUAGES,
  VoiceLanguage,
} from '@/lib/voice-entry'
import { Mic, Square } from 'lucide-react'
import { useLocale, useTranslations } from 'next-intl'
import { useCallback, useEffect, useRef, useState } from 'react'

// The Web Speech API is not in TypeScript's DOM types: just what is used here.
type SpeechRecognitionAlternativeLike = { transcript: string }
type SpeechRecognitionResultLike = {
  isFinal: boolean
  length: number
  [index: number]: SpeechRecognitionAlternativeLike
}
type SpeechRecognitionEventLike = {
  resultIndex: number
  results: { length: number; [index: number]: SpeechRecognitionResultLike }
}
type SpeechRecognitionLike = {
  lang: string
  continuous: boolean
  interimResults: boolean
  maxAlternatives: number
  onresult: ((event: SpeechRecognitionEventLike) => void) | null
  onerror: ((event: { error: string }) => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
  abort: () => void
}
type SpeechRecognitionConstructor = new () => SpeechRecognitionLike

function getSpeechRecognition(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor
    webkitSpeechRecognition?: SpeechRecognitionConstructor
  }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

const LANGUAGE_KEY = 'voiceEntryLanguage'

/** The language last chosen on this device, else the app's language. */
export function useVoiceLanguage() {
  const locale = useLocale()
  const [language, setLanguageState] = useState<VoiceLanguage>(
    defaultVoiceLanguage(locale),
  )
  useEffect(() => {
    const saved = localStorage.getItem(LANGUAGE_KEY)
    if (saved && isVoiceLanguage(saved)) setLanguageState(saved)
  }, [])
  const setLanguage = useCallback((code: VoiceLanguage) => {
    setLanguageState(code)
    localStorage.setItem(LANGUAGE_KEY, code)
  }, [])
  return [language, setLanguage] as const
}

export type VoiceError = 'denied' | 'language' | 'nothing' | 'failed'

/**
 * Listen once, in the chosen language, and hand back what was heard when the
 * person stops talking (or taps stop).
 */
function useSpeech(language: string, onHeard: (text: string) => void) {
  const [supported, setSupported] = useState(false)
  const [listening, setListening] = useState(false)
  const [interim, setInterim] = useState('')
  const [error, setError] = useState<VoiceError | null>(null)
  const recognition = useRef<SpeechRecognitionLike | null>(null)
  const onHeardRef = useRef(onHeard)
  useEffect(() => {
    onHeardRef.current = onHeard
  }, [onHeard])

  // Checked after mounting, so the server and first client render agree.
  useEffect(() => setSupported(getSpeechRecognition() !== null), [])
  useEffect(() => () => recognition.current?.abort(), [])

  const start = useCallback(() => {
    const Recognition = getSpeechRecognition()
    if (!Recognition) return
    recognition.current?.abort()
    const r = new Recognition()
    r.lang = language
    // Keep listening through short pauses, as people pause between names
    // and amounts; it ends after a longer silence, or on stop.
    r.continuous = true
    r.interimResults = true
    r.maxAlternatives = 1
    let finalText = ''
    let lastText = ''
    let failed = false
    r.onresult = (event) => {
      let pending = ''
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i]
        if (result.isFinal) finalText += `${result[0].transcript} `
        else pending += result[0].transcript
      }
      lastText = `${finalText}${pending}`.trim()
      setInterim(lastText)
    }
    r.onerror = (event) => {
      failed = true
      setError(
        event.error === 'not-allowed' || event.error === 'service-not-allowed'
          ? 'denied'
          : event.error === 'language-not-supported'
            ? 'language'
            : event.error === 'no-speech' || event.error === 'aborted'
              ? 'nothing'
              : 'failed',
      )
    }
    r.onend = () => {
      setListening(false)
      recognition.current = null
      // Some browsers end without marking the last words final: keep them.
      const heard = finalText.trim() || lastText
      setInterim('')
      if (heard) onHeardRef.current(heard)
      else if (!failed) setError('nothing')
    }
    recognition.current = r
    setError(null)
    setInterim('')
    setListening(true)
    try {
      r.start()
    } catch {
      setListening(false)
      setError('failed')
    }
  }, [language])

  const stop = useCallback(() => recognition.current?.stop(), [])

  return { supported, listening, interim, error, start, stop }
}

/**
 * A microphone button with a language picker. Tap, speak about the expense,
 * and stop (or pause): `onHeard` gets the words.
 */
export function VoiceButton({
  onHeard,
  disabled,
  label,
}: {
  onHeard: (text: string, language: VoiceLanguage) => void
  disabled?: boolean
  /** Button text, such as "Speak" or "Correct by voice". */
  label: string
}) {
  const t = useTranslations('VoiceEntry')
  const [language, setLanguage] = useVoiceLanguage()
  const { supported, listening, interim, error, start, stop } = useSpeech(
    language,
    (text) => onHeard(text, language),
  )

  // Browsers without speech recognition (such as Firefox) just don't show it.
  if (!supported) return null

  return (
    <div className="flex flex-col gap-2" data-testid="voice-entry">
      <div className="flex gap-2 items-center">
        <Button
          type="button"
          variant={listening ? 'destructive' : 'secondary'}
          disabled={disabled}
          onClick={listening ? stop : start}
          aria-pressed={listening}
        >
          {listening ? (
            <Square className="w-4 h-4 mr-2" />
          ) : (
            <Mic className="w-4 h-4 mr-2" />
          )}
          {listening ? t('stop') : label}
        </Button>
        <select
          aria-label={t('language')}
          className="h-10 rounded-md border border-input bg-background px-2 text-sm"
          value={language}
          disabled={listening || disabled}
          onChange={(e) => {
            if (isVoiceLanguage(e.target.value)) setLanguage(e.target.value)
          }}
        >
          {VOICE_LANGUAGES.map((l) => (
            <option key={l.code} value={l.code}>
              {l.label}
            </option>
          ))}
        </select>
      </div>
      {listening && (
        <p
          className={cn(
            'text-sm rounded-md border border-dashed p-2',
            !interim && 'text-muted-foreground',
          )}
          aria-live="polite"
        >
          {interim || t('listening')}
        </p>
      )}
      {error && !listening && (
        <p className="text-sm text-destructive">{t(`errors.${error}`)}</p>
      )}
    </div>
  )
}
