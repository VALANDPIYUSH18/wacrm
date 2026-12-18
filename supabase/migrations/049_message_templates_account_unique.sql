-- ============================================================
-- 049_message_templates_account_unique.sql
-- Scope WhatsApp message_templates uniqueness to (account_id, name, language)
-- instead of (user_id, name, language) so teammates in the same workspace
-- share one canonical template catalog without shadowing or conflicts.
-- ============================================================

-- 1. If two teammates in the same account previously created rows with the
--    same (account_id, name, language), keep the most recently updated row.
DELETE FROM message_templates a
USING message_templates b
WHERE a.account_id = b.account_id
  AND a.name = b.name
  AND a.language = b.language
  AND (
    a.updated_at < b.updated_at
    OR (a.updated_at = b.updated_at AND a.created_at < b.created_at)
    OR (a.updated_at = b.updated_at AND a.created_at = b.created_at AND a.id < b.id)
  );

-- 2. Replace legacy per-user unique index with account-scoped unique index.
DROP INDEX IF EXISTS message_templates_user_name_language_key;

CREATE UNIQUE INDEX IF NOT EXISTS message_templates_account_name_language_key
  ON message_templates (account_id, name, language);
