-- ============================================================
-- 046_free_trial_growth.sql — Auto-provision 14-Day Growth Trial on Signup
-- ============================================================

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_full_name TEXT;
  v_account_id UUID;
BEGIN
  v_full_name := COALESCE(NEW.raw_user_meta_data->>'full_name', '');

  INSERT INTO public.accounts (name, owner_user_id)
  VALUES (COALESCE(NULLIF(v_full_name, ''), NEW.email, 'My account'), NEW.id)
  RETURNING id INTO v_account_id;

  INSERT INTO public.profiles (user_id, full_name, email, account_id, account_role)
  VALUES (NEW.id, v_full_name, NEW.email, v_account_id, 'owner');

  -- Auto-start a 14-day Growth trial so prospects can test Inbox, Flows, Broadcasts & AI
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

-- Ensure any existing account without a subscription row receives a 14-day Growth trial
INSERT INTO public.subscriptions (
  account_id,
  plan_tier,
  status,
  current_period_start,
  current_period_end
)
SELECT
  id,
  'growth',
  'trialing',
  NOW(),
  NOW() + INTERVAL '14 days'
FROM public.accounts
ON CONFLICT (account_id) DO NOTHING;
