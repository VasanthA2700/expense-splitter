import { LegalPage } from '@/components/legal/legal-page'
import { APP_NAME } from '@/lib/brand'
import { Metadata } from 'next'

export const metadata: Metadata = { title: 'Privacy policy' }

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy policy">
      <p>
        {APP_NAME} helps friends split shared costs. It is free, shows no ads
        and doesn&apos;t sell or share your data. This page says what we keep,
        why, and how to remove it.
      </p>

      <h2>Groups are shared by link</h2>
      <p>
        You don&apos;t need an account. Each group has a long, random link.
        Anyone who has the link can see the group and add to it, so share it
        only with the people in the group. Only the person who added an expense
        can change or delete it.
      </p>

      <h2>What we store</h2>
      <ul>
        <li>
          <strong>What you put in a group:</strong> its name, the names you give
          the people in it, and each expense (title, amount, date, who paid, who
          it was for, notes and comments), plus reminders and settle-ups.
        </li>
        <li>
          <strong>Photos you choose to attach,</strong> such as a bill or a
          payment screenshot.
        </li>
        <li>
          <strong>If you sign in:</strong> your email address, and, only if you
          add them, your name, photo and UPI ID. Your name, photo and UPI ID are
          shown in groups where you&apos;ve said which person you are, so
          friends can pay you. Your email address is never shown to anyone.
        </li>
        <li>
          <strong>On your device:</strong> a cookie that keeps you signed in, a
          random device ID so the app knows which expenses you added, and your
          list of recent groups and settings (such as dark mode).
        </li>
      </ul>
      <p>
        We don&apos;t collect your location, contacts or phone number, and we
        don&apos;t track you across other apps or websites.
      </p>

      <h2>Reading bills and typed sentences</h2>
      <p>
        When you type a sentence like &quot;paid 1240 for dinner with Ravi&quot;
        or photograph a bill, the app first reads it on your phone. Only if it
        isn&apos;t sure, the text or photo is sent to an AI service
        (Anthropic&apos;s Claude) to read it, and the result comes straight back
        to you. That service doesn&apos;t use it to train its models. You can
        always fill the form in by hand instead.
      </p>

      <h2>Who else handles the data</h2>
      <p>
        The app runs on Vercel, the data is kept in a Postgres database at Neon,
        sign-in emails are sent through Resend, and attached photos may be kept
        in cloud file storage. These companies only store or deliver the data
        for us.
      </p>

      <h2>Deleting your data</h2>
      <ul>
        <li>Delete an expense or comment you added from the expense itself.</li>
        <li>
          If you signed in, open <strong>Profile</strong> and choose{' '}
          <strong>Delete my account</strong>. This removes your email, name,
          photo and UPI ID straight away. Groups stay for the other people in
          them.
        </li>
        <li>
          To have a whole group removed, write to us with its link (see Contact
          below).
        </li>
      </ul>

      <h2>Children</h2>
      <p>The app is meant for people aged 18 and over.</p>

      <h2>Changes</h2>
      <p>
        If this policy changes, we&apos;ll update this page and the date at the
        top.
      </p>
    </LegalPage>
  )
}
