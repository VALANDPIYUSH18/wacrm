# WACRM Deployment & Operations Runbook

This runbook covers production operations, third-party dashboard setup, health monitoring, and fast troubleshooting for **WACRM** (`VALANDPIYUSH18/wacrm`, branch `orante`).

---

## 1. Production Topology

- **Live App (Vercel):** `https://wacrm-peach-iota.vercel.app`
- **GitHub Branch:** `orante` (`VALANDPIYUSH18/wacrm`)
- **Database & Auth (Supabase):** Project ref `ivjslfjmayfwjxubrkuk`
- **Scheduled Jobs (`vercel.json`):** Runs every 15 minutes (`*/15 * * * *`) against:
  - `GET /api/inbox/cron`
  - `GET /api/flows/cron`
  - `GET /api/automations/cron`

---

## 2. Deployment & Release Checklist

1. Run local checks before committing:
   ```bash
   npm run typecheck
   npm run lint
   npm test
   ```
2. Push to `origin/orante`:
   ```bash
   git push origin orante
   ```
3. Ensure a **Production** deployment on Vercel (`target: "production"`) is built from the pushed commit SHA (note: if Vercel's default branch is `main`, branch pushes to `orante` create Preview builds unless explicitly deployed/promoted to Production).
4. Apply any new SQL files in [`supabase/migrations/`](../supabase/migrations) in numerical order before sending production traffic.
5. Verify uptime probe:
   - `GET https://wacrm-peach-iota.vercel.app/api/health` → expects HTTP `200` and `{"status":"ok","timestamp":"..."}`.

---

## 3. Auth & Third-Party Configuration Runbook

### A. Fix Confirmation Emails Redirecting to `localhost`
If new user confirmation links redirect to `http://localhost:3000`:
1. Verify `NEXT_PUBLIC_SITE_URL` in Vercel **Production** env vars is `https://wacrm-peach-iota.vercel.app`.
2. Open **Supabase Dashboard → Authentication → URL Configuration**:
   - **Site URL:** `https://wacrm-peach-iota.vercel.app`
   - **Redirect URLs:** Include `https://wacrm-peach-iota.vercel.app/**` (and `http://localhost:3000/**` for local development).
3. Request a fresh confirmation email (previously sent links retain old parameters).

### B. Google OAuth Configuration (100% Free Tier)
1. **Google Cloud Console → Auth Platform / Clients (`Web application`):**
   - **Authorized JavaScript origins:** `https://wacrm-peach-iota.vercel.app` (and `http://localhost:3000` locally)
   - **Authorized redirect URIs:** `https://ivjslfjmayfwjxubrkuk.supabase.co/auth/v1/callback`
   - **Branding:** Add Privacy Policy (`/privacy`) and Terms of Service (`/terms`), then set **Audience → Publishing status** to **In production** (no billing/card activation required).
2. **Supabase Dashboard → Authentication → Providers → Google:**
   - Toggle **Enable Sign in with Google** ON and paste your Client ID & Client Secret.

### C. Indian GSTIN Auto-Fill Verification & Fallback
- Test live lookup:
  - `GET https://wacrm-peach-iota.vercel.app/api/gst/lookup?gstin=27AAACT2727Q1ZW`
  - Healthy live lookup returns `"source": "live_api"` with `legalName`, `tradeName`, `stateName`, `pan`, `entityType`, `status`, and `address`.
- **If external GSP API fails or times out (`14s` limit, `maxDuration = 20`):**
  - The route falls back cleanly to `"source": "decoded_gstin"` so registration never breaks—still validating the Mod-36 check digit and decoding `pan`, `stateCode`, `stateName`, and `entityType` offline.

---

## 4. Meta Health, Messaging Limits & Incident Recovery

### Check Meta Health & Message Limit in UI
- Open **Broadcasts** (`/broadcasts`), **Settings → WhatsApp** (`/settings?tab=whatsapp`), or **Settings → IG & Messenger** (`/settings?tab=channels`).
- Click **Check Health** (`GET /api/meta/health`) to inspect:
  - WhatsApp `quality_rating` (`GREEN`, `YELLOW`, `RED`)
  - Meta 24-hour messaging limit (`whatsapp_business_manager_messaging_limit`: `250 / 24h` up to `Unlimited / 24h`)
  - Meta `health_status.can_send_message` (`AVAILABLE`, `LIMITED`, `BLOCKED`) and any asset warnings
  - Live Graph API token probes for connected Facebook Messenger Pages and Instagram Business accounts
  - Monthly workspace broadcast quota remaining

### Common Incidents & Fixes

| Symptom | Likely Cause | Fix |
| :--- | :--- | :--- |
| **"Stored token can't be decrypted"** in WhatsApp Settings | `ENCRYPTION_KEY` rotated or missing in active environment, or token written directly in SQL | Restore original 64-hex `ENCRYPTION_KEY` in Vercel, or click **Reset Configuration** and re-save the Meta Permanent Access Token via UI (`POST /api/whatsapp/config`). |
| **Inbound WhatsApp messages not arriving** | Number saved without `/register`, or Meta App not subscribed to WABA | Open **Settings → WhatsApp → Registration status → Verify with Meta** (`GET /api/whatsapp/config/verify-registration`), then save with your 2-step PIN. |
| **Duplicate `phone_number_id` inbound drop** | Two CRM workspaces configured the same Meta `phone_number_id` | Keep only one workspace linked per `phone_number_id` so webhook routing never drops cross-tenant traffic. |
| **Instagram / Messenger token marked Expired** | Page token invalidated or password changed in Meta | Re-generate Page/IG token in Meta Developers and re-save under **Settings → IG & Messenger**. |
| **External GST name/address missing** | No GSP key set or upstream GSP timeout | Confirm `GSTINCHECK_API_KEY` (or `SANDBOX_API_KEY` / `APPYFLOW_KEY_SECRET`) in Vercel env vars and inspect Vercel runtime logs for `/api/gst/lookup`. |
