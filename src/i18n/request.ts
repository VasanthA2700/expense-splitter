import deepmerge from 'deepmerge'
import { getRequestConfig } from 'next-intl/server'
import { getUserLocale } from '../lib/locale'

// English only at launch. The other translations from Spliit are kept in
// messages/ but cover only part of this app's own screens (UPI, reminders,
// typed sentences), so offering them would show a mix of languages. Add a
// language back here once its file is complete.
export const localeLabels = {
  'en-US': 'English',
} as const

export const locales: (keyof typeof localeLabels)[] = Object.keys(
  localeLabels,
) as any
export type Locale = keyof typeof localeLabels
export type Locales = ReadonlyArray<Locale>
export const defaultLocale: Locale = 'en-US'

export default getRequestConfig(async () => {
  const locale = await getUserLocale()
  const localeMessages = (await import(`../../messages/${locale}.json`)).default

  let messages: any
  if (locale === defaultLocale) {
    messages = localeMessages
  } else {
    messages = deepmerge(
      (await import(`../../messages/${defaultLocale}.json`)).default,
      localeMessages,
    ) as any
  }

  return {
    locale,
    messages,
  }
})
