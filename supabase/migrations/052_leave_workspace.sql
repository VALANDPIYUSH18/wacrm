-- ============================================================
-- 052_leave_workspace.sql
-- Self-service leave_account() RPC allowing non-owner members to leave
-- their shared workspace cleanly and receive a fresh personal workspace.
-- ============================================================

CREATE OR REPLACE FUNCTION public.leave_account()
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_profile_id UUID;
  v_account_id UUID;
  v_role account_role_enum;
  v_full_name TEXT;
  v_email TEXT;
  v_new_account_id UUID;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized' USING ERRCODE = '42501';
  END IF;

  SELECT id, account_id, account_role, full_name, email
  INTO v_profile_id, v_account_id, v_role, v_full_name, v_email
  FROM profiles
  WHERE user_id = v_user_id;

  IF v_account_id IS NULL THEN
    RAISE EXCEPTION 'Caller has no account' USING ERRCODE = '42501';
  END IF;

  IF v_role = 'owner' THEN
    RAISE EXCEPTION 'Account owners cannot leave directly; transfer ownership to another member first'
      USING ERRCODE = '22023';
  END IF;

  -- Provision a fresh personal workspace for the departing user
  INSERT INTO accounts (name, owner_user_id)
  VALUES (
    COALESCE(NULLIF(trim(v_full_name), ''), v_email, 'My account'),
    v_user_id
  )
  RETURNING id INTO v_new_account_id;

  UPDATE profiles
  SET account_id = v_new_account_id,
      account_role = 'owner'
  WHERE user_id = v_user_id;

  -- Record departure on the previous workspace's audit trail
  INSERT INTO audit_logs (account_id, actor_id, action, entity_type, entity_id, details)
  VALUES (
    v_account_id,
    v_profile_id,
    'member.left',
    'profile',
    v_user_id::text,
    jsonb_build_object('previous_role', v_role::text)
  );

  RETURN v_new_account_id;
END;
$$;

ALTER FUNCTION public.leave_account() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.leave_account() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.leave_account() TO authenticated;
