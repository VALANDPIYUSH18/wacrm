-- ============================================================
-- 051_contacts_referral_source.sql
-- Track lead acquisition / referral_source per contact
-- (e.g. whatsapp_inbound, ctwa_ad, instagram_dm, messenger, csv_import, manual, api, shopify, woocommerce).
-- ============================================================

ALTER TABLE contacts
  ADD COLUMN IF NOT EXISTS referral_source TEXT;

UPDATE contacts
SET referral_source = CASE
  WHEN ad_source_id IS NOT NULL OR ad_ctwa_clid IS NOT NULL THEN 'ctwa_ad'
  WHEN instagram_scoped_id IS NOT NULL THEN 'instagram_dm'
  WHEN messenger_psid IS NOT NULL THEN 'messenger'
  ELSE NULL
END
WHERE referral_source IS NULL;

CREATE INDEX IF NOT EXISTS idx_contacts_account_referral_source
  ON contacts (account_id, referral_source)
  WHERE referral_source IS NOT NULL;
