# WACRM Database Schema & Migrations Reference

All database changes are stored in [`supabase/migrations/`](../supabase/migrations) and execute sequentially against Supabase PostgreSQL (`ivjslfjmayfwjxubrkuk`).

---

## 1. Multi-Tenant Tenancy & Security Model

- **Workspace Hierarchy (`017_account_sharing.sql`):**
  - Every business lives in `public.accounts` (`id`, `name`, `owner_user_id`, `default_currency`, GST columns).
  - Every user has one `public.profiles` row linking `user_id` (`auth.users.id`) → `account_id` + `account_role_enum` (`owner`, `admin`, `agent`, `viewer`).
- **Row-Level Security (`RLS`):**
  - Tenant tables scope access with `is_account_member(account_id, '<min_role>')`.
  - Webhooks, cron jobs, and `/api/v1/*` key lookups use the server-only Supabase Service Role client after verifying HMAC signatures, bearer cron secrets, or SHA-256 hashed API keys.
- **Signup Bootstrap Trigger (`public.handle_new_user()`):**
  - Triggered `AFTER INSERT ON auth.users` (updated across `001` → `017` → `046` → `047` → `048`):
    1. Reads `full_name` (and Google `name` fallback from `047`).
    2. Reads optional GST metadata (`gstin`, `gst_legal_name`, `gst_trade_name`, `gst_pan`, `gst_state`, `gst_state_code`, `gst_address`, etc. from `048`).
    3. Creates `accounts` row (auto-setting `default_currency = 'INR'` when `gstin` is present).
    4. Creates `profiles` row (`owner` role).
    5. Inserts a 14-day `growth` trial (`trialing`) in `subscriptions` (`046`).

---

## 2. Complete Migration Catalog (`001`–`048`)

### Core Messaging, Flows & Automations (`001`–`016`)
| File | Purpose |
| :--- | :--- |
| `001_initial_schema.sql` | Initial profiles, contacts, tags, pipelines, deals, broadcasts, templates, whatsapp_config, conversations, messages, initial `handle_new_user()`. |
| `002_pipelines_enhancements.sql` | Multi-stage pipeline enhancements & ordering. |
| `003_broadcast_recipient_wamid.sql` | WhatsApp message ID tracking on `broadcast_recipients`. |
| `004_contact_delete_set_null.sql` | Safe FK behavior when deleting contacts. |
| `005_broadcast_counts_incremental.sql` | Atomic incremental trigger counters on broadcasts. |
| `006_automations.sql` | Rule-based automations, steps, and execution logs. |
| `007_automations_increment_counter.sql` | Atomic automation run counter RPC. |
| `008_profile_avatars_storage.sql` | `avatars` storage bucket & policies. |
| `009_message_actions.sql` | Message reactions and reply context columns. |
| `010_flows.sql` | Visual flow builder definitions, runs, and step logs. |
| `011_profile_beta_features.sql` | `beta_features` opt-in array on `profiles`. |
| `012_flows_increment_counter.sql` | Atomic flow counter increment helper. |
| `013_whatsapp_config_phone_number_id_unique.sql` | Enforces unique `phone_number_id` mapping. |
| `014_message_templates_meta_integration.sql` | Meta template IDs, categories, languages, statuses. |
| `015_whatsapp_config_registration.sql` | Tracks Meta `/register` timestamps & registration errors. |
| `016_flow_media.sql` | Media attachments in flow nodes. |

### Multi-Tenancy, AI, Billing & Hardening (`017`–`038`)
| File | Purpose |
| :--- | :--- |
| `017_account_sharing.sql` | Introduces `accounts`, `account_invitations`, `account_role_enum`, `is_account_member()`, account-scoped RLS. |
| `018_account_member_rpcs.sql` | RPCs for safe role changes and member removal. |
| `019_invitation_rpcs.sql` | Atomic invite creation & redemption RPCs. |
| `020_account_sharing_followups.sql` | Multi-tenant backfill & constraint follow-ups. |
| `021_account_default_currency.sql` | Adds `default_currency` column on `accounts`. |
| `022_contact_phone_dedup.sql` | Normalized phone column & per-account deduplication index. |
| `023_chat_media.sql` | `chat-media` storage & media metadata. |
| `024_member_presence.sql` | Real-time agent presence (`member_presence`). |
| `025_filter_contacts_by_tags.sql` | SQL RPC for multi-tag contact filtering. |
| `026_api_keys.sql` | Scoped SHA-256 hashed `api_keys` for `/api/v1/*`. |
| `027_notifications.sql` | Workspace notifications (`notifications`). |
| `028_webhook_endpoints.sql` | Outbound `webhook_endpoints` & `webhook_deliveries`. |
| `029_ai_reply.sql` | Encrypted AI provider config (`ai_configs`) & auto-reply limits. |
| `030_ai_knowledge.sql` | `pgvector` extension, `ai_knowledge_documents`, `ai_knowledge_chunks`. |
| `031_billing_subscriptions.sql` | SaaS `subscriptions` & plan tracking. |
| `032_products_and_payments.sql` | `products`, `payment_gateway_configs`, `payment_orders`. |
| `033_products_category.sql` | Product category field. |
| `034_enterprise_governance_and_approvals.sql` | 4-eyes `approval_requests`, `audit_logs`, `inventory_items`. |
| `035_conversations_account_contact_unique.sql` | Unique conversation constraint per account + contact. |
| `036_products_sku_unique_and_inventory_policy.sql` | Per-account SKU uniqueness & inventory RLS. |
| `037_messages_unique_message_id.sql` | Unique `message_id` constraint for webhook idempotency. |
| `038_atomic_inventory_deduction.sql` | `FOR UPDATE` stock reservation/deduction RPC. |

### Omnichannel, Growth, Partner, Voice, Trial, OAuth & GST (`039`–`048`)
| File | Purpose |
| :--- | :--- |
| `039_contact_ads_attribution.sql` | Click-to-WhatsApp ads referral fields (`ad_source_id`, `ad_ctwa_clid`, etc.) on `contacts` & `conversations`. |
| `040_phase1_inbox_routing_csat_canned.sql` | `canned_replies`, inbox auto-routing rules, SLA & `csat_ratings`. |
| `041_phase2_crm_growth_commerce.sql` | `scheduled_messages`, snooze, STOP opt-out, drip campaigns, campaign short links, lead scoring. |
| `042_omnichannel_ig_messenger.sql` | `social_channels` table + channel-aware `uq_conversations_account_contact_channel`. |
| `043_native_integrations.sql` | `workspace_integrations` for Shopify, WooCommerce, HubSpot, and Zoho CRM. |
| `044_partner_program.sql` | `partners`, `partner_referrals`, and `partner_commissions`. |
| `045_ai_voice_calls.sql` | `voice_agent_configs` and `voice_calls` logging. |
| `046_free_trial_growth.sql` | Auto-provisions 14-day `growth` trial (`trialing`) in `handle_new_user()` and backfills untrialed accounts. |
| `047_google_oauth_profile_name.sql` | Falls back from `full_name` to Google OIDC `name` claim in `handle_new_user()`. |
| `048_gst_business_profile.sql` | Adds GST columns (`gstin`, `gst_legal_name`, `gst_trade_name`, `gst_pan`, `gst_state`, `gst_state_code`, `gst_address`, `gst_status`, `gst_taxpayer_type`, `gst_entity_type`, `gst_registration_date`, `gst_verified_at`) to `accounts` and sets `INR` when `gstin` is provided. |
| `049_message_templates_account_unique.sql` | Replaces per-user `message_templates` unique index with account-scoped `(account_id, name, language)` uniqueness. |
| `050_contacts_phone_country.sql` | Adds `phone_country` on `contacts` with `derive_phone_country()` trigger and backfill. |
| `051_contacts_referral_source.sql` | Adds indexed `referral_source` attribution column on `contacts` and backfills channel origins. |
| `052_leave_workspace.sql` | Adds `leave_account()` RPC for non-owner member self-service workspace departure. |
| `053_private_storage_policies.sql` | Sets `chat-media` and `flow-media` buckets to private (`public = FALSE`) with account-scoped SELECT RLS policies. |
