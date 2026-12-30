import { APP_NAME, SUPPORT_EMAIL } from '@/lib/brand'
import Link from 'next/link'
import { ReactNode } from 'react'

export const LEGAL_UPDATED = '29 December 2026'

/** Shared frame for the privacy and terms pages: plain prose, readable on a phone. */
export function LegalPage({
  title,
  children,
}: {
  title: string
  children: ReactNode
}) {
  return (
    <main className="flex-1 w-full max-w-screen-md mx-auto px-4 py-10">
      <article className="prose prose-sm sm:prose-base dark:prose-invert max-w-none prose-headings:font-semibold">
        <h1>{title}</h1>
        <p className="text-muted-foreground">
          {APP_NAME} · Last updated {LEGAL_UPDATED}
        </p>
        {children}
        <h2>Contact</h2>
        <p>
          {SUPPORT_EMAIL ? (
            <>
              Write to <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>{' '}
              with any question or request.
            </>
          ) : (
            <>Use the contact details on the app&apos;s store page.</>
          )}{' '}
          See also our{' '}
          {title === 'Privacy policy' ? (
            <Link href="/terms">terms of use</Link>
          ) : (
            <Link href="/privacy">privacy policy</Link>
          )}
          .
        </p>
      </article>
    </main>
  )
}
