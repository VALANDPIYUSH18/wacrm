# WACRM Environment Variables & Dashboard Configuration Matrix

Keep secrets in **Vercel Project Environment Variables** (never commit `.env.local`). Template lives in [`.env.local.example`](../.env.local.example).

---

## 1. Application Environment Variables

### Required (App Fails or Rejects Requests Without These)
| Variable | Where to Get It | Usage |
| :--- | :--- | :--- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase → Project Settings → API | Browser & SSR Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase → Project Settings → API | Public anon key enforced by RLS |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase → Project Settings → API | Server-only admin key (webhooks, cron, `/api/v1/*`, `/api/demo/seed`) |
| `ENCRYPTION_KEY` | Generate 64 hex chars (`32` bytes) via Node `crypto.randomBytes(32).toString('hex')` | AES-256-GCM encryption at rest for Meta, AI, Payment, Store & Voice tokens |
| `META_APP_SECRET` | Meta for Developers → App Settings → Basic | Verifies `X-Hub-Signature-256` HMAC on WhatsApp, Instagram & Messenger webhooks |

### Recommended Production Variables
| Variable | Example / Format | Usage |
| :--- | :--- | :--- |
| `NEXT_PUBLIC_SITE_URL` | `https://wacrm-peach-iota.vercel.app` | Canonical origin for auth callbacks, invite links, invoices & sitemaps |
| `META_APP_ID` | Numeric Meta App ID | Required for Resumable Media Handles on image-header WhatsApp templates |
| `CRON_SECRET` | Random hex string (`openssl rand -hex 32`) | Protects Vercel 15-min scheduled cron calls (`/api/inbox/cron`, etc.) |
| `AUTOMATION_CRON_SECRET` | Random hex string | Shared secret protecting `/api/flows/cron`, `/api/automations/cron`, `/api/inbox/cron` |
| `PLATFORM_ADMIN_EMAILS` | `admin@example.com,ops@example.com` | Comma-separated emails authorized for `/admin` & `/api/admin/*` |

### Optional Indian GSTIN Live Registry Variables
Without these, WACRM still validates GSTIN Mod-36 check digits and auto-decodes PAN, State, State Code & Entity Type offline. Add **one** provider below to fetch Legal Name, Trade Name & Office Address from live GST records:
| Provider | Variables |
| :--- | :--- |
| **GSTINCheck** *(active on production)* | `GSTINCHECK_API_KEY` |
| **Sandbox.co.in** | `SANDBOX_API_KEY` + `SANDBOX_API_SECRET` |
| **AppyFlow** | `APPYFLOW_KEY_SECRET` |
| **Custom GSP REST Endpoint** | `GST_LOOKUP_URL` (supports `{gstin}` placeholder) + optional `GST_API_KEY` |

### Optional Tuning & Security Variables
| Variable | Purpose |
| :--- | :--- |
| `ENCRYPTION_KEY_ID` | Optional active key identifier (e.g. `k2`) tagging newly encrypted blobs as `v2:<keyId>:...` |
| `ENCRYPTION_PREVIOUS_KEYS` | Comma-separated retired keys (`k1:<64hex>,...`) kept for zero-downtime decryption during key rotation |
| `ALLOWED_INVITE_HOSTS` | Comma-separated hostname allowlist if deriving invite URLs behind untrusted proxies |
| `WHATSAPP_TEMPLATES_DRY_RUN` | Set `"true"` in CI/local tests to skip live Meta template submissions |
| `AI_REQUEST_TIMEOUT_MS` | AI provider timeout in milliseconds (default `30000`) |
| `AI_CONTEXT_MESSAGE_LIMIT` | Recent messages passed as context to AI draft/auto-reply (default `20`) |

---

## 2. Dashboard-Only Secrets (Configured Outside `.env`)

These live directly in **Supabase Dashboard**, **Google Cloud Console**, or **in-app Encrypted Workspace Settings**:

| Integration | Configured In | Notes |
| :--- | :--- | :--- |
| **Google OAuth** | Google Cloud Console (`Auth Platform → Clients`) + Supabase (`Auth → Providers → Google`) | Redirect URI: `https://<supabase-ref>.supabase.co/auth/v1/callback` |
| **Supabase Auth Redirects** | Supabase (`Auth → URL Configuration`) | Set **Site URL** = production domain; **Redirect URLs** = `https://<domain>/**` |
| **Meta WhatsApp / IG / Messenger Tokens** | In-app `/settings?tab=whatsapp` & `/settings?tab=channels` | Encrypted per-account in DB using `ENCRYPTION_KEY` |
| **OpenAI / Anthropic / Embeddings Keys** | In-app `/agents` | Bring-Your-Own-Key encrypted per account |
| **Razorpay / Stripe Keys** | In-app `/settings?tab=payments` | Encrypted per account; webhooks verified per workspace |
| **Bolna / Vapi / Retell / Twilio Voice** | In-app `/settings?tab=voice` | Encrypted per account |
