# WACRM Implementation Guide & User Stories

This guide explains **step by step** how to set up, configure, deploy, and launch **WACRM** — followed by easy-to-understand **User Stories** for every role using the platform.

---

## Part 1 — How the Platform Fits Together

```mermaid
flowchart LR
  C["Customers (WhatsApp, Instagram, Messenger, Phone)"] --> W["Webhooks (/api/whatsapp, instagram, messenger, calls)"]
  W --> DB["Supabase Postgres (Multi-Tenant + RLS)"]
  DB --> UI["Next.js Dashboard (/inbox, /calls, /pipelines, /partner, /admin)"]
  UI --> API["Next.js API Routes (/api/*)"]
  API --> DB
  CRON["Vercel 15-Min Schedules (vercel.json)"] --> API
```

---

## Part 2 — Step-by-Step Implementation Checklist

### Step 1: Prepare Code & Local Setup
1. **Install dependencies:**
   - Node.js `>= 20.0.0`, npm, and Git.
   - Clone/pull branch `orante` and install packages:
     ```bash
     npm install
     ```
2. **Copy environment template:**
   - Duplicate [`.env.local.example`](../.env.local.example) to `.env.local` for local testing.

### Step 2: Set Up Database (Supabase)
1. Create a Supabase project and copy from **Project Settings → API**:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` *(server-only — never expose in client code)*
2. In **Supabase SQL Editor**, run all SQL files in [`supabase/migrations/`](../supabase/migrations) in numerical order (`001_initial_schema.sql` through `048_gst_business_profile.sql`):
   - `001`–`038`: Core multi-tenant tables, RLS policies, WhatsApp config, inbox, pipelines, broadcasts, flows, AI knowledge base, orders, inventory.
   - `039`: Click-to-WhatsApp Ads attribution fields.
   - `040`: Canned replies, auto-routing, business hours, SLA, CSAT.
   - `041`: Scheduled messages, snooze, STOP opt-out, drip campaigns, link tracking, smart segments, invoices.
   - `042`: Instagram & Messenger omnichannel support (`social_channels` + `uq_conversations_account_contact_channel`).
   - `043`: Shopify, WooCommerce, HubSpot, and Zoho integrations (`workspace_integrations`).
   - `044`: Partner & Reseller Program (`partners`, `partner_referrals`, `partner_commissions`).
   - `045`: AI Voice Calling (`voice_agent_configs`, `voice_calls`).
   - `046`: Auto-provision 14-day Growth trial (`handle_new_user()`).
   - `047`: Google OAuth `name` fallback in `handle_new_user()`.
   - `048`: Indian GSTIN & business profile columns on `accounts` (`default_currency = 'INR'`).

### Step 3: Configure Environment Variables (Local & Vercel)
Set these environment variables in `.env.local` and in **Vercel → Project Settings → Environment Variables**:

- **Required to run:**
  - `NEXT_PUBLIC_SUPABASE_URL`
  - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
  - `SUPABASE_SERVICE_ROLE_KEY`
  - `ENCRYPTION_KEY` — 64-character hex string (32 bytes for AES-256-GCM token encryption). Generate with:
    ```bash
    node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
    ```
  - `META_APP_SECRET` — from Meta for Developers → App Settings → Basic (verifies webhook HMAC signatures).
- **Recommended / Feature-specific:**
  - `NEXT_PUBLIC_SITE_URL` — your live domain (e.g., `https://wacrm-peach-iota.vercel.app`) for invite links and metadata.
  - `META_APP_ID` — needed if submitting WhatsApp templates with image headers.
  - `CRON_SECRET` and `AUTOMATION_CRON_SECRET` — bearer secrets for 15-minute scheduled jobs in [`vercel.json`](../vercel.json) (`/api/inbox/cron`, `/api/flows/cron`, `/api/automations/cron`).
  - `PLATFORM_ADMIN_EMAILS` — comma-separated Superadmin email addresses allowed to access `/admin`.
- **Optional (Live Indian GSTIN Lookup):**
  - `GSTINCHECK_API_KEY` (or `SANDBOX_API_KEY` + `SANDBOX_API_SECRET`, `APPYFLOW_KEY_SECRET`, or `GST_LOOKUP_URL` + `GST_API_KEY`). Without these, WACRM still verifies GSTIN Mod-36 checksums and decodes PAN, State, and Entity Type offline.

### Step 4: Verify Locally Before Deploying
Run the quality checks in order:
```bash
npm run typecheck
npm run lint
npm test
npm run build
```

### Step 5: Deploy & Connect Webhooks
1. **Deploy to Vercel** (connect GitHub branch `orante` or deploy with `vercel --prod`).
2. **Connect channel & integration webhooks** to your live domain:
   - WhatsApp Cloud API → `https://<your-domain>/api/whatsapp/webhook`
   - Instagram DM → `https://<your-domain>/api/instagram/webhook`
   - Facebook Messenger → `https://<your-domain>/api/messenger/webhook`
   - AI Voice Provider → `https://<your-domain>/api/calls/webhook?accountId=<accountId>`
   - Payments → `/api/payments/webhook/stripe` or `/api/payments/webhook/razorpay`
   - Storefront → `/api/integrations/shopify/webhook` or `/api/integrations/woocommerce/webhook`

### Step 6: Onboard Your First Workspace in the UI
1. Sign up at `/signup` → opens `/dashboard`.
2. Open `/settings`:
   - Connect **WhatsApp**, **IG & Messenger**, **AI Voice Calling**, and **Store & CRM**.
   - Configure **Inbox & routing** (round-robin or least-busy auto-assign + business hours).
   - Add AI provider keys and upload knowledge documents under `/agents`.
   - Invite teammates under **Members** (`/join/[token]`).

---

## Part 3 — User Stories (Plain-English Acceptance Guide)

### Epic 1: Account Setup, Team Roles & Security

#### Story 1.1 — Workspace Sign-Up & Team Invites
- **As a** Business Owner,  
  **I want** to create an account and invite my staff with specific roles (`owner`, `admin`, `agent`, `viewer`),  
  **so that** each person only sees and edits what their job requires.
- **Acceptance Criteria:**
  - Unauthenticated users visiting protected pages (`/inbox`, `/calls`, `/partner`, `/admin`, `/settings`) are redirected to `/login` by [`src/middleware.ts`](../src/middleware.ts).
  - Admins can create invite links in Settings; invited users join via `/join/[token]`.
  - Viewers cannot edit workspace settings or change subscriptions.

#### Story 1.2 — Google OAuth & Automatic GSTIN Profile Creation
- **As a** New Business Owner,  
  **I want** to sign up with Google or email and enter my 15-character GSTIN so my workspace details fill automatically,  
  **so that** I can start my 14-day Growth trial in seconds without retyping tax details.
- **Acceptance Criteria:**
  - `/signup` and `/login` support **Continue with Google** via Supabase PKCE (`src/app/auth/callback/route.ts`).
  - Entering a valid 15-character GSTIN on `/signup`, Onboarding Step 1, or `/settings?tab=profile` calls `GET /api/gst/lookup`, populates Legal Name, Trade Name, PAN, State, Entity Type, and Address, saves to `accounts`, and sets `default_currency = 'INR'`.
  - First-time users can click **Load Sample Demo Data** (`POST /api/demo/seed`) to test the CRM immediately.

#### Story 1.3 — Meta Account Health & 24h Message Limit Visibility
- **As a** Broadcast Operator,  
  **I want** to see WhatsApp quality rating (`GREEN`/`YELLOW`/`RED`), Meta's 24h messaging limit tier, workspace broadcast quota, and Facebook/IG token health before sending campaigns,  
  **so that** I catch expired tokens or tier limits before a broadcast fails.
- **Acceptance Criteria:**
  - `GET /api/meta/health` queries `quality_rating`, `whatsapp_business_manager_messaging_limit`, and `health_status` from Meta Graph API (`v21.0`), probes connected Facebook/Instagram tokens, and displays `MetaHealthCard` on `/broadcasts`, `/settings?tab=whatsapp`, and `/settings?tab=channels`.

---

### Epic 2: Omnichannel Shared Inbox & AI Voice Calling

#### Story 2.1 — Handle WhatsApp, Instagram & Messenger in One Inbox
- **As a** Support/Sales Agent,  
  **I want** messages from WhatsApp, Instagram DM, and Facebook Messenger to appear in `/inbox`,  
  **so that** I don't have to switch between apps to reply to customers.
- **Acceptance Criteria:**
  - Incoming messages create or update a thread per `(account_id, contact_id, channel)` without overwriting other channels for the same contact.
  - Clicking a thread opens its messages, clears unread counts, and updates the URL (`/inbox?c=<id>`).
  - Agents can add internal notes, assign conversations, set status (`open` / `pending` / `closed`), and trigger quick canned replies.

#### Story 2.2 — Place & Log Automated AI Voice Calls
- **As a** Sales Agent,  
  **I want** to click **Call with AI** inside a contact's inbox sidebar (or use `/calls`),  
  **so that** an AI voice agent (Bolna, Vapi, Retell, or Twilio) calls the lead and saves the recording, transcript, and summary back to the CRM.
- **Acceptance Criteria:**
  - Admins configure their voice provider, API key, and optional webhook secret in `/settings?tab=voice`.
  - Clicking **Call with AI** validates the phone number, dials via `/api/calls`, and logs the call.
  - When `/api/calls/webhook` receives the completed call result (verified via secret if configured), it saves transcript/recording/summary, logs a contact note, and boosts `lead_score` for `interested` / `qualified` leads.

---

### Epic 3: Contacts, Pipelines, Store & Commerce

#### Story 3.1 — Track Deals, Products & Orders
- **As a** Sales Manager,  
  **I want** to organize contacts with tags/custom fields/segments and move deals across pipeline stages,  
  **so that** I know our revenue forecast and order status at a glance.
- **Acceptance Criteria:**
  - Contacts support CSV import, deduplication, STOP opt-out tracking, and lead scoring.
  - Pipelines (`/pipelines`), Products (`/products`), and Orders (`/orders`) track deal values in the workspace currency and support invoice/payment links.

#### Story 3.2 — Sync E-Commerce & External CRM Data
- **As a** Store Owner,  
  **I want** to connect Shopify, WooCommerce, HubSpot, or Zoho CRM in `/settings?tab=integrations`,  
  **so that** store orders and CRM leads stay synced inside WACRM automatically.
- **Acceptance Criteria:**
  - Storefront webhooks (`/api/integrations/shopify/webhook`, `/api/integrations/woocommerce/webhook`) ingest events safely into the tenant workspace.

---

### Epic 4: Broadcasts, Flows & AI Automation

#### Story 4.1 — Send Broadcasts, Drips & Tracked Links
- **As a** Marketer,  
  **I want** to send approved WhatsApp template broadcasts (`/broadcasts`), run multi-step drip campaigns (`/campaigns`), and track link clicks (`/r/[code]`),  
  **so that** I can re-engage leads and measure conversions.
- **Acceptance Criteria:**
  - Opted-out contacts are respected, broadcasts queue cleanly, and cron jobs (`/api/automations/cron`, `/api/flows/cron`) run every 15 minutes via [`vercel.json`](../vercel.json).

#### Story 4.2 — No-Code Flows & Knowledge-Base AI Replies
- **As a** Workspace Admin,  
  **I want** to design visual chat flows (`/flows`) and upload business FAQs under `/agents`,  
  **so that** common customer questions get instant, accurate answers 24/7.
- **Acceptance Criteria:**
  - Inbound webhooks execute matching Flows/Automations or AI auto-reply asynchronously without timing out Meta's webhook response.

---

### Epic 5: Partner Portal & Superadmin Operations

#### Story 5.1 — Agency Referral Partner Onboarding & Commissions
- **As an** Agency Partner,  
  **I want** to enroll on `/partner`, get a custom `?ref=CODE` signup link, and track signups & payouts,  
  **so that** I earn recurring commission for every business I bring to WACRM.
- **Acceptance Criteria:**
  - New users signing up via `/signup?ref=CODE` are attributed to that partner via `/api/partner/track` (self-referrals are blocked).
  - Partners see their referral count, pending payout, and paid commission history on `/partner`.

#### Story 5.2 — Platform Superadmin Workspace & Payout Control
- **As a** Platform Superadmin (listed in `PLATFORM_ADMIN_EMAILS`),  
  **I want** to view all workspaces, manually activate/upgrade plans, inspect audit logs, and approve partner payouts on `/admin`,  
  **so that** I can manage offline payments and partner settlements cleanly.
- **Acceptance Criteria:**
  - Non-superadmin users receive `403 Forbidden` on `/api/admin/*`.
  - Activating a referred workspace accrues commission automatically into `partner_commissions`, and admins can pause/activate partners or mark commissions as paid.
