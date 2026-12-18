# WACRM Integration Status & Connectivity Audit

This document details the operational status, security posture, configuration, and verification mechanisms for all external third-party integrations in WACRM.

---

## 1. Meta WhatsApp Cloud API (Graph API v21.0)

| Attribute | Implementation Detail |
| :--- | :--- |
| **API Base & Version** | `https://graph.facebook.com/v21.0` |
| **Authentication** | Bearer Token (AES-256-GCM encrypted in `whatsapp_config.access_token`) |
| **Account Identifiers** | WABA ID (`waba_id`) for templates and billing; Phone Number ID (`phone_number_id`) for message dispatch |
| **Auto-Healing Feature** | Implemented in `src/lib/whatsapp/meta-api.ts` (`getWabaIdFromPhoneNumber`). If a user mistakenly enters the Phone Number ID in the WABA ID field, WACRM automatically resolves the true parent WABA ID from Meta and heals the database record. |
| **Inbound Webhook** | `/api/whatsapp/webhook` verifying `X-Hub-Signature-256` HMAC with App Secret. |
| **Template Management** | Synchronize catalog from Meta (`/api/whatsapp/templates/sync`), create & submit for review (`/submit`), edit existing (`PATCH /templates/[id]`), and resilient deletion (`DELETE /templates/[id]`) that cleans local records if Meta returns object not found. |
| **Interactive Features** | Button quick replies, interactive list menus, location sharing, media uploads (audio/opus, images, PDFs, videos), and emoji reactions. |
| **Media & Contact Handling** | Streaming Meta CDN media proxy with host allowlist (`openMediaStream()` in `/api/whatsapp/media/[mediaId]`), plus saved CRM contact name preservation (`src/lib/contacts/preserve-name.ts`). |
| **Meta Account Health & Limits** | Live diagnostic check (`GET /api/meta/health`) reading `quality_rating`, `whatsapp_business_manager_messaging_limit`, and `health_status` from Graph API v21.0 with fallback to core fields. |

---

## 2. Payment Gateways: Razorpay & Stripe

### Razorpay Integration
- **Key Storage:** Key ID and Key Secret encrypted in `payment_gateway_configs` (`provider = 'razorpay'`).
- **Payment Link Generation:** Created via Razorpay Payment Links API with auto-generated reference IDs, custom description, and customer phone tagging.
- **Webhook Processing:** `/api/payments/webhook/razorpay` verifies HMAC signature using `crypto.createHmac('sha256', secret)`.
- **Supported Events:** `payment_link.paid`, `payment.captured`, `order.paid`.
- **State Transition:** Updates `payment_orders.status = 'paid'`, records transaction ID, and adds an interactive payment badge in the WhatsApp conversation.

### Stripe Integration
- **Key Storage:** Publishable Key and Secret Key encrypted in `payment_gateway_configs` (`provider = 'stripe'`).
- **Payment Link Generation:** Uses Stripe Checkout Sessions or Payment Links API with line items, currency conversion, and metadata linking to `account_id` and `conversation_id`.
- **Webhook Processing:** `/api/payments/webhook/stripe` verifies `stripe-signature` header via Stripe SDK.
- **Supported Events:** `checkout.session.completed`, `payment_intent.succeeded`.

---

## 3. AI Providers: Groq, OpenAI & Ollama

- **Client Abstraction:** `src/lib/ai/client.ts` provides a unified interface across model providers.
- **Groq:** Ultra-low latency inference using models such as `llama-3.3-70b-versatile` or `mixtral-8x7b-32768`.
- **OpenAI:** GPT-4o, GPT-4o-mini, and text-embedding-3-small for knowledge base vector embeddings.
- **Ollama (Self-Hosted):** Direct local connection for privacy-conscious enterprise deployments.
- **Capabilities:**
  - In-chat contextual response drafting based on the latest 10 messages.
  - Sentiment analysis and conversation summarization.
  - RAG knowledge base search against indexed company documents.

---

## 4. Public Developer API & Outbound Webhooks

- **Authentication:** `X-API-Key` or `Authorization: Bearer <token>` hashed with SHA-256 against `api_keys.key_hash`.
- **Public Endpoints (`/api/v1/*`):**
  - Contacts: List, Create, Update, Delete.
  - Conversations & Messages: Query history, send outbound messages.
  - Broadcasts: Trigger campaigns programmatically.
  - Webhooks: Register, list, test, and delete outbound event subscriptions.
- **Outbound Webhook Delivery:**
  - Events: `message.received`, `message.sent`, `contact.created`, `deal.stage_changed`, `payment.completed`.
  - Signature: `X-WACRM-Signature: sha256=<hex_hmac>` using endpoint secret.
  - Delivery History: Recorded in `webhook_deliveries` with status code, attempt count, and response payload.

---

## 5. Instagram DM & Facebook Messenger (`social_channels`)

- **Configuration:** Stored per workspace in `social_channels` (Migration `042`) with AES-256-GCM encrypted Page/IG tokens via `/api/channels`.
- **Webhooks:** `/api/instagram/webhook` and `/api/messenger/webhook` verify `X-Hub-Signature-256` against `META_APP_SECRET` and normalize events via `src/lib/channels/handle-social-webhook.ts`.
- **Live Token Health:** Checked in `/api/meta/health` via `probeSocialChannelToken()` pinging `graph.facebook.com/v21.0`.

---

## 6. Indian GSTIN Lookup & Profile Provisioning

- **Validation & Decoding:** `src/lib/gst/gstin.ts` checks 15-character format and official base-36 Mod-36 checksum, extracting PAN, State Code, State Name, and Entity Type offline.
- **Live Registry Lookup:** `src/lib/gst/lookup.ts` (`GET /api/gst/lookup`, rate-limited) supports **GSTINCheck** (`GSTINCHECK_API_KEY`), **Sandbox.co.in** (`SANDBOX_API_KEY` + `SANDBOX_API_SECRET`), **AppyFlow** (`APPYFLOW_KEY_SECRET`), or custom `GST_LOOKUP_URL`, returning Legal Name, Trade Name, Status, Registration Date, and Registered Address.
- **Persistence:** `POST /api/account/gst` and `handle_new_user()` (Migration `048`) populate `accounts.gst_*`, workspace name, and `default_currency = 'INR'`.

---

## 7. Google OAuth & Store / Voice Extensions

- **Google OAuth (`src/components/auth/google-auth-button.tsx`):** Supabase PKCE OAuth flow through `/auth/callback`, preserving invite/referral context and `wacrm_pending_gst` across redirect (`Migration 047`).
- **Storefront & CRM Integrations (`Migration 043`):** Shopify & WooCommerce webhooks (`/api/integrations/shopify/webhook`, `/woocommerce/webhook`) and HubSpot/Zoho sync (`/api/integrations`).
- **AI Voice Calling (`Migration 045`):** Supports Bolna, Vapi, Retell, and Twilio call initiation (`/api/calls`) and verified call webhook logging (`/api/calls/webhook`).
