# Expense splitter

A free, ad-free expense splitter with no daily limits, built for groups that settle up over UPI. Split shared costs with roommates, friends and trips, see who owes whom, and pay back in one tap from any UPI app.

> **Based on [Spliit](https://github.com/spliit-app/spliit)** by Sebastien Castiel and contributors, used under the [MIT License](./LICENSE). This repository started as an unmodified import of Spliit at commit [`f293974`](https://github.com/spliit-app/spliit/tree/f293974bb3f0da063c1ced76a4abeb48eddee1e3). If you want a hosted splitter today, use the official instance at [spliit.app](https://spliit.app) and consider [supporting the project](https://opencollective.com/spliit).

## What this fork adds (planned)

- One-tap UPI settle-up (UPI link on phones, QR code on desktop)
- Add expenses by typing a sentence or scanning a receipt, powered by Claude
- Rupee defaults with Indian number formatting
- Optional email-link sign-in so your groups follow you across devices
- Your balance across all groups on the home screen

The plan, spec and prototype live in the project's Notion and Linear workspaces. Spliit's original README, including self-hosting and configuration notes, is kept in [docs/spliit-upstream-readme.md](./docs/spliit-upstream-readme.md).

## What comes from Spliit

Groups shared by link with no account, uneven splits, categories, search, image attachments, receipt scanning, suggested reimbursements, CSV export, and an installable Progressive Web App.

## Stack

Next.js, TypeScript, Tailwind CSS with shadcn/ui, Prisma on PostgreSQL, tRPC. Hosted on Vercel.

## Run locally

1. Start a PostgreSQL server. `./scripts/start-local-db.sh` starts one in Docker.
2. Copy `.env.example` to `.env`.
3. `npm install` (also applies database migrations and generates the Prisma client).
4. `npm run dev`

## Deploy on Vercel

1. In Vercel, **Add New → Project** and import this repository. Keep the detected Next.js settings.
2. Before the first deploy, open the project's **Storage** tab and connect a **Neon** Postgres database (the free plan is enough). This adds `POSTGRES_PRISMA_URL` and `POSTGRES_URL_NON_POOLING` to the project. If your database provider uses other names, add those two yourself in **Settings → Environment Variables**: the pooled URL as `POSTGRES_PRISMA_URL` and the direct one as `POSTGRES_URL_NON_POOLING`.
3. Deploy. The install step applies the database migrations once the database is connected; if the first deploy ran before that, redeploy.

That is all the app needs. Everything below is optional and can be added later under **Settings → Environment Variables** (redeploy after a change). `.env.example` explains each one.

| Feature                                                            | Variables                                                                                                                                                                                                                                                 |
| ------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Public link in invites and previews                                | `BASE_URL` (your custom domain; on Vercel the project's main address is used when unset)                                                                                                                                                                  |
| Default currency                                                   | `DEFAULT_CURRENCY_CODE` (INR when unset)                                                                                                                                                                                                                  |
| Typed sentences, receipt and photo reading with Claude             | `ENABLE_SENTENCE_EXTRACT`, `ENABLE_SNAP_SPLIT`, `ENABLE_CATEGORY_EXTRACT`, `ANTHROPIC_API_KEY` (daily caps: `AI_DAILY_LIMIT_PER_DEVICE`, `AI_DAILY_LIMIT_TOTAL`)                                                                                          |
| Bill photos attached to expenses                                   | `ENABLE_EXPENSE_DOCUMENTS`, `S3_UPLOAD_KEY`, `S3_UPLOAD_SECRET`, `S3_UPLOAD_BUCKET`, `S3_UPLOAD_REGION` (and `ENABLE_RECEIPT_EXTRACT` for receipt scanning)                                                                                               |
| Email-link sign-in                                                 | `ENABLE_EMAIL_SIGN_IN`, `RESEND_API_KEY`, `EMAIL_FROM`                                                                                                                                                                                                    |
| Sign in with Google, and saving a group to Google Drive as a Sheet | `NEXT_PUBLIC_GOOGLE_CLIENT_ID` (public; the same OAuth web client as our other apps. Add this app's address under Authorized JavaScript origins, and the scopes `openid`, `userinfo.email`, `userinfo.profile`, `drive.file`. No secret, no redirect URI) |
| Deleting groups                                                    | `ENABLE_GROUP_DELETION`, `CRON_SECRET` (any long random string; Vercel's daily cron in `vercel.json` sends it)                                                                                                                                            |

## Checks

- `npm run check-types`, `npm run lint`, `npm run check-formatting`, `npm test` run in CI on every pull request.
- `npm run e2e` runs the Playwright suite against the app in Docker.

## License

MIT. See [LICENSE](./LICENSE), which keeps Spliit's original copyright notice.
