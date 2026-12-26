# Finance (working name)

A personal finance web app: envelope budgeting, accounts in any currency, debts and loans, a
"lent & borrowed" ledger for people, CSV import and reports. Personal use first, a public SaaS later.

This is **Phase 1: the manual-first MVP**. Bank sync comes in a later phase.

## Features

- **Accounts**: checking, savings, cash, wallets (PayPal, Paysera), credit cards, loans, investments.
  Any ISO currency per account (defaults to your main currency). "In budget" accounts feed the envelope budget, "tracking" accounts are only tracked.
- **Transactions**: add, edit, delete, mark cleared, transfers between accounts (including across
  currencies), bulk-categorize, filter by account, category, month and text.
- **Envelope budget**: Ready to assign, assign money per envelope per month, activity, available
  (carried over month to month, overspending included), monthly targets, "assign targets" and
  "copy last month", groups and envelopes you can add, rename, hide and delete.
- **Debts & loans**: interest rate, monthly payment, original amount; payoff date per debt and a
  payoff planner (avalanche vs snowball, extra payment per month).
- **Lent & borrowed**: people, what they owe you and what you owe them, per currency; optionally
  records the money moving through one of your accounts.
- **CSV import**: auto-detects columns (PayPal activity export, Kosovo bank statements with
  Albanian headers such as *Data / Përshkrimi / Debi / Kredi*, generic exports with a single amount
  column or a debit/credit marker), decimal commas, title rows above the table, several date
  formats. Duplicate rows from a re-import are skipped, and an import can be undone.
- **Reports**: spending by category, income vs spending (12 months), net worth over time, savings rate.
- **Many currencies**: every ISO currency; daily rates from the European Central Bank (Frankfurter)
  with open.er-api.com as a fallback for currencies the ECB doesn't publish (ALL, MKD, RSD…). Each
  transaction converts at the rate of its own date; any rate can be overridden in Settings.
- **Sign-up and welcome setup**: email + password or Google; after sign-up a 4-step setup asks for
  country and main currency, a budget template (minimal / standard / detailed / empty), a first
  account, and focus areas that decide what the overview shows first.
- **English and Albanian**, switchable anywhere (cookie + saved per user). Light and dark mode.
- **Demo mode**: "Try the demo" creates a throwaway account with three months of sample data,
  deleted after a day.

## Running it locally

Requirements: Node.js 22+, pnpm, PostgreSQL 16.

```bash
pnpm install
cp .env.example .env          # set DATABASE_URL
pnpm db:migrate               # create the tables
pnpm dev                      # http://localhost:3000
```

Create an account on `/signup`. Default envelopes are created for you.

Other scripts: `pnpm test` (unit tests), `pnpm typecheck`, `pnpm lint`, `pnpm build`,
`pnpm db:generate` (after changing `src/db/schema.ts`), `pnpm db:studio`.

## Deploying (Vercel + Neon)

1. Import the GitHub repo in Vercel (framework: Next.js, no settings to change).
2. In the Vercel project, Storage → create a **Neon** Postgres database in an EU region
   (Frankfurt) and connect it to all environments. This sets `DATABASE_URL`.
3. Redeploy. The `vercel-build` script runs the database migrations before `next build`.

### Google sign-in (optional)

1. Google Cloud Console → APIs & Services → OAuth consent screen: External, app name, your email.
2. Credentials → Create credentials → OAuth client ID → Web application. Authorized redirect URIs:
   `https://<your-domain>/api/auth/google/callback` (add one per domain you use, e.g. the preview URL).
3. In Vercel → Settings → Environment Variables add `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`
   (and optionally `APP_URL`, e.g. `https://app.example.com`, to pin the redirect domain). Redeploy.

Without these variables the Google button is shown disabled.

## How it is built

- **Next.js 16** (App Router, Server Components, Server Actions, Cache Components) + **TypeScript**
- **PostgreSQL** + **Drizzle ORM** (`src/db/schema.ts`, migrations in `drizzle/`)
- **Tailwind CSS 4**, **Recharts** for charts, **Papa Parse** for CSV, **Zod** for validation
- Email + password auth with database sessions (bcrypt, httpOnly cookie). Every query is scoped to
  the signed-in user, so the same code can serve many users later.

```
src/
  app/(auth)/        login, signup
  app/welcome/       4-step setup after sign-up
  app/api/auth/      Google sign-in
  app/(app)/         overview, budget, accounts, transactions, debts, people, import, reports, settings
  components/        UI and client components (forms, tables, charts, importer, payoff planner)
  db/                schema and database client
  lib/               pure logic: money, dates, budget math, debt payoff, CSV parsing (unit-tested)
  lib/i18n/          translations (English text is the key; sq.ts has Albanian)
  server/            data.ts (reads), actions.ts (writes), fx.ts (exchange rates), setup.ts, demo.ts
tests/               Vitest unit tests for lib/
```

### Money and currencies

- Amounts are stored as integer cents (`bigint`), signed: positive is money in, negative is money out.
- Each transaction stores its amount in the account's currency and a `base_amount` in the user's
  main currency, converted at the market rate of the transaction's date (table `fx_rates`, shared by
  all users, 1 EUR = rate) unless the user set their own rate (`exchange_rates`).
- Changing the main currency re-converts every transaction at its own date's rate; envelopes and
  targets are converted at today's rate.
- The budget and reports work in the main currency.

### Budget rules (Phase 1)

- Income on in-budget accounts goes to *Ready to assign*.
- Ready to assign = all income up to the end of the month − everything assigned up to that month.
- Envelope available = everything assigned to it so far + all its activity so far. Overspending
  carries into the next month until you cover it.
- A transfer between two in-budget accounts has no envelope. A transfer from the budget to a tracking
  account (for example a loan payment) needs one.

## Known limitations / next steps

- Bank CSV formats for ProCredit Bank Kosovo, BPB, PayPal and Paysera are detected by header names.
  They should be checked against real (anonymized) exports.
- Currencies the ECB doesn't publish only have rates from the day they were first needed onward.
- Translations are English and Albanian; account and envelope names you type stay as typed.
- Credit cards are treated like any in-budget account (no special "card payment" envelope yet).
- No scheduled/recurring transactions (bills) yet, and no splits.
- No password reset or email verification yet (needed before a public launch).
