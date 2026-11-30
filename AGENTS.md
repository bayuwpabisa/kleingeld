<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Project: Kleingeld

Personal-finance web app (transactions, budget per category, recurring bills and installments, dashboard). Built as a portfolio project for Frontend React/Next.js roles, so code quality, tests, and clarity matter more than feature count.

Current scope: **v1.0 only**. Do not add v2/v3 things (monorepo, React Native, micro frontend, NestJS, GraphQL) unless explicitly asked.

## Stack (v1)

- Next.js App Router, TypeScript (strict), Tailwind CSS
- Server state: TanStack Query. Client/UI state: Redux Toolkit
- Forms: React Hook Form + Zod (`@hookform/resolvers`)
- Auth: Better Auth (Google, GitHub, plus a demo account)
- Database: Postgres on Neon, via Drizzle ORM
- Tests: Jest + React Testing Library (unit/component), Cypress (e2e)
- CI/CD: GitHub Actions, Docker, deploy to Vercel

## Commands

Package manager: npm.

- `npm run dev` — start dev server
- `npm run build` — production build
- `npm run lint` — ESLint
- `npm run typecheck` — `next typegen && tsc --noEmit` (route types are generated first, so a fresh clone checks them too)
- CI: `.github/workflows/ci.yml` runs lint, typecheck, test, format:check and build on every PR to `develop`/`main`; Vercel builds a preview for every non-`main` branch
- `npm run format` / `npm run format:check` — Prettier (Markdown and `docs/` are ignored)
- `npm test` / `npm run test:watch` — Jest + React Testing Library + jest-axe (jsdom). Test files sit next to their code as `*.test.ts(x)`; `jest.setup.ts` adds the jest-dom and axe matchers and a `<dialog>` stub, and **fails any test that logs `console.error`** (act() and prop warnings included); a test that expects an error mocks `console.error` itself with `jest.spyOn(...).mockImplementation`. Prove a regression test with a mutation check: undo the fix it guards, see it fail, restore. Use `toStrictEqual` (not `toHaveBeenCalledWith`) when a key set to `undefined` matters. Database tests use PGlite (`db/testing/test-db.ts`, real Postgres in memory, same migrations) in files marked `@jest-environment node`; pass `TEST_DB_TIMEOUT` as the timeout of the hook or test that calls `createTestDb` (starting PGlite takes 7–12 s while the full suite runs, and slows the other files: `jest.setup.ts` gives `findBy`/`waitFor` 5 s instead of 1 s for that reason); that is why `npm test` runs Jest with `--experimental-vm-modules`. Route handler tests mock `@/lib/session` and the data access
- `npx cypress run` — e2e (add when Cypress is set up)
- Database: `npm run db:generate` (migration from `db/schema.ts` into `db/migrations/`), `npm run db:migrate`, `npm run db:seed` (resets the demo account), `npm run db:studio`. Env: `DATABASE_URL` (pooled, app) and `DATABASE_URL_UNPOOLED` (direct, migrations) in `.env.local`; scripts outside Next load it via `db/load-env.ts`

Before saying a task is done: run lint, type-check (`npm run typecheck`), and the relevant tests.

Git hooks (Husky): pre-commit runs lint-staged (ESLint `--fix --max-warnings=0` + Prettier on staged files); commit-msg runs commitlint (Conventional Commits). Do not bypass them with `--no-verify`.

## Structure

Adjust this to match the real layout as it grows.

- `app/` — routes, layouts, route handlers (`app/api/...`). `app/page.tsx` is the static landing page; signed-in pages live in the route group `app/(app)/` (English paths: `/dashboard`, `/transactions`, `/budgets`, `/bills`, `/settings`), which wraps them in the app shell
- `components/` — reusable UI components: `ui/` (base components, plus `Money`, `AmountInput`, `Textarea`, `Skeleton`, `ErrorState`, `EmptyState`, `CategoryIcon`; `controlClasses(invalid, "single" | "multi")`), `app-shell/` (sidebar, bottom nav, mobile header, page header), `summary-item.tsx` (labelled amount of a summary card), `theme/` (`ThemeProvider`, `useTheme`, `ThemePicker`), `brand/`, `landing/`
- `features/<name>/` — feature code (auth, transactions, budgets, bills, dashboard): components, hooks, queries; `server/` holds server-only data access (e.g. `features/transactions/server/transactions-repo.ts`: Drizzle queries that take `db` and the user id and scope every query to that user). Layout, import rules and safe-indexing patterns (`noUncheckedIndexedAccess` is on) are in `features/README.md`
- `lib/` — helpers, auth config (`auth.ts` server, `auth-client.ts` client, `session.ts` = `getSession`, `getCurrentUser` (null when signed out, for route handlers → 401) and `requireUser` (redirects, for pages); the only server-side session reads), `api/http.ts` (server: JSON error shape, `readJson` with Content-Type check), `api/client.ts` (browser: `apiFetch`, `ApiError`), `query-client.ts` (`makeQueryClient`: retry only network/5xx, refetch-failure toast, 401 → `/login`), `store/` (Redux Toolkit: `makeStore`, typed hooks, `toast-slice.ts`; callbacks live in the thunk extra, never in state; `transaction-editor-slice.ts`: which desktop dialog is open, ids only), `money.ts`, `date.ts` (`todayInJakarta`, `formatDate`, `shortDate`, `dateGroupLabel`, `addMonths`, `dayInMonth`), `auth-providers.ts` (which OAuth providers have keys; used by `auth.ts` and `/login`), `use-reset-on-hide.ts` (see below), `prefetch-client.ts` (`prefetchQueryClient(label)`: the server-side QueryClient for a page's prefetch)
- Hidden pages keep their state: with `cacheComponents`, Next hides a page it leaves (React `<Activity>`) instead of unmounting it, so `useState` survives navigation. State that must not come back (a button busy "until the next page", a one-off confirm dialog, a form already saved) is reset with `useResetOnHide`; test it by rendering inside `<Activity mode="hidden">` then `"visible"`. Drafts and filter panels may stay. Guide: `node_modules/next/dist/docs/01-app/02-guides/preserving-ui-state.md`
- Nav links show a spinner while their page loads: `components/app-shell/nav-link-icon.tsx` (`useLinkStatus`; in Jest `next/link` never reports pending, so mock `useLinkStatus` to test it)
- Transactions UI: `features/transactions/api/` has the optimistic mutations (`use-create/update/delete-transaction.ts`, shared steps in `optimistic.ts`, pure cache updates in `cache.ts`; callbacks sit on `useMutation`, not `mutate()`, so they run after the form unmounts). `TransactionDialogs` (desktop, in `app/(app)/layout.tsx`) and the phone pages share `TransactionForm`. In the form an emptied amount is `NaN`, not `undefined` (React Hook Form shows the default again for `undefined`). `features/categories/` has `GET /api/categories` (repo + `useCategories`)
- Transactions list: the query (`q`, `type`, `category`, `from`, `to`, `sort`, `order`, `page`) lives in the URL with the API's names: `list-query-url.ts` (`parseListQuery` ignores broken values, `toSearchParams` writes only non-defaults) and `use-list-query.ts` (changes via `window.history.pushState`/`replaceState`, which Next syncs with `useSearchParams`; must sit inside `<Suspense>`). Desktop uses `useTransactions` (paged, key `transactionKeys.list`), phones `useInfiniteTransactions` (key `transactionKeys.infinite`, no page); `useMediaQuery` mounts only one. Optimistic cache updates read each list's query back from its key (`listQueryFromKey`) and follow its filters and order (`matchesFilters`, `sortTransactions`), for both list shapes (`updateCachedList`). Summary: `GET /api/transactions/summary` + `summarizeTransactions` (reuse it for the dashboard)
- Routes with a dynamic segment (e.g. `/transactions/[id]/edit`): `useParams`/`usePathname` must sit inside `<Suspense>` (cacheComponents); the app nav already does
- Dashboard (`features/dashboard/`): server data reaches the client through the query cache. `dashboard-queries.ts` (no server or browser imports) holds what both sides ask for (`currentMonthFilters(today)`, `RECENT_QUERY`); `server/prefetch-dashboard.ts` runs the repo queries under `transactionKeys.*` and returns a `DehydratedState`; each `*-section.tsx` Server Component (`requireUser`, then `todayInJakarta`) sits in its own `<Suspense>` in `page.tsx` and wraps the client component in `<HydrationBoundary>`. The client components use the normal hooks with the same keys, so there is no first fetch and the optimistic mutations update the dashboard too. A failed prefetch is left out of the state and the client loads it itself (error state + "Coba lagi"). Skeletons are the same component without data, so they match the loaded height. Charts (Recharts): `monthly-trend.tsx` (`GET /api/transactions/trend`, key `transactionKeys.trend`) and `category-breakdown.tsx` (`GET /api/transactions/by-category`, key `transactionKeys.byCategory`, rows from `rank-categories.ts`); both keys sit under `transactionKeys.all` but outside `lists()`, so every mutation refetches the charts while the optimistic list updates leave them alone. Both cards use `ChartCard` + `ChartTable` (`components/chart-card.tsx`: fixed content height, "Lihat tabel" swaps chart and table in place); the data shaping is pure (`trend-chart-data.ts`, `category-chart-data.ts`). Size a Recharts chart with `className`, never `style`: it parses `style.width: "100%"` as 100 and draws a 100×100 SVG on the server. With `layout="vertical"` Recharts moves between bars with ArrowLeft/ArrowRight, so the category chart forwards ArrowDown/ArrowUp to them. Tailwind v4 emits arbitrary breakpoints (`min-[1440px]:`) before named ones (`lg:`): do not mix the two kinds on one property
- Budgets (`features/budgets/`): one fixed monthly limit per expense category (table `budgets`, unique per user + category, removed with its category); usage = that category's expenses in the month asked (the UI always asks for the current month, from `todayInJakarta` on the server, passed down as `today`). `GET /api/budgets?month=YYYY-MM` → `BudgetStatus[]` (`{ id, category, amount, spent, count }`), `POST` (409 `conflict` on `categoryId` when the category has one, via `conflict(field, message)` in `lib/api/http.ts`), `PATCH /api/budgets/[id]` (the amount only; a new category is a new budget) and `DELETE`. Schemas in `schemas/budget.ts` reuse the transaction fields (`amountField`, `categoryIdField`, `monthField`). Pure rules in `budget-status.ts` (`budgetLevel` in integers, `budgetPercent` floors but ceils when over, `byUrgency`, `attentionMessage`). Key `budgetKeys.month(month)`, shared by `/budgets` and the dashboard card and prefetched by `server/prefetch-budgets.ts` (pattern of the dashboard; both use `prefetchQueryClient` from `lib/prefetch-client.ts`). Budget mutations are **not** optimistic: busy until the server answers, then invalidate `budgetKeys.all`; create/update failures stay in the form (no toast), delete has Urungkan. Spending comes from transactions, so all three transaction mutations call `refetchAfterChange` (`features/transactions/api/optimistic.ts`), which invalidates `transactionKeys.all` **and** `budgetKeys.all`. Dialog state is plain React context (`BudgetEditorProvider` around the page header and the streamed section, reset with `useResetOnHide`), not Redux. Shared pieces: `BudgetUsage`, `budgetCardClasses`, `budgetBorderClasses` (`budget-meter.tsx`), `BudgetCardSkeleton` (`budgets.tsx`), `SummaryItem` (`components/summary-item.tsx`, also the dashboard's month summary). Ids on the dashboard card are prefixed (`budget-dashboard`), because the hidden Budget page keeps its ids in the DOM
- Bills (`features/bills/`): monthly bills and installments (table `bills`, enum `bill_kind`; `totalInstallments`/`paidBefore` only for installments, check constraints carry `is not null` because Postgres passes a check that is NULL). A payment **is** an expense transaction linked by `transactions.billId` + `billPeriod` ("YYYY-MM", unique together; no payments table): deleting that transaction makes the month unpaid again, and `TransactionDto.bill` is `{ id, period, name } | null`. Months run **in order**: the next month to pay is the oldest unpaid one since `firstPeriod` (set by the server from `today`, `firstPeriodFor`), so missed months stay late; `POST /api/bills/[id]/payments` takes only that month (409 `not_next` / `paid_off` on `period`; the unique link is the last guard against two at once). Pure rules in `bill-schedule.ts` (`billSchedule` → `paidCount`, `next`, `overdueCount`, `thisMonth`; due day 29–31 → last day of a shorter month; `dueLabel`, `kindLabel`, `installmentProgress`, `byDueDate`) and `bill-overview.ts` (`billSections`, `billTotals`, `paidNote`, `afterPaymentNote`); month helpers `addMonths`/`dayInMonth` live in `lib/date.ts` because the seed (`db/`) uses them too. API: `GET /api/bills?date=YYYY-MM-DD` → `BillStatus[]`, `POST` → 201 `BillStatus`, `PATCH /api/bills/[id]` (every field but the kind; an installment may not shrink below the months already paid), `DELETE` → 200 `BillSnapshot` (not 204), `POST /api/bills/restore` (the snapshot back: same id and first month, relinks the payments still there; second time 409), `POST /api/bills/[id]/payments` → 201 `TransactionDto`. Schemas in `schemas/bill.ts` (discriminated union on `kind`; Zod 4 runs object `refine` even when a field already failed, so cross-field checks pass `when`). Key `billKeys.list(today)`, shared by `/bills` and the dashboard card, prefetched by `server/prefetch-bills.ts`. Mutations are **not** optimistic (budget pattern); every bill and transaction mutation calls `refetchAfterChange`, which now invalidates `transactionKeys.all`, `budgetKeys.all` **and** `billKeys.all`. Undo of deleting a linked transaction re-pays through `useRestoreBillPayment` (`POST …/payments`, same month, date and amount), not `POST /api/transactions`, so the link comes back. Dialog state: `BillEditorProvider` (`bill-editor.tsx`: form, delete confirm, `paying`, `paid`; reset with `useResetOnHide`); the dashboard card has its own provider and pay dialog. After paying, `useFocusAfterPayment` moves focus one frame after the dialog closes (the page behind a modal `<dialog>` is `inert`) to the bill's name under "Sudah dibayar" (`dibayar-{id}`), its Bayar (`bayar-{id}`) if a late month is left, or on the dashboard the card heading. Shared rows in `bill-row.tsx` (`BillRow`, `DueStatus`, `UnpaidNote`, `PayButton`, `BillRowSkeleton`) and `DateBlock`; ids on the dashboard card are prefixed `bill-dashboard`. Test data: `test/bill-fixtures.ts`
- Cross-feature imports go straight to the file (`@/features/transactions/api/keys`), no `index.ts` barrels (`features/README.md`)
- `app/providers.tsx` — client providers: Redux store + QueryClient (one per mount, via `useState`) + `<Toaster />`. Sign-out and the demo sign-in call `queryClient.clear()` so one user's cached data never reaches the next
- `test/` — test helpers: `renderWithProviders` (fresh store and a no-retry QueryClient per test); mock `apiFetch` from `@/lib/api/client` in component tests. `url-navigation.ts`: `jest.mock("next/navigation", () => jest.requireActual("@/test/url-navigation"))` gives `useSearchParams`/`usePathname` backed by jsdom's URL and history (`setUrl` before rendering). `viewport.ts`: `jest.setup.ts` makes every DOM test desktop-wide (`matchMedia` stub); call `setViewportWidth(PHONE_WIDTH)` for the phone layout. `jest.setup.ts` also stubs `IntersectionObserver` so `next/link` does not update state outside `act()`
- `proxy.ts` — Next 16 middleware: optimistic session-cookie check for the app pages, redirects to `/login?next=`
- `db/` — Drizzle schema, migrations, demo seed; `types.ts` (`AppDb`, works for node-postgres and PGlite), `testing/` (PGlite test database)
- `schemas/` — Zod schemas shared by forms and route handlers (`transaction.ts`: input, update, list query, DTO types; `budget.ts`; `bill.ts`). No database imports, so the browser can use them

## Conventions

- TypeScript strict. No `any`; use `unknown` and narrow it.
- Server Components by default. Add `"use client"` only when the component needs state, effects, or browser APIs.
- All input validation uses Zod. Define a schema once and reuse it for the form and the route handler; derive types with `z.infer`.
- Client-side data fetching goes through TanStack Query. Do not call `fetch` directly inside components.
- Do not put server data in Redux. Redux is for client/UI state only.
- Money is stored as integer minor units (e.g. rupiah as integers), never floats. Format with `Intl.NumberFormat`.
- Every database access goes through Drizzle; no raw SQL unless there is a reason.
- Never read or commit `.env*` files. Secrets only come from environment variables.
- Naming: components in PascalCase, files and folders in kebab-case, hooks start with `use`.
- Accessibility is required: semantic HTML, labels on inputs, keyboard support.

## Working rules

- Keep changes small and focused; one task per commit, with a clear message.
- Write or update tests together with the feature, not after.
- If a requirement is unclear or conflicts with this file, ask before guessing.
- Do not install a new dependency without saying why it is needed.

## Skills

Project skills live in `.claude/skills/` (Next.js dev loop, React, Tailwind, TanStack Query, Zod, Drizzle, Neon, Jest, Cypress, accessibility, Lighthouse). Use the matching skill before working in that area.
