'use client'

import { signInWithGoogle } from '@/app/account-actions'
import { GOOGLE_CLIENT_ID, loadGoogle } from '@/lib/google-gis'
import { useLocale, useTranslations } from 'next-intl'
import { useEffect, useRef, useState } from 'react'

/** Google's own "Sign in with Google" button. Renders nothing when not set up. */
export function GoogleSignInButton() {
  const t = useTranslations('SignIn')
  const locale = useLocale()
  const box = useRef<HTMLDivElement>(null)
  const [error, setError] = useState(false)

  useEffect(() => {
    if (!GOOGLE_CLIENT_ID) return
    let cancelled = false
    loadGoogle()
      .then(() => {
        if (cancelled || !box.current) return
        window.google!.accounts.id.initialize({
          client_id: GOOGLE_CLIENT_ID,
          ux_mode: 'popup',
          use_fedcm_for_button: true,
          callback: async ({ credential }) => {
            setError(false)
            try {
              if (credential && (await signInWithGoogle(credential))) {
                // A full load, so the header and the group list see the session.
                window.location.assign('/groups')
                return
              }
            } catch {}
            setError(true)
          },
        })
        window.google!.accounts.id.renderButton(box.current, {
          type: 'standard',
          theme: 'outline',
          size: 'large',
          text: 'continue_with',
          shape: 'pill',
          width: Math.min(box.current.clientWidth || 320, 400),
          locale,
        })
      })
      .catch(() => !cancelled && setError(true))
    return () => {
      cancelled = true
    }
  }, [locale])

  if (!GOOGLE_CLIENT_ID) return null
  return (
    <div className="flex flex-col gap-2">
      <div ref={box} className="min-h-[44px] w-full flex justify-center" />
      {error && (
        <p className="text-sm text-destructive" role="alert">
          {t('errors.google')}
        </p>
      )}
    </div>
  )
}
