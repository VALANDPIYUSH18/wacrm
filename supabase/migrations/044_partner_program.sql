-- ============================================================
-- 044_partner_program.sql — Automated Partner & Reseller Portal
-- ============================================================

CREATE TABLE IF NOT EXISTS partners (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  account_id UUID REFERENCES accounts(id) ON DELETE SET NULL,
  partner_code TEXT NOT NULL UNIQUE,
  company_name TEXT NOT NULL,
  payout_method TEXT NOT NULL DEFAULT 'upi' CHECK (payout_method IN ('upi', 'bank_transfer', 'paypal')),
  payout_details TEXT NOT NULL DEFAULT '',
  commission_rate NUMERIC(5, 2) NOT NULL DEFAULT 20.00 CHECK (commission_rate >= 0 AND commission_rate <= 100),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('pending', 'active', 'paused')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_partners_code ON partners(partner_code);

ALTER TABLE partners ENABLE ROW LEVEL SECURITY;

DROP TRIGGER IF EXISTS set_partners_updated_at ON partners;
CREATE TRIGGER set_partners_updated_at BEFORE UPDATE ON partners
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP POLICY IF EXISTS partners_select_own ON partners;
CREATE POLICY partners_select_own ON partners
  FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS partners_insert_own ON partners;
CREATE POLICY partners_insert_own ON partners
  FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS partners_update_own ON partners;
CREATE POLICY partners_update_own ON partners
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE TABLE IF NOT EXISTS partner_referrals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id UUID NOT NULL REFERENCES partners(id) ON DELETE CASCADE,
  referred_account_id UUID NOT NULL UNIQUE REFERENCES accounts(id) ON DELETE CASCADE,
  partner_code TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'trialing' CHECK (status IN ('trialing', 'converted', 'churned')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_partner_referrals_partner
  ON partner_referrals(partner_id, created_at DESC);

ALTER TABLE partner_referrals ENABLE ROW LEVEL SECURITY;

DROP TRIGGER IF EXISTS set_partner_referrals_updated_at ON partner_referrals;
CREATE TRIGGER set_partner_referrals_updated_at BEFORE UPDATE ON partner_referrals
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP POLICY IF EXISTS partner_referrals_select_own ON partner_referrals;
CREATE POLICY partner_referrals_select_own ON partner_referrals
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM partners p
      WHERE p.id = partner_referrals.partner_id AND p.user_id = auth.uid()
    )
  );

CREATE TABLE IF NOT EXISTS partner_commissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id UUID NOT NULL REFERENCES partners(id) ON DELETE CASCADE,
  referral_id UUID REFERENCES partner_referrals(id) ON DELETE SET NULL,
  account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  plan_tier TEXT NOT NULL,
  gross_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (gross_amount >= 0),
  commission_rate NUMERIC(5, 2) NOT NULL DEFAULT 20.00,
  commission_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (commission_amount >= 0),
  currency TEXT NOT NULL DEFAULT 'INR',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'paid')),
  payout_reference TEXT,
  paid_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_partner_commissions_partner
  ON partner_commissions(partner_id, created_at DESC);

ALTER TABLE partner_commissions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS partner_commissions_select_own ON partner_commissions;
CREATE POLICY partner_commissions_select_own ON partner_commissions
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM partners p
      WHERE p.id = partner_commissions.partner_id AND p.user_id = auth.uid()
    )
  );
