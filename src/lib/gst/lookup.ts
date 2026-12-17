import {
  decodeGstinMetadata,
  normalizeGstApiPayload,
  validateGstin,
  type GstProfileData,
} from './gstin';

const LOOKUP_TIMEOUT_MS = 14000;

export interface GstLookupOutcome {
  ok: boolean;
  error?: string;
  profile?: GstProfileData;
}

async function fetchJson(
  url: string,
  init: RequestInit = {}
): Promise<Record<string, unknown> | null> {
  const headers = new Headers(init.headers);
  if (!headers.has('Accept')) {
    headers.set('Accept', 'application/json');
  }
  if (!headers.has('User-Agent')) {
    headers.set('User-Agent', 'Mozilla/5.0 (compatible; WACRM/1.0)');
  }

  const res = await fetch(url, {
    ...init,
    headers,
    signal: AbortSignal.timeout(LOOKUP_TIMEOUT_MS),
    cache: 'no-store',
  });
  if (!res.ok) {
    console.warn(`[gst/lookup] provider HTTP ${res.status} for ${url.replace(/\/check\/[^/]+/, '/check/***')}`);
    return null;
  }
  const json = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  return json;
}

async function lookupViaSandbox(
  gstin: string,
  apiKey: string,
  apiSecret: string
): Promise<Record<string, unknown> | null> {
  const auth = await fetchJson('https://api.sandbox.co.in/authenticate', {
    method: 'POST',
    headers: {
      'x-api-key': apiKey,
      'x-api-secret': apiSecret,
      'x-api-version': '1.0',
    },
  });

  const accessToken =
    (typeof auth?.access_token === 'string' && auth.access_token) ||
    (auth?.data &&
    typeof auth.data === 'object' &&
    typeof (auth.data as Record<string, unknown>).access_token === 'string'
      ? ((auth.data as Record<string, unknown>).access_token as string)
      : null);

  if (!accessToken) return null;

  return fetchJson('https://api.sandbox.co.in/gst/compliance/public/gstin/search', {
    method: 'POST',
    headers: {
      Authorization: accessToken,
      'x-api-key': apiKey,
      'x-api-version': '1.0',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ gstin }),
  });
}

async function lookupViaConfiguredProvider(
  gstin: string
): Promise<{ configured: boolean; payload: Record<string, unknown> | null }> {
  const sandboxKey = process.env.SANDBOX_API_KEY?.trim();
  const sandboxSecret = process.env.SANDBOX_API_SECRET?.trim();
  if (sandboxKey && sandboxSecret) {
    return {
      configured: true,
      payload: await lookupViaSandbox(gstin, sandboxKey, sandboxSecret),
    };
  }

  const gstinCheckKey = process.env.GSTINCHECK_API_KEY?.trim();
  if (gstinCheckKey) {
    return {
      configured: true,
      payload: await fetchJson(
        `https://sheet.gstincheck.co.in/check/${encodeURIComponent(gstinCheckKey)}/${encodeURIComponent(gstin)}`
      ),
    };
  }

  const appyFlowKey = process.env.APPYFLOW_KEY_SECRET?.trim();
  if (appyFlowKey) {
    return {
      configured: true,
      payload: await fetchJson(
        `https://appyflow.in/api/verifyGST?gstNo=${encodeURIComponent(gstin)}&key_secret=${encodeURIComponent(appyFlowKey)}`
      ),
    };
  }

  const customUrl = process.env.GST_LOOKUP_URL?.trim();
  if (customUrl) {
    const targetUrl = customUrl.includes('{gstin}')
      ? customUrl.replace('{gstin}', encodeURIComponent(gstin))
      : `${customUrl}${customUrl.includes('?') ? '&' : '?'}gstin=${encodeURIComponent(gstin)}`;
    const apiKey = process.env.GST_API_KEY?.trim();
    const headers: Record<string, string> = {};
    if (apiKey) {
      headers.Authorization = `Bearer ${apiKey}`;
      headers['x-api-key'] = apiKey;
    }
    return {
      configured: true,
      payload: await fetchJson(targetUrl, { headers }),
    };
  }

  return { configured: false, payload: null };
}

function isLiveGstLookupConfigured(): boolean {
  return Boolean(
    (process.env.SANDBOX_API_KEY?.trim() &&
      process.env.SANDBOX_API_SECRET?.trim()) ||
      process.env.GSTINCHECK_API_KEY?.trim() ||
      process.env.APPYFLOW_KEY_SECRET?.trim() ||
      process.env.GST_LOOKUP_URL?.trim()
  );
}

/**
 * Validate a 15-character GSTIN and automatically fetch taxpayer profile
 * details from a configured GSP API, falling back gracefully to verified
 * offline GSTIN structural metadata (State, State Code, PAN, Entity Type).
 */
export async function lookupGstin(rawGstin: string): Promise<GstLookupOutcome> {
  const check = validateGstin(rawGstin);
  if (!check.valid) {
    return { ok: false, error: check.error || 'Invalid GSTIN' };
  }

  const configured = isLiveGstLookupConfigured();
  try {
    const providerResult = await lookupViaConfiguredProvider(check.normalized);

    if (providerResult.payload) {
      const normalized = normalizeGstApiPayload(check.normalized, providerResult.payload);
      if (normalized) {
        return { ok: true, profile: normalized };
      }
    }
  } catch (err) {
    console.warn('[gst/lookup] external provider failed:', err);
  }

  const fallback = decodeGstinMetadata(check.normalized, configured);
  if (!fallback) {
    return { ok: false, error: 'Invalid GSTIN' };
  }

  if (configured) {
    fallback.warning =
      'Live GST registry did not return company records for this GSTIN. State, PAN & entity type were auto-filled — you can enter the legal/trade name manually.';
  } else {
    fallback.warning =
      'GSTIN checksum verified! State, PAN & entity type auto-filled. Configure a GSP API key (SANDBOX_API_KEY / GSTINCHECK_API_KEY / APPYFLOW_KEY_SECRET) in env to auto-fetch legal name & address, or enter business name below.';
  }

  return { ok: true, profile: fallback };
}
