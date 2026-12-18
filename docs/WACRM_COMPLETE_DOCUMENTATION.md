# WACRM — Complete Platform Documentation

**Version:** `0.9.0`  
**Live Production URL:** https://wacrm-peach-iota.vercel.app  
**GitHub Repository:** https://github.com/VALANDPIYUSH18/wacrm/tree/orante  
**Supabase Project Ref:** `ivjslfjmayfwjxubrkuk`

---

## 1. Executive Summary & Tech Stack

**WACRM** is a multi-tenant omnichannel WhatsApp CRM, AI automation engine, and in-chat commerce platform built with:

| Layer | Technologies Used |
| :--- | :--- |
| **Frontend & UI** | Next.js `16.2.6` (App Router), React `19.2.4`, TypeScript, Tailwind CSS `v4`, shadcn / Base UI, Recharts `3.8.1`, React Flow (`@xyflow/react` `12.11.0`), Dagre |
| **Backend APIs** | Next.js Route Handlers (`src/app/api/*`), `@supabase/ssr` `0.12.0`, `@supabase/supabase-js` `2.107.0` |
| **Database & Auth** | Supabase PostgreSQL (`53` SQL migrations), Row-Level Security (`RLS`), Supabase Auth (Email/Password + Google OAuth PKCE), Supabase Realtime, Storage, `pgvector` |
| **Messaging & AI** | Meta WhatsApp Cloud API (`v21.0`), Instagram DM & Facebook Messenger Graph APIs, BYOK OpenAI / Anthropic AI Replies & RAG, Outbound AI Voice |
| **Payments & Tax** | Razorpay & Stripe Payment Links + SaaS Subscriptions, Live Indian GSTIN Validation & Auto-Fill (`GSTINCheck` / `Sandbox.co.in` / `AppyFlow` + offline Mod-36 decoder) |
| **Testing & Hosting** | Vitest `4.1.12` (`109` test files, `774` tests), ESLint `9`, Vercel Production Hosting |

---

## 2. Repository Architecture

```text
wacrm/
├── src/
│   ├── middleware.ts                  # Edge Auth gate, session cookie refresh, route protection
│   ├── hooks/use-auth.tsx             # Auth + Workspace context, RBAC flags, pending GST attribution
│   ├── app/
│   │   ├── (auth)/                    # /login, /signup (Google + GST auto-fill), /forgot-password
│   │   ├── auth/callback/             # Supabase PKCE exchange + OAuth error forwarding
│   │   ├── join/[token]/              # Team invitation preview & redemption
│   │   ├── privacy/ & terms/          # Public DPDP Privacy Policy & Terms of Service pages
│   │   ├── (dashboard)/               # Protected CRM views:
│   │   │   ├── dashboard/             # Metrics, charts, Onboarding Wizard, First-Time Modal
│   │   │   ├── inbox/                 # Unified WhatsApp, IG & Messenger team inbox
│   │   │   ├── contacts/              # Contact directory, CSV import, tags, smart segments
│   │   │   ├── pipelines/             # Multi-currency Kanban deal pipelines
│   │   │   ├── flows/                 # Drag-and-drop React Flow bot builder & run logs
│   │   │   ├── automations/           # Trigger-action automation rules & logs
│   │   │   ├── broadcasts/            # Meta Health & 24h Message Limit card + Broadcast Wizard
│   │   │   ├── agents/                # AI Playground & Knowledge Base RAG manager
│   │   │   ├── campaigns/             # Drip campaigns & tracked short links
│   │   │   ├── products/ & orders/    # Product catalog, payment links, orders & invoices
│   │   │   ├── calls/                 # AI Voice calling dashboard & logs
│   │   │   ├── partner/               # Partner referral links & commission ledger
│   │   │   ├── approvals/ & inventory/# 4-Eyes Manager governance & multi-warehouse inventory
│   │   │   ├── settings/              # Profile + GST, WhatsApp, IG/Messenger, Billing, Members (Leave), API Keys
│   │   │   └── admin/                 # Platform Superadmin console (clients, plan editor, audit logs)
│   │   └── api/                       # Backend Route Handlers (health, meta, gst, webhooks, v1, etc.)
│   ├── components/                    # Reusable UI modules (auth, dashboard, inbox, flows, settings, ui)
│   └── lib/                           # Domain logic (gst, whatsapp, ai, flows, commerce, auth, webhooks)
├── supabase/migrations/               # Sequential SQL migrations 001 through 053
└── docs/                              # Architecture audits, user stories, playbooks, manuals & API guides
```

---

## 3. Core Features & How They Work

### A. Authentication, Onboarding & GST Auto-Fill
- **Email/Password & Google OAuth (`src/components/auth/google-auth-button.tsx`, `src/app/auth/callback/route.ts`):**
  - Supports standard Supabase email/password signup and 1-click **Continue with Google** (PKCE flow via `/auth/callback`).
  - `src/lib/auth/redirect.ts` preserves team invite tokens (`/join/<token>`) and partner referrals (`/dashboard?ref=<code>`) across login/signup redirects.
- **Indian GSTIN Auto-Fill (`src/lib/gst/gstin.ts`, `src/lib/gst/lookup.ts`, `GET /api/gst/lookup`, `POST /api/account/gst`):**
  - Validates 15-character GSTINs using regex and the official base-36 Mod-36 check digit algorithm.
  - Queries live GST registry data (`GSTINCheck`, or `Sandbox.co.in` / `AppyFlow` / custom `GST_LOOKUP_URL`) and automatically falls back offline to decode **PAN**, **State Code**, **State Name** (all 37 Indian states/UTs), and **Entity Constitution**.
  - On `/signup`, First-Time Onboarding Step 1, and **Settings → Your profile**, entering a valid GSTIN automatically populates Legal Name, Trade Name, PAN, State, Address, and sets `default_currency = 'INR'`.
  - If a new user enters a GSTIN on `/signup` and clicks **Sign up with Google**, `wacrm_pending_gst` is persisted in `localStorage` and applied automatically in `use-auth.tsx` right after OAuth completes.
- **14-Day Growth Trial & 1-Click Demo Seeder (`046_free_trial_growth.sql`, `POST /api/demo/seed`):**
  - PostgreSQL trigger `public.handle_new_user()` atomically creates each new user's workspace (`accounts`), `profiles` (`owner` role), GST fields, and a 14-day `growth` trial (`trialing`) in `subscriptions`.
  - First-time users can click **Load Sample Demo Data** to populate realistic sample contacts, chats, deals, and products immediately.

### B. Omnichannel Messaging, Health Monitoring & Inbox Operations
- **Channels (`src/app/api/whatsapp/*`, `src/app/api/instagram/webhook`, `src/app/api/messenger/webhook`):**
  - Meta WhatsApp Cloud API (`v21.0`) with HMAC-SHA256 signature verification (`META_APP_SECRET`), AES-256-GCM encrypted access tokens, and Embedded Signup support.
  - Unified Inbox (`(account_id, contact_id, channel)`) across **WhatsApp**, **Instagram DM** (including Comment-to-DM & Story replies), and **Facebook Messenger**.
  - **Preserved Saved Contact Names (`src/lib/contacts/preserve-name.ts`):** Incoming WhatsApp profile updates never overwrite custom contact names saved by CRM agents.
  - **Streaming Media Proxy (`src/lib/whatsapp/meta-api.ts`, `/api/whatsapp/media/[mediaId]`):** Streams media directly from verified Meta CDN HTTPS hosts instead of buffering large files in serverless memory.
- **Meta Account Health & 24h Message Limit (`GET /api/meta/health`, `src/components/settings/meta-health-card.tsx`):**
  - Displayed on **Broadcasts** (`/broadcasts`), **Settings → WhatsApp**, and **Settings → IG & Messenger**.
  - Queries Meta Graph API v21.0 (`quality_rating`, `whatsapp_business_manager_messaging_limit`, `health_status`, `verified_name`, `display_phone_number`), tests live Facebook Page & Instagram tokens, and reports monthly CRM broadcast quota remaining.
- **Team Productivity:** Round-robin & least-busy auto-routing, SLA tracking, collision alerts, internal notes, snooze, canned replies, and CSAT feedback.

### C. Visual Flows, Automations & AI Copilot
- **Visual Flow Builder (`src/components/flows/`, `src/lib/flows/`):** Drag-and-drop React Flow canvas + list view with interactive buttons, list messages, input capture, branching conditions, delays, and cron sweep (`/api/flows/cron`).
- **AI Reply & Knowledge RAG (`src/lib/ai/`, `/agents`):** Bring-your-own encrypted OpenAI/Anthropic API keys, document chunking + `pgvector` semantic search, inbox AI draft button, auto-reply mode, and AI Voice Calling (`/calls`).

### D. CRM Commerce, Governance, Partner & Superadmin
- **Commerce (`src/lib/commerce/`, `/products`, `/orders`):** Catalog management, image uploads, Razorpay & Stripe payment links sent directly in chat, verified payment webhooks, and printable HTML/PDF invoices.
- **Governance & SaaS Admin (`/approvals`, `/partner`, `/admin`):** 4-eyes approval workflow, atomic inventory deduction, automated partner referral links & commission ledger, and Superadmin manual workspace plan editor with audit logs.
- **Public API & Healthcheck (`/api/v1/*`, `GET /api/health`):** API-key-authenticated endpoints, SSRF-protected outbound webhooks (`src/lib/webhooks/ssrf.ts`), and unauthenticated uptime probe (`GET /api/health`).

---

## 4. Database Migrations Summary

Migrations live in `supabase/migrations/` and run in numeric order:
- **`001`–`033`**: Core CRM tables (contacts, conversations, messages, deals, pipelines, products, orders, templates, broadcasts, automations, flows, multi-user accounts/profiles/invites, presence, API keys, notifications, webhooks, AI replies & pgvector knowledge base).
- **`034`–`038`**: Enterprise governance & 4-eyes approvals (`034`), unique constraints & atomic inventory (`035`–`038`).
- **`039`–`045`**: Click-to-WhatsApp ads attribution (`039`), inbox routing/SLA/CSAT/canned replies (`040`), scheduled messages/snooze/drips/invoices (`041`), IG & Messenger `social_channels` (`042`), Shopify/WooCommerce integrations (`043`), Partner Program (`044`), AI Voice Calls (`045`).
- **`046_free_trial_growth.sql`**: Auto-provisions 14-day `growth` trial on new account creation.
- **`047_google_oauth_profile_name.sql`**: Adds `name` fallback for Google OAuth signups in `handle_new_user()`.
- **`048_gst_business_profile.sql`**: Adds GST columns (`gstin`, `gst_legal_name`, `gst_trade_name`, `gst_pan`, `gst_state`, `gst_state_code`, `gst_address`, `gst_status`, `gst_taxpayer_type`, `gst_entity_type`, `gst_registration_date`, `gst_verified_at`) to `accounts` and updates `handle_new_user()` to populate them with `default_currency = 'INR'`.
- **`049`–`053`**: Team-scoped `message_templates` unique index (`049`), contact `phone_country` auto-derivation (`050`), `referral_source` tracking (`051`), self-service `leave_account()` RPC (`052`), and private `chat-media`/`flow-media` storage RLS (`053`).

---

## 5. Environment Variables Reference

See [`.env.local.example`](../.env.local.example) for full descriptions:
- **Required:** `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `ENCRYPTION_KEY` (64 hex chars), `META_APP_SECRET`
- **Recommended:** `NEXT_PUBLIC_SITE_URL`, `META_APP_ID`, `CRON_SECRET`, `AUTOMATION_CRON_SECRET`, `PLATFORM_ADMIN_EMAILS`
- **Optional Live GST Lookup:** `GSTINCHECK_API_KEY` (or `SANDBOX_API_KEY` + `SANDBOX_API_SECRET`, `APPYFLOW_KEY_SECRET`, or `GST_LOOKUP_URL` + `GST_API_KEY`)
- **Optional Tuning:** `ALLOWED_INVITE_HOSTS`, `WHATSAPP_TEMPLATES_DRY_RUN`, `AI_REQUEST_TIMEOUT_MS`, `AI_CONTEXT_MESSAGE_LIMIT`

---

## 6. External Webhook & OAuth URLs

- **Google OAuth Redirect URI (Supabase Auth Callback):** `https://ivjslfjmayfwjxubrkuk.supabase.co/auth/v1/callback`
- **App Auth PKCE Callback:** `https://wacrm-peach-iota.vercel.app/auth/callback`
- **WhatsApp Webhook:** `https://wacrm-peach-iota.vercel.app/api/whatsapp/webhook`
- **Instagram Webhook:** `https://wacrm-peach-iota.vercel.app/api/instagram/webhook`
- **Messenger Webhook:** `https://wacrm-peach-iota.vercel.app/api/messenger/webhook`
- **Razorpay / Stripe Payment Webhooks:** `/api/payments/webhook/razorpay`, `/api/payments/webhook/stripe`, `/api/billing/webhook`
- **Uptime Health Check:** `https://wacrm-peach-iota.vercel.app/api/health`

---

## 7. Local Development, Testing & Deployment

```bash
npm install
npm run typecheck    # TypeScript check (tsc --noEmit)
npm run lint         # ESLint check
npm test             # Vitest suite (109 files, 774 tests)
npm run build        # Production Next.js build
```

Push updates to `origin/orante` and deploy to Vercel Production (`https://wacrm-peach-iota.vercel.app`).
