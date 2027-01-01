# Kleingeld

[![CI](https://github.com/bayuwpabisa/kleingeld/actions/workflows/ci.yml/badge.svg?branch=develop)](https://github.com/bayuwpabisa/kleingeld/actions/workflows/ci.yml)

A personal finance app for tracking transactions, monthly budgets per category, and recurring bills and installments. Built with Next.js as a frontend portfolio project, with the focus on code quality, accessibility and tests rather than feature count.

**Live:** [kleingeld.vercel.app](https://kleingeld.vercel.app)

> **Status: v0.3 (dashboard, budgets, bills and categories).** On the live site, sign in with the demo account ("Coba akun demo") and try the dashboard with its charts, transactions (add, edit, delete, search and filter), monthly budgets, recurring bills and installments, and category management in Settings. The demo data resets on every demo sign-in. Google and GitHub sign-in are built but switched on for the live site in v1.0.

## Roadmap

Dates of released versions are when they shipped; the others are targets, updated with every release.

| Release | Date | Scope | Status |
|---|---|---|---|
| v0.1 | 8 Nov 2026 | Tooling, CI, accessible UI kit, responsive app shell, dark mode, static landing page | ✅ Released |
| v0.2 | 21 Nov 2026 | Postgres schema and demo data, sign-in (demo account; Google and GitHub ready), transactions API, list, form and table with URL filters | ✅ Released |
| v0.3 | 20 Dec 2026 | Dashboard with charts, budgets per category, recurring bills and installments, category management, performance and accessibility audit | ✅ Released |
| v1.0 | 10 Jan 2027 | Unit and end-to-end tests for the main flows, Docker, Google and GitHub sign-in on the live site, full documentation | In progress |

What v1.0 contains so far:

- [x] Jest tests for the gaps the coverage report showed, and a pull request that lowers the coverage below its limits fails in CI (see [Tests](#tests))
- [x] End-to-end tests with Cypress for the main flows, run in CI on the production build with an empty Postgres (see [End-to-end tests](#end-to-end-tests))
- [ ] Docker
- [ ] Google and GitHub sign-in on the live site
- [ ] Full documentation

What v0.3 contains:

- [x] Dashboard rendered on the server and streamed in parts: this month's balance, income and expenses, the latest transactions, a budget card and the bills due next (with Bayar); the data reaches the browser through the query cache, so the first load makes no API calls
- [x] Charts with Recharts: income vs expenses over six months, and this month's expenses per category as ranked bars; each chart can be swapped for a table, has a text summary for screen readers and moves between bars with the arrow keys
- [x] Budgets: one monthly limit per expense category, a meter per category that warns from 80% and when over the limit (icon and text, not only colour), totals, and a banner naming the categories that need attention
- [x] Create, change and delete budgets in a dialog (a bottom sheet on phones) with a live preview of the meter; delete can be undone; adding or changing a transaction updates the budgets at once
- [x] Recurring bills and installments: what is still to pay this month (late months first, marked with an icon and text), what is paid, and each installment's progress and what is left; months are paid in order, so a missed month stays late until it is paid
- [x] Mark a bill as paid, with an amount that can differ from the bill's (an electricity bill changes every month): the payment is an expense transaction linked to that month, so it counts in the budgets and charts, and deleting it makes the month unpaid again; both can be undone
- [x] Create, change and delete bills in a dialog; undoing a delete brings back the same bill with its late months and payments
- [x] Manage categories in Settings: add one with a name, a type and one of 20 icons, rename it or change its icon (the new name shows everywhere without a reload), and delete it; a category still in use asks where its transactions and bills should go and moves them in one database transaction, and the last category of a type cannot be deleted
- [x] 1,350 tests with Jest, React Testing Library and jest-axe
- [x] Performance audit with Lighthouse: budgets for every page, checked on every pull request for the public pages; the charts' code loads only on the dashboard (see [Performance](#performance))
- [x] Accessibility audit (WCAG 2.2 AA): axe on every page and dialog, keyboard, reflow, high contrast; the issues found are fixed (see [Accessibility and security](#accessibility-and-security))
- [x] Content Security Policy and security headers on every response, and a cross-browser check in Chrome, Edge and Firefox
- [x] Toasts from the keyboard: F8 moves focus to a toast's action (Urungkan, Coba lagi) or to Tutup, Esc inside the toast closes it, and focus goes back to where it was; when deleting a transaction fails, focus goes to the row that comes back, or stays on the row in its place if it had already moved there

What v0.2 contains:

- [x] Postgres on Neon with Drizzle ORM: schema, migrations, and a demo account with about three months of transactions
- [x] Sign-in with Better Auth: a one-click demo account, plus Google and GitHub when their keys are set; signed-out visitors are sent to `/login`
- [x] REST API for transactions and categories, validated with the same Zod schemas as the forms; every query is scoped to the signed-in user
- [x] Transactions page: a sortable, paged table on desktop and a list grouped by day with "Muat lebih banyak" on phones, with totals for the current filters
- [x] Search, period, category and type filters, order and page kept in the URL, so a filtered list can be bookmarked and shared
- [x] Add, edit and delete without waiting for the server (optimistic updates with rollback), and undo for a delete
- [x] One form (React Hook Form + Zod) in a dialog on desktop and on its own page on phones, with errors under each field and focus on the first one
- [x] 498 tests with Jest, React Testing Library and jest-axe; database tests run on PGlite (real Postgres in memory)

What v0.1 contains:

- [x] TypeScript strict (with `noUncheckedIndexedAccess`), ESLint, Prettier, Husky + lint-staged, commitlint
- [x] GitHub Actions CI on every PR (lint, typecheck, test, format, build) and Vercel preview deploys
- [x] Accessible base components: Button, Input, Select, Card, Dialog (native `<dialog>`), Toast, Segmented control
- [x] 60 component tests with Jest, React Testing Library and jest-axe
- [x] Mobile-first app shell: sidebar on desktop, bottom nav with an add button on mobile, skip link
- [x] Light, dark and system theme with no flash on reload, stored in `localStorage` so pages stay static
- [x] Statically rendered landing page

## Tech stack

**In use:** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4, Lucide icons, Neon Postgres + Drizzle ORM, Better Auth, Zod, React Hook Form, TanStack Query, Redux Toolkit, Recharts, Jest + React Testing Library + jest-axe, PGlite (Postgres in tests), Cypress + cypress-axe, Lighthouse CI, GitHub Actions, Vercel.

**Coming in later releases:** Docker.

## Getting started

Requirements: Node.js 24 (see [.nvmrc](.nvmrc)) and npm.

```bash
npm ci
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The landing page runs without any setup; the signed-in pages need the database and auth below.

`npm ci` also downloads the Cypress app, which only the end-to-end tests use. Set the environment variable `CYPRESS_INSTALL_BINARY=0` before it to skip that.

### Database

The app uses Postgres on [Neon](https://neon.com) through Drizzle ORM. To work on database code:

1. Create a Neon project and a `dev` branch for local work.
2. Add both connection strings of that branch to `.env.local` (ignored by Git):

   ```bash
   DATABASE_URL=postgresql://...-pooler...        # pooled, used by the app
   DATABASE_URL_UNPOOLED=postgresql://...         # direct, used by migrations
   ```

3. Apply the migrations and load the demo account (about six months of transactions up to today):

   ```bash
   npm run db:migrate
   npm run db:seed
   ```

`db:seed` only resets the demo account, so it is safe to run again.

### Auth

Sign-in uses [Better Auth](https://www.better-auth.com) with Google, GitHub and a demo account. Add these to `.env.local` too:

```bash
BETTER_AUTH_SECRET=...                 # openssl rand -base64 32
BETTER_AUTH_URL=http://localhost:3000
GOOGLE_CLIENT_ID=...                   # optional, see below
GOOGLE_CLIENT_SECRET=...
GITHUB_CLIENT_ID=...                   # optional, see below
GITHUB_CLIENT_SECRET=...
```

The demo sign-in ("Masuk dengan akun demo") needs only the database and the secret. Each one resets the demo data. Google and GitHub are offered only when their keys are set:

- **GitHub:** Settings › Developer settings › OAuth Apps › New. Homepage `http://localhost:3000`, callback `http://localhost:3000/api/auth/callback/github`.
- **Google:** in Google Cloud Console, set up the OAuth consent screen (External, scopes `openid`, `email`, `profile`; add yourself as a test user), then create an OAuth client ID of type Web application with origin `http://localhost:3000` and redirect URI `http://localhost:3000/api/auth/callback/google`.

Both the server and the login page read this list from [lib/auth-providers.ts](lib/auth-providers.ts), so `/login` shows a button only for a provider the server accepts. The login page is static and reads the keys during `next build`: after adding or removing keys, build again (on Vercel, redeploy).

`proxy.ts` sends signed-out visitors from the app pages to `/login`. It only checks that a session cookie exists; the server checks the session itself in `lib/session.ts`.

## API

REST Route Handlers under `/api`, used by the app itself. Requests and responses are checked with the Zod schemas in [schemas/](schemas/), and the forms use the same schemas. Every endpoint needs a session cookie and only sees the signed-in user's data.

| Method | Path | Body | Answer |
|---|---|---|---|
| `GET` | `/api/transactions?q=&type=&category=&from=&to=&sort=&order=&page=&pageSize=` | | `200 { data, page, pageSize, total }`; all parameters optional (see below) |
| `GET` | `/api/transactions/summary?q=&type=&category=&from=&to=` | | `200 { income: { total, count }, expense: { total, count }, balance }` for the same filters |
| `POST` | `/api/transactions` | `{ type, categoryId, amount, date, note? }` | `201` with the transaction and a `Location` header |
| `GET` | `/api/transactions/{id}` | | `200` with the transaction |
| `PATCH` | `/api/transactions/{id}` | any of the fields above | `200` with the updated transaction |
| `DELETE` | `/api/transactions/{id}` | | `204` |
| `GET` | `/api/transactions/trend?from=YYYY-MM&to=YYYY-MM` | | `200 [{ month, income, expense }]`, one row per month (a month without transactions is 0), at most 24 months |
| `GET` | `/api/transactions/by-category?type=&from=&to=` | | `200 [{ category, total, count }]` for one type, largest first |
| `GET` | `/api/categories` | | `200` with the user's categories (`id`, `name`, `type`, `icon`, `isDefault`), expenses first |
| `POST` | `/api/categories` | `{ name, type, icon }` | `201` with the category; `409` when its type already has the name |
| `PATCH` | `/api/categories/{id}` | `{ name?, icon? }` | `200` with the updated category |
| `GET` | `/api/categories/{id}/usage` | | `200 { transactions, bills, budget, lastOfType }`: what deleting it would touch |
| `DELETE` | `/api/categories/{id}?moveTo={id}` | | `200 { moved: { transactions, bills }, to }`; `409` when it is used and `moveTo` is missing, or it is the last of its type |
| `GET` | `/api/budgets?month=YYYY-MM` | | `200 [{ id, category, amount, spent, count }]`: each budget with its category's expenses in that month, by category name |
| `POST` | `/api/budgets` | `{ categoryId, amount }` | `201` with the budget; `409` when the category already has one |
| `PATCH` | `/api/budgets/{id}` | `{ amount }` | `200` with the updated budget |
| `DELETE` | `/api/budgets/{id}` | | `204` |
| `GET` | `/api/bills?date=YYYY-MM-DD` | | `200` with each bill and its schedule on that date (`paidCount`, `next` month to pay, `overdueCount`, `thisMonth` with its payment), earliest due first |
| `POST` | `/api/bills` | `{ kind, name, categoryId, amount, dueDay, totalInstallments?, paidBefore? }` | `201` with the bill and its schedule |
| `PATCH` | `/api/bills/{id}` | any field above but `kind` | `200` with the bill and its schedule |
| `DELETE` | `/api/bills/{id}` | | `200` with a snapshot of the bill and its payments, for undo |
| `POST` | `/api/bills/restore` | the snapshot from `DELETE` | `201` with the same bill again; `409` when it is back already |
| `POST` | `/api/bills/{id}/payments` | `{ period, date, amount }` | `201` with the expense transaction; `409` when `period` is not the oldest unpaid month or the installment is paid off |

- List and summary parameters: `q` searches the note and the category name (case-insensitive, up to 100 characters); `type`; `category` (a category id); `from` and `to` (`YYYY-MM-DD`, both included, `from` ≤ `to`); `sort` is `date` (default) or `amount`, `order` is `desc` (default) or `asc`; `page` from 1, `pageSize` 1–100 (default 20). Ties are broken by date, entry time and id, so pages never overlap.
- `type` is `income` or `expense`; `amount` is whole rupiah (integer, 1 to 1,000,000,000,000); `date` is `YYYY-MM-DD`; `note` is up to 200 characters (blank or `null` clears it). The category must be one of the user's own, of the same type.
- Unknown fields such as `userId` are refused: the user always comes from the session.
- Bodies must be sent as `application/json` (otherwise `415`).
- A category's type is fixed once it exists; only its name (1–30 characters, unique within its type whatever the letter case) and its icon (one of the 20 in [schemas/category-icons.ts](schemas/category-icons.ts)) can change. Deleting a category also deletes its budget. A category used by transactions or bills needs `moveTo`, another of the user's categories of the same type: they move there in the same database transaction as the delete. A type always keeps at least one category, so its last one cannot be deleted.
- A budget is a fixed monthly limit: it holds every month until it is changed or deleted, and is removed with its category. Only expense categories of the user can have one, one budget per category; a new category means a new budget, so `PATCH` changes the amount only.
- A bill is `monthly` or an `installment` (`totalInstallments` 2–120, `paidBefore` = installments paid before it was added here, fewer than the total), due every month on `dueDay` (1–31; in a shorter month on its last day), in one of the user's expense categories. Its first month is the next due date from today (Jakarta time). Months are paid in order: a payment is an expense transaction linked to the bill and its month (`bill: { id, period, name }` on the transaction, `null` otherwise), one per month; deleting that transaction makes the month unpaid again, and deleting the bill keeps its transactions without the link.
- A transaction, category, budget or bill of another user answers `404`, the same as one that does not exist.

Errors share one shape. Messages are in Indonesian because the UI shows them:

```json
{
  "error": {
    "code": "validation_error",
    "message": "Data tidak valid",
    "fieldErrors": { "amount": ["Nominal harus lebih dari 0"] },
    "formErrors": ["Field tidak dikenal: userId"]
  }
}
```

| `code` | Status |
|---|---|
| `unauthorized` | 401 |
| `not_found` | 404 |
| `invalid_json`, `validation_error` | 400 |
| `unsupported_media_type` | 415 |
| `conflict` | 409 |

Trying it locally with the demo account (the sign-in resets the demo data):

```bash
curl -c cookies.txt -X POST http://localhost:3000/api/auth/sign-in/demo \
  -H "Content-Type: application/json" -H "Origin: http://localhost:3000" -d '{}'
curl -b cookies.txt "http://localhost:3000/api/transactions?pageSize=5"
```

### Client state

Data from the API is server state and lives in TanStack Query: hooks in `features/<name>/api/` call `apiFetch` (`lib/api/client.ts`), which turns error answers into `ApiError`. Redux Toolkit holds client UI state only: the toast (`useToast()`) and which transaction dialog is open on desktop; `app/providers.tsx` creates one store and one QueryClient per mount. A failed refetch while data is on screen shows a toast; a 401 sends the user back to sign in. Signing out opens the landing page with a full page load, because Next.js keeps visited pages hidden in the DOM and those still hold the user's name and email.

Adding, editing and deleting transactions is optimistic: the list changes at once, goes back if the server refuses (with a toast and, for network errors, Coba lagi), and refetches when done. Deleting can be undone from its toast. The form (React Hook Form) validates with the same Zod schema as the API. On desktop it opens in a dialog from any page; on phones it is a page (`/transactions/new`, `/transactions/[id]/edit`).

The transactions page keeps its search, filters (period, category, type), order and page in the URL, with the same names as the API, so a filtered list can be bookmarked and shared (`/transactions?q=kopi&type=expense&sort=amount`). Changes use the browser's history API, which Next.js syncs with `useSearchParams`: no server round trip, and Back returns to the previous filters. The search waits until typing stops (300 ms), and a request whose answer is no longer wanted is cancelled through its `AbortSignal`. Desktop pages through a table; phones load more rows with "Muat lebih banyak". Optimistic changes follow each cached list's filters and order, so a new row only appears in lists it belongs to.

The dashboard, the Budget page, the Bills page and the category list in Settings are Server Components that run the same queries as the API on the server and hand the results to the query cache (`HydrationBoundary`), each part behind its own `<Suspense>` with a skeleton of the same height. Budget, bill and category changes are not optimistic: the forms are short and rarely used, so Simpan (or Tandai dibayar) waits for the server, and a refused field is shown under that field. A renamed or deleted category refetches the transactions, budgets and bills too, since they show its name and icon. A budget's usage and a bill's payments come from transactions, so every transaction change also refetches the budgets and the bills. Undoing the delete of a bill's payment pays that month again through the bill, so the link comes back.

## Tests

1,474 tests in 133 files run with Jest, React Testing Library and jest-axe. Component tests work through what a user sees and does (roles, labels, keyboard, focus), and any `console.error` fails the test that caused it. Database code runs on PGlite, a real Postgres in memory, with the same migrations as the live database.

CI runs them with coverage and fails when it drops below the limits in [jest.config.mjs](jest.config.mjs). The six files with the rules for money, dates, budgets and bills each have their own limit, so a lost test there cannot hide behind the total:

| Limit (and measured on 1 Jan 2027) | Statements | Branches | Functions | Lines |
|---|---|---|---|---|
| Six core rule files, each | 100% | 69–100% | 100% | 100% |
| All other app code together | 92% (92.5%) | 94% (94.3%) | 95% (95.9%) | 92% (93.0%) |

The branches the core files miss are fallbacks that only satisfy TypeScript's index checks. Of the statements no test reaches, about five in six are in pages, async Server Components and the sign-in set-up, which these tests do not load; the end-to-end tests below go through the main flows there.

### End-to-end tests

Cypress runs the main flows in Chrome against the production build, with a real server and a real Postgres. Five specs in [cypress/e2e/](cypress/e2e/):

| Spec | What it checks |
|---|---|
| `demo` | The demo account opens from the landing page, every page in the navigation loads, and axe finds no violations |
| `transactions` | Adding, deleting and restoring a transaction changes the dashboard's totals and latest transactions each time |
| `session` | Signing in returns to the page asked for, signing out leaves the user's email nowhere in the page, and a lost session leads to the sign-in page |
| `phone-search` | On a phone, a search is kept after going back from a transaction, saving it or deleting it |
| `category-race` | Five equal requests at the same moment add a category once, and delete it once |

Any `console.error` in the browser fails the test, and nothing is retried, so a test that fails now and then is not hidden. Each spec was also seen to fail with app code it guards broken on purpose.

```bash
npm run build
npm run e2e   # needs the database and auth set up, and resets the demo data
```

On every pull request, CI runs them in a job of their own on an empty Postgres. Two limits:

- Cypress removes the Content Security Policy from the pages it opens, so these tests do not check it. Lighthouse does, for the public pages in CI.
- `category-race` depends on requests that overlap. It was seen to catch a missing guard against Neon; in CI the database is on the same machine and answers much faster, so there it may miss one.

## Performance

Lighthouse runs against the production build with its mobile preset (an emulated phone on a slow 4G connection with a 4× slower CPU, simulated). The budgets live in [lighthouserc.cjs](lighthouserc.cjs): Performance ≥ 90, Accessibility ≥ 95, Best Practices ≥ 90, SEO ≥ 95, Largest Contentful Paint ≤ 2.5 s, Cumulative Layout Shift ≤ 0.1, and Total Blocking Time ≤ 200 ms as the lab stand-in for Interaction to Next Paint.

```bash
npm run build
npm run lighthouse       # / and /login
npm run lighthouse:app   # the signed-in pages: needs the database, resets the demo data
```

[scripts/lighthouse.ts](scripts/lighthouse.ts) starts `next start` on port 3100 (and refuses to run when something already answers there, so it never measures an old build), signs in as the demo user for the signed-in pages, runs three passes per page and checks the median. It fails when a page ended on another URL, for example `/login` because the session was missing, so a redirect can never pass as a good score. Reports are written to `.lighthouseci/`.

On every pull request, CI runs the public pages against the same budgets and uploads the reports as the `lighthouse-reports` artifact. The signed-in pages need a database and the demo account, which the Lighthouse job does not have, so they are measured locally.

### Results

4 Dec 2026, median of three runs, local `next start` with the Neon dev database:

| Page | Performance | LCP | TBT | CLS | Accessibility | Best Practices | SEO |
|---|---|---|---|---|---|---|---|
| `/` | 99 | 0.8 s | 115 ms | 0 | 100 | 100 | 100 |
| `/login` | 99 | 0.8 s | 122 ms | 0 | 100 | 100 | 100 |
| `/dashboard` | 70 | 4.5 s | 569 ms | 0 | 100 | 100 | 100 |
| `/transactions` | 89 | 0.9 s | 439 ms | 0 | 100 | 100 | 100 |
| `/budgets` | 86 | 3.6 s | 238 ms | 0 | 100 | 100 | 100 |
| `/bills` | 86 | 3.7 s | 235 ms | 0 | 100 | 100 | 100 |

The goal was 90 on every page. The public pages reach it; the signed-in pages do not yet (`/transactions` is close: with the current code its median moved between 88 and 93 across the measurement rounds). The reasons were measured before anything was changed:

- **Streamed summaries and LCP** (`/budgets`, `/bills`, `/dashboard`). These pages send a static shell first and stream each data section into it behind `<Suspense>`. React 19 does not show a finished section at once: a section that arrives after the shell's first paint waits until 300 ms after that paint, so that several sections appear together instead of one by one. The largest text on these pages is an amount in such a section. It is already in the HTML, but it appears after that wait, and Lighthouse's simulation then counts all the script work before it, which gives 3.6–4.5 s. In a real load slowed down the same way (Lighthouse's `devtools` throttling), LCP on these pages is 1.9–2.3 s, 50–420 ms later than `/transactions` (1.8 s), whose largest text is in the shell. Making a shell text bigger would only change which element is measured, not what the user sees, so the pages stay as they are and the gap is stated here.
- **Total Blocking Time** (every signed-in page). Most of it is React rendering and hydrating the page, not one library: Zod and React Hook Form together are about 100 ms of it. Two changes were built and measured in alternating runs (at least six per page), each against a rule written before measuring: loading the desktop transaction dialogs only when they open, and drawing the category chart only when it scrolls into view. The first raised blocking time on every signed-in page. The second lowered it on `/dashboard` (median of nine runs 652 → 523 ms) but raised it on `/bills` and `/transactions`. Neither was kept.
- `/dashboard` has both, plus the charts.

The measurements, the rules and the rejected changes are in [the performance plan](docs/plans/2026-11-20-performance.md) (in Indonesian).

### What is in place

- **Charts load on demand.** Recharts (about 125 kB gzipped, the largest dependency after Next.js) loads through `next/dynamic`. Before, the Dashboard link's prefetch made every signed-in page download it; now only `/dashboard` does, and the other signed-in pages transfer about 110 kB less JavaScript (for example about 404 → 294 kB on `/budgets`). Each chart card keeps its height while the code loads, so nothing shifts (CLS was 0 in every run).
- **Fonts and images.** Geist is loaded with `next/font`, so it is self-hosted from the build and causes no layout shift. The app has no raster images (the landing page's preview is HTML), so `next/image` has nothing to optimise.
- **Caching.** Files under `/_next/static` are served with `public, max-age=31536000, immutable`, and the landing page is fully static. The signed-in pages use Partial Prerendering: the shell is prerendered and the user's data is streamed on each request, with `private, no-store`. There is no `revalidate` or `"use cache"` for user data, because it belongs to one user and changes with every edit; in the browser TanStack Query keeps it for 30 s (categories for 5 minutes), and every change refetches what it touches. The API sends no public cache headers, so no shared cache keeps one user's data.
- **Bundle size** can be checked with `npx next analyze` (the treemap of each route's JavaScript).

## Accessibility and security

### Accessibility

The target is WCAG 2.2 AA. Checked in December 2026 on a production build:

- **Automated.** 39 component test files run jest-axe. In the browser, axe-core ran on every page (landing, sign-in, dashboard, transactions, the add and edit pages, budgets, bills, settings, the 404 page) at 390, 1024 and 1440 px in light and dark, both signed in and signed out, and with each of the 11 dialogs open: 138 combinations, 0 violations. Text axe could not judge (amounts, chart axes) was measured by hand: at least 5.3:1 in light and 6.5:1 in dark. Category management came after the audit and got the same check: Settings with its category list and its three dialogs (add, edit, delete) at the same widths and schemes, 24 combinations, 0 violations; the one paragraph axe could not judge (in the delete dialog) measures 6.1:1 in light and 7.5:1 in dark. On every pull request, Cypress runs axe again on the landing and sign-in pages and the five pages in the navigation, at 390 and 1440 px in light.
- **Keyboard.** Walked with Tab through the dashboard, transactions, budgets and bills at 390 and 1440 px and settings at 390 px: the order follows the visual order, every stop has a visible ring, and none ends up under the bottom nav. The skip link jumps to the content, Esc closes each dialog and returns focus to the button that opened it, and chart bars are reached with the arrow keys.
- **Reflow and preferences.** No horizontal scrolling at 320 px or at 200% zoom; animations stop with `prefers-reduced-motion`; with forced colours (Windows high contrast) meters, buttons, selected options, dialogs and toasts keep a visible outline (checked by emulation in Chrome).

Fixed during the audit:

- The 404 page was Next.js's English default, without a `main` landmark or a way back; it is now an Indonesian page with links to the home page and the dashboard.
- Recharts put eight unnamed tab stops into the dashboard charts; fixed by its 3.11.3 release.
- In high contrast, meters, legend swatches, filled buttons and the active nav item disappeared, because they were made of a background colour alone.
- After a delete, focus fell back to the top of the page, and the "Urungkan" toast closed after 4 seconds, often before a keyboard or screen reader user could reach it. Focus now moves to the item in the deleted one's place, and a toast with an action stays until it is closed or replaced (toasts without an action still close after 4 seconds).
- The toast sits at the end of the page, so from the transactions list "Urungkan" was 45 presses of Tab away. F8 now moves focus to the toast's action (shown as a small hint beside it on wider screens, and named with `aria-keyshortcuts`), Esc inside the toast closes it, and focus goes back to where it was. The focus ring inside the toast was the brand green on the toast's dark fill, 2.85:1 in light and 1.81:1 in dark (3:1 is needed); it now uses the toast's text colour, 16.5:1 and 15.7:1. Checked with real key presses in Chrome 158 on the transactions, budget and bills pages at 390, 1024 and 1440 px in light and dark (also the "Coba lagi" toast after a failed delete, at 1440 and 1024 px), in Edge 158 at 1440 px light (transactions) and 390 px dark (all three pages), and with emulated forced colors at 1440 px light.

Fixed since v0.3, with tests: after "Urungkan" brought back a deleted transaction or took back a bill's payment, focus could fall back to the top of the page, because the control that held it was gone. It now moves to the restored row, or to the bill's Bayar button. Paying off an installment with a late month lost the focus in the same way; it now moves to the installment's name.

Not checked yet: a screen reader (NVDA), Windows high contrast itself (only emulated), Safari, and real phones.

### Browsers

The main flows (sign in, dashboard and chart tables, add, edit, filter, delete and undo a transaction, change a budget, pay a bill and undo, sign out) ran automatically in Chrome 158 and Edge 158 at 390 and 1440 px in light and dark: every step passed, with no CSP violations and no console errors, and screenshots of both browsers matched apart from the native date picker icon and the demo data (which is random on each reset). This run found one bug, now fixed: a filter changed in the same moment as the search landed in the URL dropped the search. Firefox was checked by hand with the same flows. Its responsive design mode with touch simulation does not open the date picker, which the same page does in a normal window, and draws the native `<select>` list as a desktop popup; real phones show their own pickers. Safari has not been checked (no access on Windows).

### Security headers

Every response carries these headers, set in [lib/security-headers.ts](lib/security-headers.ts) and applied by `headers()` in [next.config.ts](next.config.ts), which also drops `X-Powered-By`:

| Header | Value |
|---|---|
| `Content-Security-Policy` | `default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'` (plus `'unsafe-eval'` in development, which React uses for debugging) |
| `X-Content-Type-Options` | `nosniff` |
| `Referrer-Policy` | `strict-origin-when-cross-origin` (transaction filters in the URL stay on this site) |
| `Permissions-Policy` | `camera=(), microphone=(), geolocation=()` |
| `X-Frame-Options` | `DENY` |
| `Cross-Origin-Opener-Policy` | `same-origin` |

`Strict-Transport-Security` comes from Vercel. Zod is set to `jitless`, so it never tries `eval` (which the policy blocks). The Lighthouse check in CI fails a pull request on any console error, which includes a CSP violation on the public pages.

**Why the policy allows inline scripts.** Next.js and React put inline scripts in the HTML (the page data, the Suspense reveal, the theme script that prevents a flash on load). Allowing only those would take a nonce, and a nonce must be new on every request. Both options were built and measured before choosing. With a nonce, every page is rendered per request: the landing page is no longer a static file, the signed-in pages lose their prerendered shell, and moving between pages was 110–160 ms slower in a throttled local test. Subresource integrity cannot hash inline scripts at all. So the policy is static and allows inline scripts: it still limits where scripts, styles, images, connections, forms and frames may come from, but it would not stop an injected inline script. The app renders no HTML from users (React escapes all text), which keeps that risk small. The measurements are in [the audit plan](docs/plans/2026-11-21-a11y-security-audit.md) (in Indonesian).

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start the dev server |
| `npm run build` | Production build |
| `npm run lint` | ESLint |
| `npm run typecheck` | Generate route types, then `tsc --noEmit` for the app and for `cypress/` |
| `npm test` | Jest (`npm run test:watch` for watch mode); database tests run on PGlite, so no database is needed |
| `npm run test:coverage` | All tests with coverage; fails below the limits in `jest.config.mjs` (also runs in CI) |
| `npm run e2e` | Cypress end-to-end tests in Chrome (after `npm run build`; needs the database and resets the demo data; also runs in CI) |
| `npm run format` / `npm run format:check` | Prettier |
| `npm run lighthouse` | Lighthouse on `/` and `/login` against the budgets (after `npm run build`; also runs in CI) |
| `npm run lighthouse:app` | Lighthouse on the signed-in pages (after `npm run build`; needs the database and resets the demo data) |
| `npm run db:generate` | Create a migration in `db/migrations/` from changes in `db/schema.ts` |
| `npm run db:migrate` | Apply pending migrations |
| `npm run db:seed` | Reset the demo account with fresh demo data |
| `npm run db:studio` | Browse the database in Drizzle Studio |

## Project structure

```
app/            routes and layouts; app/(app)/ holds the signed-in pages, app/api/ the API
components/     shared UI: ui/ (base components), app-shell/, theme/, brand/, landing/
features/       feature code per domain (auth, transactions, categories, budgets, bills, dashboard)
lib/            helpers, auth config, api/ (JSON responses and the browser client), store/ (Redux),
                query-client.ts, money.ts, date.ts
schemas/        Zod schemas shared by the API and the forms
test/           test helpers (renderWithProviders)
cypress/        end-to-end tests: e2e/ (the specs), support/ (sign-in, axe, console errors)
scripts/        the Lighthouse and end-to-end runners, which start the production server
                themselves; Lighthouse budgets in lighthouserc.cjs
proxy.ts        redirects signed-out visitors to /login
db/             Drizzle schema, migrations, demo seed, testing/ (PGlite for tests)
docs/           scope, plans, wireframes, design tokens, learning notes
```

## Documentation

Project documents are written in Indonesian.

- [docs/mvp-scope.md](docs/mvp-scope.md): MVP scope and product decisions
- [DESIGN.md](DESIGN.md): design system (colors, type, spacing, components, dark mode)
- [CONTRIBUTING.md](CONTRIBUTING.md): Git Flow, commit rules, PR and release process
- [docs/plans/](docs/plans/): the plan for each day's task, with progress
- [docs/wireframe/mvp-v1/](docs/wireframe/mvp-v1/): wireframes for mobile and desktop
