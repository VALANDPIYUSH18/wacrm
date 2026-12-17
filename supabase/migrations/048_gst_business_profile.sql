-- ============================================================
-- 048_gst_business_profile.sql — Business GSTIN Profile on Accounts
-- ============================================================
-- Stores Indian GSTIN & business registration metadata on `accounts`,
-- and updates `handle_new_user()` so signups providing GST metadata
-- automatically populate the workspace profile and set default_currency = 'INR'.

ALTER TABLE accounts
  ADD COLUMN IF NOT EXISTS gstin TEXT,
  ADD COLUMN IF NOT EXISTS gst_legal_name TEXT,
  ADD COLUMN IF NOT EXISTS gst_trade_name TEXT,
  ADD COLUMN IF NOT EXISTS gst_pan TEXT,
  ADD COLUMN IF NOT EXISTS gst_state TEXT,
  ADD COLUMN IF NOT EXISTS gst_state_code TEXT,
  ADD COLUMN IF NOT EXISTS gst_address TEXT,
  ADD COLUMN IF NOT EXISTS gst_status TEXT,
  ADD COLUMN IF NOT EXISTS gst_taxpayer_type TEXT,
  ADD COLUMN IF NOT EXISTS gst_entity_type TEXT,
  ADD COLUMN IF NOT EXISTS gst_registration_date TEXT,
  ADD COLUMN IF NOT EXISTS gst_verified_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_accounts_gstin
  ON accounts(gstin)
  WHERE gstin IS NOT NULL;

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_full_name TEXT;
  v_gstin TEXT;
  v_legal_name TEXT;
  v_trade_name TEXT;
  v_pan TEXT;
  v_state TEXT;
  v_state_code TEXT;
  v_address TEXT;
  v_status TEXT;
  v_taxpayer_type TEXT;
  v_entity_type TEXT;
  v_reg_date TEXT;
  v_verified_at TIMESTAMPTZ;
  v_account_name TEXT;
  v_currency TEXT;
  v_account_id UUID;
BEGIN
  v_full_name := COALESCE(
    NULLIF(TRIM(NEW.raw_user_meta_data->>'full_name'), ''),
    NULLIF(TRIM(NEW.raw_user_meta_data->>'name'), ''),
    ''
  );

  v_gstin := UPPER(NULLIF(TRIM(NEW.raw_user_meta_data->>'gstin'), ''));
  v_legal_name := NULLIF(TRIM(NEW.raw_user_meta_data->>'gst_legal_name'), '');
  v_trade_name := NULLIF(TRIM(NEW.raw_user_meta_data->>'gst_trade_name'), '');
  v_pan := UPPER(NULLIF(TRIM(NEW.raw_user_meta_data->>'gst_pan'), ''));
  v_state := NULLIF(TRIM(NEW.raw_user_meta_data->>'gst_state'), '');
  v_state_code := NULLIF(TRIM(NEW.raw_user_meta_data->>'gst_state_code'), '');
  v_address := NULLIF(TRIM(NEW.raw_user_meta_data->>'gst_address'), '');
  v_status := NULLIF(TRIM(NEW.raw_user_meta_data->>'gst_status'), '');
  v_taxpayer_type := NULLIF(TRIM(NEW.raw_user_meta_data->>'gst_taxpayer_type'), '');
  v_entity_type := NULLIF(TRIM(NEW.raw_user_meta_data->>'gst_entity_type'), '');
  v_reg_date := NULLIF(TRIM(NEW.raw_user_meta_data->>'gst_registration_date'), '');

  IF (NEW.raw_user_meta_data->>'gst_verified') = 'true' THEN
    v_verified_at := NOW();
  END IF;

  v_account_name := COALESCE(
    v_trade_name,
    v_legal_name,
    NULLIF(v_full_name, ''),
    NEW.email,
    'My account'
  );

  v_currency := CASE WHEN v_gstin IS NOT NULL THEN 'INR' ELSE 'USD' END;

  INSERT INTO public.accounts (
    name,
    owner_user_id,
    default_currency,
    gstin,
    gst_legal_name,
    gst_trade_name,
    gst_pan,
    gst_state,
    gst_state_code,
    gst_address,
    gst_status,
    gst_taxpayer_type,
    gst_entity_type,
    gst_registration_date,
    gst_verified_at
  )
  VALUES (
    v_account_name,
    NEW.id,
    v_currency,
    v_gstin,
    v_legal_name,
    v_trade_name,
    v_pan,
    v_state,
    v_state_code,
    v_address,
    v_status,
    v_taxpayer_type,
    v_entity_type,
    v_reg_date,
    v_verified_at
  )
  RETURNING id INTO v_account_id;

  INSERT INTO public.profiles (user_id, full_name, email, account_id, account_role)
  VALUES (
    NEW.id,
    COALESCE(NULLIF(v_full_name, ''), v_trade_name, v_legal_name, ''),
    NEW.email,
    v_account_id,
    'owner'
  );

  INSERT INTO public.subscriptions (
    account_id,
    plan_tier,
    status,
    current_period_start,
    current_period_end
  )
  VALUES (
    v_account_id,
    'growth',
    'trialing',
    NOW(),
    NOW() + INTERVAL '14 days'
  )
  ON CONFLICT (account_id) DO NOTHING;

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'Failed to bootstrap account/profile for user %: %', NEW.id, SQLERRM;
  RETURN NEW;
END;
$$;
