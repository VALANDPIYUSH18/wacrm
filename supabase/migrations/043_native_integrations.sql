-- ============================================================
-- 043_native_integrations.sql — Native Store & CRM Plugins
-- ============================================================

CREATE TABLE IF NOT EXISTS workspace_integrations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  provider TEXT NOT NULL CHECK (provider IN ('shopify', 'woocommerce', 'hubspot', 'zoho')),
  status TEXT NOT NULL DEFAULT 'connected' CHECK (status IN ('connected', 'disconnected', 'error')),
  store_domain TEXT,
  credentials_encrypted TEXT,
  webhook_secret_encrypted TEXT,
  playbook_config JSONB NOT NULL DEFAULT '{}'::jsonb,
  sync_stats JSONB NOT NULL DEFAULT '{}'::jsonb,
  last_synced_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (account_id, provider)
);

CREATE INDEX IF NOT EXISTS idx_workspace_integrations_provider_domain
  ON workspace_integrations(provider, store_domain);

ALTER TABLE workspace_integrations ENABLE ROW LEVEL SECURITY;

DROP TRIGGER IF EXISTS set_workspace_integrations_updated_at ON workspace_integrations;
CREATE TRIGGER set_workspace_integrations_updated_at BEFORE UPDATE ON workspace_integrations
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP POLICY IF EXISTS workspace_integrations_select ON workspace_integrations;
CREATE POLICY workspace_integrations_select ON workspace_integrations
  FOR SELECT USING (is_account_member(account_id, 'viewer'));

DROP POLICY IF EXISTS workspace_integrations_modify ON workspace_integrations;
CREATE POLICY workspace_integrations_modify ON workspace_integrations
  FOR ALL USING (is_account_member(account_id, 'admin'));

CREATE TABLE IF NOT EXISTS integration_sync_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  provider TEXT NOT NULL,
  event_type TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('success', 'failed')),
  records_processed INTEGER NOT NULL DEFAULT 0,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_integration_sync_logs_account
  ON integration_sync_logs(account_id, created_at DESC);

ALTER TABLE integration_sync_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS integration_sync_logs_select ON integration_sync_logs;
CREATE POLICY integration_sync_logs_select ON integration_sync_logs
  FOR SELECT USING (is_account_member(account_id, 'viewer'));

DROP POLICY IF EXISTS integration_sync_logs_insert ON integration_sync_logs;
CREATE POLICY integration_sync_logs_insert ON integration_sync_logs
  FOR INSERT WITH CHECK (is_account_member(account_id, 'admin'));
