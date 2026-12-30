import { getRuntimeFeatureFlags } from '@/lib/featureFlags'
import { googleClientId } from '@/lib/google-client'
import { getTranslations } from 'next-intl/server'
import { notFound } from 'next/navigation'
import { ProfileForm } from './profile-form'

export const dynamic = 'force-dynamic'

export async function generateMetadata() {
  const t = await getTranslations('Profile')
  return { title: t('title') }
}

export default async function ProfilePage() {
  if (!(await getRuntimeFeatureFlags()).enableEmailSignIn && !googleClientId())
    notFound()
  return (
    <main className="flex-1 max-w-md w-full mx-auto px-4 py-10">
      <ProfileForm />
    </main>
  )
}
