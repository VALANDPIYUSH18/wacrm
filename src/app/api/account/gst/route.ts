import { NextResponse } from 'next/server';
import { requireRole, toErrorResponse } from '@/lib/auth/account';
import {
  checkRateLimit,
  rateLimitResponse,
  RATE_LIMITS,
} from '@/lib/rate-limit';
import { decodeGstinMetadata, validateGstin } from '@/lib/gst/gstin';
import { lookupGstin } from '@/lib/gst/lookup';

export const maxDuration = 20;

interface SaveGstBody {
  gstin?: unknown;
  businessName?: unknown;
  legalName?: unknown;
  tradeName?: unknown;
  address?: unknown;
  stateName?: unknown;
  taxpayerType?: unknown;
  entityType?: unknown;
  status?: unknown;
  registrationDate?: unknown;
  autoFetch?: unknown;
}

function optStr(val: unknown, maxLen: number): string | null {
  if (typeof val !== 'string') return null;
  const trimmed = val.trim();
  return trimmed ? trimmed.slice(0, maxLen) : null;
}

/**
 * POST /api/account/gst
 *
 * Updates the caller's workspace (`accounts`) business & GST profile.
 * Used during first-time onboarding (especially Google OAuth signups) and
 * from Settings → Profile.
 */
export async function POST(request: Request) {
  try {
    const ctx = await requireRole('admin');

    const limit = checkRateLimit(
      `admin:gst:${ctx.userId}`,
      RATE_LIMITS.adminAction
    );
    if (!limit.success) return rateLimitResponse(limit);

    const body = (await request.json().catch(() => null)) as SaveGstBody | null;
    if (!body) {
      return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
    }

    const rawGstin = optStr(body.gstin, 20);
    const businessName = optStr(body.businessName, 120);
    let legalName = optStr(body.legalName, 180);
    let tradeName = optStr(body.tradeName, 180);
    let address = optStr(body.address, 400);
    let stateName = optStr(body.stateName, 100);
    let taxpayerType = optStr(body.taxpayerType, 80);
    let entityType = optStr(body.entityType, 100);
    let gstStatus = optStr(body.status, 40);
    let registrationDate = optStr(body.registrationDate, 40);
    let stateCode: string | null = null;
    let pan: string | null = null;
    let gstin: string | null = null;
    let verifiedLive = false;

    if (rawGstin) {
      const check = validateGstin(rawGstin);
      if (!check.valid) {
        return NextResponse.json(
          { error: check.error || 'Invalid GSTIN' },
          { status: 400 }
        );
      }
      gstin = check.normalized;

      const fetched =
        body.autoFetch === false
          ? { ok: true, profile: decodeGstinMetadata(gstin, false) ?? undefined }
          : await lookupGstin(gstin);

      const profile = fetched.profile;
      if (profile) {
        pan = profile.pan;
        stateCode = profile.stateCode;
        stateName = stateName ?? profile.stateName;
        entityType = entityType ?? profile.entityType;
        legalName = legalName ?? profile.legalName;
        tradeName = tradeName ?? profile.tradeName;
        address = address ?? profile.address;
        gstStatus = gstStatus ?? profile.status;
        taxpayerType = taxpayerType ?? profile.taxpayerType;
        registrationDate = registrationDate ?? profile.registrationDate;
        verifiedLive = profile.source === 'live_api';
      }
    }

    const nextAccountName =
      tradeName || businessName || legalName || null;

    const updates: Record<string, unknown> = {
      gstin,
      gst_legal_name: legalName,
      gst_trade_name: tradeName ?? businessName,
      gst_pan: pan,
      gst_state: stateName,
      gst_state_code: stateCode,
      gst_address: address,
      gst_status: gstStatus,
      gst_taxpayer_type: taxpayerType,
      gst_entity_type: entityType,
      gst_registration_date: registrationDate,
      gst_verified_at: gstin ? new Date().toISOString() : null,
    };

    if (nextAccountName) {
      updates.name = nextAccountName.slice(0, 80);
    }
    if (gstin) {
      updates.default_currency = 'INR';
    }

    const { data: updatedAccount, error } = await ctx.supabase
      .from('accounts')
      .update(updates)
      .eq('id', ctx.accountId)
      .select(
        'id, name, default_currency, gstin, gst_legal_name, gst_trade_name, gst_pan, gst_state, gst_state_code, gst_address, gst_status, gst_taxpayer_type, gst_entity_type, gst_registration_date, gst_verified_at'
      )
      .single();

    if (error) {
      console.error('[POST /api/account/gst] update error:', error);
      return NextResponse.json(
        { error: 'Failed to save workspace GST profile' },
        { status: 500 }
      );
    }

    return NextResponse.json({
      account: updatedAccount,
      verifiedLive,
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}
