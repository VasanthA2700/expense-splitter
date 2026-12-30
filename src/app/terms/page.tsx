import { LegalPage } from '@/components/legal/legal-page'
import { APP_NAME } from '@/lib/brand'
import { Metadata } from 'next'

export const metadata: Metadata = { title: 'Terms of use' }

export default function TermsPage() {
  return (
    <LegalPage title="Terms of use">
      <p>
        {APP_NAME} is a free tool for keeping track of shared costs. By using it
        you agree to these terms.
      </p>
      <h2>It keeps track, it doesn&apos;t move money</h2>
      <p>
        The app works out who owes whom. Payments themselves happen in your own
        UPI or bank app, between you and your friends. We never hold or send
        money, and we aren&apos;t part of any agreement between people in a
        group.
      </p>
      <h2>Check the numbers</h2>
      <p>
        We work hard to get the maths right, and readings of bills and typed
        sentences are shown to you to check before they&apos;re saved. Still,
        check amounts before you pay. The app is provided as it is, without any
        guarantee.
      </p>
      <h2>Using it fairly</h2>
      <p>
        Don&apos;t use the app for anything illegal, to harass anyone, or to
        overload it. We may limit how often the bill and sentence reading can be
        used, and remove content or groups that break these terms.
      </p>
      <h2>Open source</h2>
      <p>
        The app is built on{' '}
        <a href="https://github.com/spliit-app/spliit">Spliit</a>, an open
        source project shared under the MIT License.
      </p>
      <h2>Changes</h2>
      <p>
        We may update these terms. The date at the top shows the latest version.
      </p>
    </LegalPage>
  )
}
