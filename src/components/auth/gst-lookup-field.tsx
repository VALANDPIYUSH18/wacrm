'use client';

import { useCallback, useRef, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  CircleAlert,
  Loader2,
  MapPin,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import {
  normalizeGstin,
  validateGstin,
  type GstProfileData,
} from '@/lib/gst/gstin';

interface GstLookupFieldProps {
  value: string;
  onChange: (gstin: string) => void;
  onProfileFetched: (profile: GstProfileData | null) => void;
  initialProfile?: GstProfileData | null;
  disabled?: boolean;
  label?: string;
  compact?: boolean;
}

/**
 * Reusable 15-character GSTIN input with automatic verification & profile fetch.
 * Automatically calls `/api/gst/lookup` once a valid 15-character GSTIN is entered.
 */
export function GstLookupField({
  value,
  onChange,
  onProfileFetched,
  initialProfile = null,
  disabled = false,
  label = 'Business GSTIN (Optional)',
  compact = false,
}: GstLookupFieldProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fetchedProfile, setFetchedProfile] = useState<GstProfileData | null>(null);
  const [cleared, setCleared] = useState(false);
  const lastFetchedRef = useRef<string | null>(initialProfile?.gstin ?? null);

  const profile = cleared ? fetchedProfile : (fetchedProfile ?? initialProfile);

  const runLookup = useCallback(
    async (rawGstin: string) => {
      const normalized = normalizeGstin(rawGstin);
      const check = validateGstin(normalized);
      if (!check.valid) {
        setError(check.error || 'Invalid GSTIN');
        setCleared(true);
        setFetchedProfile(null);
        onProfileFetched(null);
        return;
      }

      setError(null);
      setLoading(true);
      lastFetchedRef.current = normalized;

      try {
        const res = await fetch(
          `/api/gst/lookup?gstin=${encodeURIComponent(normalized)}`
        );
        const data = (await res.json().catch(() => null)) as {
          profile?: GstProfileData;
          error?: string;
        } | null;

        if (!res.ok || !data?.profile) {
          throw new Error(data?.error || 'Could not verify GSTIN');
        }

        setCleared(false);
        setFetchedProfile(data.profile);
        onProfileFetched(data.profile);
      } catch (err) {
        lastFetchedRef.current = null;
        setCleared(true);
        setFetchedProfile(null);
        onProfileFetched(null);
        setError(err instanceof Error ? err.message : 'Failed to fetch GST details');
      } finally {
        setLoading(false);
      }
    },
    [onProfileFetched]
  );

  const handleInputChange = (raw: string) => {
    const normalized = normalizeGstin(raw);
    onChange(normalized);

    if (normalized.length < 15) {
      setError(null);
      if (profile && normalized !== profile.gstin) {
        setCleared(true);
        setFetchedProfile(null);
        onProfileFetched(null);
      }
      lastFetchedRef.current = null;
      return;
    }

    const check = validateGstin(normalized);
    if (!check.valid) {
      setError(check.error || 'Invalid GSTIN');
      setCleared(true);
      setFetchedProfile(null);
      onProfileFetched(null);
      return;
    }

    if (lastFetchedRef.current !== normalized) {
      void runLookup(normalized);
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <Label htmlFor="gstin-input" className="text-foreground text-xs font-medium">
          {label}
        </Label>
        {profile && (
          <Badge
            variant="outline"
            className="text-[10px] font-medium border-emerald-500/30 bg-emerald-500/10 text-emerald-500 gap-1"
          >
            <ShieldCheck className="h-3 w-3" />
            {profile.source === 'live_api' ? 'GST Portal Fetched' : 'GSTIN Verified'}
          </Badge>
        )}
      </div>

      <div className="flex gap-2">
        <Input
          id="gstin-input"
          type="text"
          value={value}
          onChange={(e) => handleInputChange(e.target.value)}
          placeholder="27AABCU9603R1ZM"
          maxLength={15}
          disabled={disabled || loading}
          className="font-mono uppercase tracking-wider border-border bg-muted text-foreground placeholder:text-muted-foreground focus-visible:border-primary focus-visible:ring-primary/20"
        />
        <Button
          type="button"
          variant="outline"
          size="default"
          disabled={disabled || loading || value.length < 15}
          onClick={() => void runLookup(value)}
          className="shrink-0 gap-1.5 border-border"
        >
          {loading ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Search className="h-3.5 w-3.5" />
          )}
          <span className="hidden sm:inline">{loading ? 'Fetching...' : 'Fetch'}</span>
        </Button>
      </div>

      {!error && !profile && value.length > 0 && value.length < 15 && (
        <p className="text-[11px] text-muted-foreground">
          Enter all 15 characters ({value.length}/15) to auto-fetch business details.
        </p>
      )}

      {error && (
        <p className="flex items-start gap-1.5 text-xs text-red-400">
          <CircleAlert className="h-3.5 w-3.5 shrink-0 mt-0.5" />
          <span>{error}</span>
        </p>
      )}

      {profile && (
        <div
          className={`rounded-lg border border-emerald-500/25 bg-emerald-500/5 ${
            compact ? 'p-2.5 text-[11px]' : 'p-3 text-xs'
          } space-y-1.5`}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-1.5 font-semibold text-foreground">
              <Building2 className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
              <span>
                {profile.tradeName ||
                  profile.legalName ||
                  `${profile.entityType || 'Registered Business'} (${profile.stateName || profile.stateCode})`}
              </span>
            </div>
            {profile.status && (
              <Badge variant="outline" className="text-[10px] shrink-0">
                {profile.status}
              </Badge>
            )}
          </div>

          {profile.legalName && profile.legalName !== profile.tradeName && (
            <p className="text-muted-foreground">
              Legal Name: <span className="text-foreground">{profile.legalName}</span>
            </p>
          )}

          <div className="flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground">
            <span>
              PAN: <strong className="font-mono text-foreground">{profile.pan}</strong>
            </span>
            <span>
              State:{' '}
              <strong className="text-foreground">
                {profile.stateName ?? 'Unknown'} ({profile.stateCode})
              </strong>
            </span>
            {profile.entityType && (
              <span>
                Type: <strong className="text-foreground">{profile.entityType}</strong>
              </span>
            )}
          </div>

          {profile.address && (
            <p className="flex items-start gap-1 text-muted-foreground">
              <MapPin className="h-3 w-3 shrink-0 mt-0.5" />
              <span>{profile.address}</span>
            </p>
          )}

          {profile.warning && (
            <p className="flex items-start gap-1 text-[11px] text-amber-500 dark:text-amber-300 pt-0.5">
              <CheckCircle2 className="h-3 w-3 shrink-0 mt-0.5" />
              <span>{profile.warning}</span>
            </p>
          )}
        </div>
      )}
    </div>
  );
}
