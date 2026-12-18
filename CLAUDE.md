@AGENTS.md

# WACRM Project Instructions

## Tech Stack
- **Framework:** Next.js `16.2.6` (App Router, Turbopack), React `19.2.4`, TypeScript `6.x`
- **Styling & UI:** Tailwind CSS v4, shadcn/base-ui primitives, Lucide icons
- **Backend & DB:** Next.js Route Handlers (`src/app/api/`) + Supabase Postgres (`supabase/migrations/001`–`053`) + Vercel Schedules (`vercel.json`)
- **Testing:** Vitest (`vitest.config.ts`, `src/**/*.test.{ts,tsx}`, 109 test files / 774 tests); no Playwright E2E suite yet

## Commands
- Dev: `npm run dev` (on Windows PowerShell 5.1, prefer `npm.cmd`)
- Typecheck: `npm run typecheck` (`tsc --noEmit`)
- Lint: `npm run lint` (`eslint`)
- Tests: `npm test` (`vitest run`)
- Build: `npm run build` (`next build` — requires `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `ENCRYPTION_KEY`, `META_APP_SECRET`)

## Project Structure
- `src/app/(dashboard)/` — Authenticated workspace pages (`inbox`, `contacts`, `pipelines`, `broadcasts`, `automations`, `flows`, `agents`, `calls`, `partner`, `admin`, `settings`, `products`, `inventory`, `orders`, `campaigns`, `approvals`)
- `src/app/api/` — REST API routes, Meta/Instagram/Messenger/Voice/Payment/Store webhooks, `/api/health`, `/api/meta/health`, `/api/gst/lookup`, `/api/account/gst`, `/api/account/leave`, `/api/inventory/transfer`, `/api/demo/seed`, and 15-min cron endpoints (`/api/*/cron`)
- `src/lib/` — Domain business logic (`auth/account.ts`, `auth/redirect.ts`, `gst/`, `contacts/preserve-name.ts`, `contacts/country-and-source.ts`, `whatsapp/`, `storage/signed-url.ts`, `webhooks/ssrf.ts`, `flows/`, `automations/`, `partners/`, `voice/`, `billing/`)
- `src/components/` — UI components grouped by domain (`auth/`, `inbox/`, `settings/`, `flows/`, `dashboard/`, `layout/`)
- `supabase/migrations/` — Sequential SQL schema & RLS migrations (`001`–`053`)
- `.tours/` — CodeTour walkthroughs (start with `.tours/new-joiner-wacrm-overview.tour`)

## Conventions
- **Auth & Multi-Tenancy:** Protected routes are listed in `src/middleware.ts`. Server handlers resolve tenant context via `getCurrentAccount()` / `requireRole()` in `src/lib/auth/account.ts` and format errors via `toErrorResponse(err)`. Superadmin APIs enforce `isPlatformAdmin(user.email)`.
- **Security:** Never trust client `accountId` on user routes; verify provider secrets/signatures on public webhooks and fail closed when encrypted secrets fail to decrypt.
- **Git & Quality:** Branch `orante`, Conventional Commits (`feat:` / `fix:`). Avoid `setState` synchronously inside `useEffect` bodies (`react-hooks/set-state-in-effect`).
