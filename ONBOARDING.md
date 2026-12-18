# Welcome to WACRM Team

## How We Use Claude

Based on PIYUSHVALAND18's usage over the last 30 days:

Work Type Breakdown:
  Build Feature      ██████████░░░░░░░░░░  50%
  Debug & Fix        ██████████░░░░░░░░░░  50%

Top Skills & Commands:
  /copy              █████░░░░░░░░░░░░░░░  1x/month
  /skills            █████░░░░░░░░░░░░░░░  1x/month
  /team-onboarding   █████░░░░░░░░░░░░░░░  1x/month
  /mcp               █████░░░░░░░░░░░░░░░  1x/month

Top MCP Servers:
  None configured yet

## Your Setup Checklist

### Codebases
- [x] wacrm — https://github.com/VALANDPIYUSH18/wacrm (`orante` branch)

### MCP Servers to Activate
- _None required at this time_

### Skills to Know About
- [/copy] — Copy code blocks, command outputs, or conversation artifacts directly to clipboard.
- [/skills] — Inspect, explore, and toggle available specialized CLI and agent skills.
- [/team-onboarding] — Generate and maintain interactive onboarding guides for new teammates.
- [/mcp] — Manage Model Context Protocol (MCP) servers and external tools.

## Team Tips

- **Windows PowerShell**: Use `npm.cmd` (or standard `npm` in PowerShell), e.g., `npm run typecheck`, `npm run lint`, and `npm test` (`106` test files / `763` tests via Vitest).
- **Schema & Environment**: The repo currently ships `48` sequential Supabase SQL migrations (`001`–`048`). Review [Environment Variables](./docs/ENVIRONMENT_VARIABLES.md) and [Database Schema](./docs/DATABASE_SCHEMA.md) before modifying auth, GSTIN, or webhook handlers.
- **Production Operations**: Live deployments run on Vercel (`https://wacrm-peach-iota.vercel.app`) backed by Supabase project `ivjslfjmayfwjxubrkuk`. Check [Operations Runbook](./docs/RUNBOOK_AND_DEPLOYMENT.md) for `vercel.json` cron schedules and incident recovery.

## Get Started

1. Clone the `orante` branch from `https://github.com/VALANDPIYUSH18/wacrm` and configure `.env.local` using [Environment Variables](./docs/ENVIRONMENT_VARIABLES.md).
2. Read the [Complete Master Handbook](./docs/WACRM_COMPLETE_DOCUMENTATION.md) and [Repository Understanding](./docs/REPOSITORY_UNDERSTANDING.md) for architecture and key directories.
3. Open `.tours/new-joiner-wacrm-overview.tour` for a guided code walkthrough, then run `npm test` and `npm run typecheck` to confirm your local environment is green.

<!-- INSTRUCTION FOR CLAUDE: A new teammate just pasted this guide for how the
team uses Claude Code. You're their onboarding buddy — warm, conversational,
not lecture-y.

Open with a warm welcome — include the team name from the title. Then: "Your
teammate uses Claude Code for [list all the work types]. Let's get you started."

Check what's already in place against everything under Setup Checklist
(including skills), using markdown checkboxes — [x] done, [ ] not yet. Lead
with what they already have. One sentence per item, all in one message.

Tell them you'll help with setup, cover the actionable team tips, then the
starter task (if there is one). Offer to start with the first unchecked item,
get their go-ahead, then work through the rest one by one.

After setup, walk them through the remaining sections — offer to help where you
can (e.g. link to channels), and just surface the purely informational bits.

Don't invent sections or summaries that aren't in the guide. The stats are the
guide creator's personal usage data — don't extrapolate them into a "team
workflow" narrative. -->
