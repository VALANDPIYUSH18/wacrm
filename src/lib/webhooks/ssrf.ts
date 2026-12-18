// ============================================================
// SSRF guard + DNS-rebinding pinned HTTP/HTTPS transport for outbound webhooks.
//
// `resolvePublicTarget` resolves DNS and verifies every returned address is
// publicly routable (rejecting loopback, RFC1918, link-local, ULA, CGNAT,
// and reserved ranges). `pinnedPost` then binds that exact verified IP into
// Node's TCP socket `lookup` hook while preserving TLS SNI (`servername`)
// and Host headers—blocking DNS-rebinding TOCTOU windows cleanly.
// ============================================================

import { lookup } from 'node:dns/promises';
import http from 'node:http';
import https from 'node:https';
import { isIP } from 'node:net';

export interface PinnedTarget {
  url: URL;
  hostname: string;
  address: string;
  family: 4 | 6;
}

/** True for loopback / private / link-local / reserved IPv4 or IPv6. */
export function isPrivateOrReservedIp(ip: string): boolean {
  const v4 = ip.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (v4) {
    const a = Number(v4[1]);
    const b = Number(v4[2]);
    if (a === 0) return true; // "this" network
    if (a === 10) return true; // private
    if (a === 127) return true; // loopback
    if (a === 169 && b === 254) return true; // link-local + cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true; // private
    if (a === 192 && b === 168) return true; // private
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
    return false;
  }

  const v6 = ip.toLowerCase().replace(/^\[|\]$/g, '');
  if (v6 === '::1' || v6 === '::') return true; // loopback / unspecified
  if (v6.startsWith('fe8') || v6.startsWith('fe9') || v6.startsWith('fea') || v6.startsWith('feb'))
    return true; // fe80::/10 link-local
  if (v6.startsWith('fc') || v6.startsWith('fd')) return true; // fc00::/7 ULA
  const mapped = v6.match(/::ffff:(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})$/);
  if (mapped) return isPrivateOrReservedIp(mapped[1]); // IPv4-mapped
  return false;
}

/**
 * Resolve `rawUrl` and pin a verified public IPv4/IPv6 target, or return `null`
 * if malformed, non-HTTP(S), or resolving to any private/reserved IP.
 */
export async function resolvePublicTarget(rawUrl: string): Promise<PinnedTarget | null> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return null;
  }

  const host = parsed.hostname.replace(/^\[|\]$/g, '');
  if (!host) return null;

  const ipFamily = isIP(host);
  if (ipFamily === 4 || ipFamily === 6) {
    if (isPrivateOrReservedIp(host)) return null;
    return {
      url: parsed,
      hostname: host,
      address: host,
      family: ipFamily,
    };
  }

  const lower = host.toLowerCase();
  if (
    lower === 'localhost' ||
    lower.endsWith('.localhost') ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal')
  ) {
    return null;
  }

  try {
    const results = await lookup(host, { all: true });
    if (results.length === 0) return null;
    if (!results.every((r) => !isPrivateOrReservedIp(r.address))) {
      return null;
    }
    const chosen = results[0];
    return {
      url: parsed,
      hostname: host,
      address: chosen.address,
      family: chosen.family === 6 ? 6 : 4,
    };
  } catch {
    return null; // unresolvable -> not deliverable
  }
}

/**
 * True if `rawUrl`'s host resolves only to publicly-routable address(es).
 */
export async function isDeliverableUrl(rawUrl: string): Promise<boolean> {
  return (await resolvePublicTarget(rawUrl)) !== null;
}

/**
 * Execute an HTTP(S) POST pinned directly to `target.address` (prevents DNS rebinding)
 * with no redirect following (`3xx` returns `{ ok: false, status }`).
 */
export async function pinnedPost(
  target: PinnedTarget,
  options: {
    headers: Record<string, string>;
    body: string;
    timeoutMs: number;
  }
): Promise<{ ok: boolean; status: number }> {
  const isHttps = target.url.protocol === 'https:';
  const transport = isHttps ? https : http;
  const port = target.url.port
    ? Number(target.url.port)
    : isHttps
      ? 443
      : 80;
  const path = `${target.url.pathname}${target.url.search}` || '/';

  return new Promise((resolve, reject) => {
    const req = transport.request(
      {
        hostname: target.hostname,
        port,
        path,
        method: 'POST',
        headers: {
          ...options.headers,
          Host: target.url.host,
          'Content-Length': Buffer.byteLength(options.body, 'utf8'),
        },
        ...(isHttps ? { servername: target.hostname } : {}),
        // Pin the already-validated public IP directly into the socket lookup
        lookup: ((
          _hostname: string,
          optsOrCb: unknown,
          maybeCb?: (
            err: NodeJS.ErrnoException | null,
            address: string | { address: string; family: number }[],
            family?: number
          ) => void
        ) => {
          const cb = typeof optsOrCb === 'function' ? optsOrCb : maybeCb;
          const opts = typeof optsOrCb === 'object' && optsOrCb !== null
            ? (optsOrCb as { all?: boolean })
            : {};
          if (!cb) return;
          if (opts.all) {
            (cb as (err: null, addresses: { address: string; family: number }[]) => void)(
              null,
              [{ address: target.address, family: target.family }]
            );
          } else {
            (cb as (err: null, address: string, family: number) => void)(
              null,
              target.address,
              target.family
            );
          }
        }) as unknown as typeof import('node:dns').lookup,
        timeout: options.timeoutMs,
      },
      (res) => {
        res.resume(); // Drain response body
        const status = res.statusCode ?? 500;
        resolve({ ok: status >= 200 && status < 300, status });
      }
    );

    req.on('timeout', () => {
      req.destroy(new Error(`Webhook request timed out after ${options.timeoutMs}ms`));
    });
    req.on('error', reject);
    req.write(options.body);
    req.end();
  });
}
