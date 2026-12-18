# WACRM User & Admin Quick-Start Guide

Welcome to **WACRM** (`https://wacrm-peach-iota.vercel.app`)—your multi-channel WhatsApp, Instagram, Messenger, AI, and Payment CRM workspace.

---

## 1. Create Your Account (Email or Google + GST Auto-Fill)
1. Go to **`/signup`** (`https://wacrm-peach-iota.vercel.app/signup`).
2. *(Optional for Indian Businesses)* Enter your **15-character GSTIN** (e.g., `27AABCU9603R1ZM`):
   - WACRM validates your GSTIN automatically and fills **Legal Name**, **Business / Trade Name**, **PAN**, **State**, **Entity Type**, and **Address**, while setting your workspace currency to **INR (`₹`)**.
3. Sign up either with **Email & Password** or click **Sign up with Google**.
4. Every new workspace starts automatically with a **14-day Growth Free Trial** (full Inbox, Flows, AI Copilot, Broadcasts & Catalog—no credit card needed).

---

## 2. 2-Minute Workspace Onboarding
On your first login to **`/dashboard`**, the **Workspace Setup Guide** modal opens:
- **Step 1 (Business Profile):** Confirm your Business Name, GSTIN (auto-fills if you signed in via Google), and Primary Industry.
- **Step 2 (Connect WhatsApp):** Jump to **Settings → WhatsApp** for 2-click Meta Embedded Signup or direct Phone Number ID + Permanent Token entry.
- **Step 3 (Contacts & Products):** Import a CSV contact list or add catalog items.
- **Step 4 (Instant Sandbox Demo):** Click **Load Sample Demo Data** to populate sample contacts, chats, pipeline deals, and catalog items in one click so you can test immediately.

*(You can also view or update your GSTIN & business address anytime in **Settings → Your profile → Business & GST Profile**.)*

---

## 3. Check Meta Account Health & 24h Message Limits
Before launching any campaign:
1. Open **Broadcasts** (`/broadcasts`) or **Settings → WhatsApp** (`/settings?tab=whatsapp`).
2. Look at the **Meta Account Health & Message Limits** panel (click **Check Health** anytime to refresh live):
   - **Quality Rating:** `High (Green)`, `Medium (Yellow)`, or `Low (Red)`.
   - **Meta 24h Message Limit:** Your current daily unique recipient tier (`250 / 24h`, `2,000 / 24h`, `10,000 / 24h`, `100,000 / 24h`, or `Unlimited / 24h`).
   - **Sending Status:** `AVAILABLE`, `LIMITED`, or `BLOCKED` (with Meta's exact warning if billing/verification needs attention).
   - **Workspace Broadcast Quota:** Monthly CRM campaigns used vs plan limit.
   - **Facebook & IG Health:** Shows whether your connected Facebook Messenger Page & Instagram tokens are active or expired.

---

## 4. Daily Team Workflows
- **Omnichannel Inbox (`/inbox`):** Reply to WhatsApp, Instagram DMs, and Facebook Messenger from one inbox, leave internal notes, use `/` canned replies, snooze threads, or click **✨ Draft with AI**.
  - *Note:* Names you manually save on contacts in `/contacts` are preserved—incoming WhatsApp profile changes will not overwrite them.
- **In-Chat Payments (`/products`, `/orders`, `/inbox`):** Attach products inside a WhatsApp chat to generate a 1-tap **Razorpay / Stripe Payment Link**; orders auto-mark paid when completed.
- **Visual Chatbots & AI Knowledge (`/flows`, `/agents`):** Build no-code button/menu flows visually or upload company FAQs so AI answers customers 24/7.
- **Broadcasts & Drips (`/broadcasts`, `/campaigns`):** Send Meta-approved templates to filtered segments and track delivery, reads, replies, and link clicks (`/r/[code]`).
- **Team Roles & Invites (`Settings → Team members`):** Invite staff via `/join/<token>` with `Admin`, `Agent`, or `Viewer` permissions.
- **Partner Program (`/partner`):** Generate your `?ref=CODE` signup link and track referred businesses and commission payouts.
