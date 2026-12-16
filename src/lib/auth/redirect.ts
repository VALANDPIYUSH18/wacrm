export interface AuthRedirectParams {
  inviteToken?: string | null;
  partnerRef?: string | null;
}

/**
 * Compute the post-authentication destination path within the app.
 * Preserves invite redemption links (`/join/<token>`) and partner
 * referral attribution (`/dashboard?ref=<code>`) across email & OAuth flows.
 */
export function getPostAuthPath({
  inviteToken,
  partnerRef,
}: AuthRedirectParams = {}): string {
  const cleanInvite = inviteToken?.trim();
  if (cleanInvite) {
    return `/join/${encodeURIComponent(cleanInvite)}`;
  }

  const cleanRef = partnerRef?.trim();
  if (cleanRef) {
    return `/dashboard?ref=${encodeURIComponent(cleanRef)}`;
  }

  return '/dashboard';
}

/**
 * Build the Supabase `/auth/callback` URL anchored to the current origin
 * with a sanitized `next` query parameter for PKCE code exchange.
 */
export function buildAuthCallbackUrl(
  origin: string,
  params: AuthRedirectParams = {}
): string {
  const normalizedOrigin = origin.replace(/\/+$/, '');
  const nextPath = getPostAuthPath(params);
  return `${normalizedOrigin}/auth/callback?next=${encodeURIComponent(nextPath)}`;
}
