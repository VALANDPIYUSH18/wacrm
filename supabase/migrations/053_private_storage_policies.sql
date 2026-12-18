-- ============================================================
-- 053_private_storage_policies.sql
-- Security Hardening (#808 / #809 / #811):
-- Restrict chat-media and flow-media buckets to private account-scoped access
-- so tenants cannot list or fetch another business's uploaded media objects.
-- Outbound WhatsApp/Flow sends mint short-lived signed URLs on demand.
-- ============================================================

UPDATE storage.buckets
SET public = FALSE
WHERE id IN ('chat-media', 'flow-media');

-- 1. Replace broad public SELECT policy on chat-media with account-scoped SELECT
DROP POLICY IF EXISTS "Chat media is publicly readable" ON storage.objects;
DROP POLICY IF EXISTS "Members can read own chat media" ON storage.objects;
CREATE POLICY "Members can read own chat media"
  ON storage.objects FOR SELECT
  USING (
    bucket_id = 'chat-media'
    AND EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.user_id = auth.uid()
        AND ('account-' || p.account_id::text) = (storage.foldername(name))[1]
    )
  );

-- 2. Replace broad public SELECT policy on flow-media with account-scoped SELECT
DROP POLICY IF EXISTS "Flow media is publicly readable" ON storage.objects;
DROP POLICY IF EXISTS "Members can read own flow media" ON storage.objects;
CREATE POLICY "Members can read own flow media"
  ON storage.objects FOR SELECT
  USING (
    bucket_id = 'flow-media'
    AND EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.user_id = auth.uid()
        AND ('account-' || p.account_id::text) = (storage.foldername(name))[1]
    )
  );
