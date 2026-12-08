'use client';

import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import {
  Check,
  Copy,
  Handshake,
  IndianRupee,
  Link2,
  Loader2,
  ShieldAlert,
  Sparkles,
  Users,
  Wallet,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  VALID_PAYOUT_METHODS,
  type PayoutMethod,
} from '@/lib/partners/commission';

interface PartnerProfile {
  id: string;
  partner_code: string;
  company_name: string;
  payout_method: PayoutMethod;
  payout_details: string;
  commission_rate: number;
  status: 'pending' | 'active' | 'paused';
  created_at: string;
}

interface ReferralItem {
  id: string;
  referred_account_id: string;
  partner_code: string;
  status: 'trialing' | 'converted' | 'churned';
  created_at: string;
}

interface CommissionItem {
  id: string;
  account_id: string;
  plan_tier: string;
  gross_amount: number;
  commission_rate: number;
  commission_amount: number;
  currency: string;
  status: 'pending' | 'approved' | 'paid';
  payout_reference: string | null;
  paid_at: string | null;
  created_at: string;
}

export default function PartnerPortalPage() {
  const [loading, setLoading] = useState(true);
  const [migrationPending, setMigrationPending] = useState(false);
  const [partner, setPartner] = useState<PartnerProfile | null>(null);
  const [referrals, setReferrals] = useState<ReferralItem[]>([]);
  const [commissions, setCommissions] = useState<CommissionItem[]>([]);
  const [copied, setCopied] = useState(false);

  // Enroll / Settings state
  const [partnerCode, setPartnerCode] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [payoutMethod, setPayoutMethod] = useState<PayoutMethod>('upi');
  const [payoutDetails, setPayoutDetails] = useState('');
  const [saving, setSaving] = useState(false);

  const loadPartner = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    try {
      const res = await fetch('/api/partner', { cache: 'no-store', signal });
      const data = await res.json();
      if (signal?.aborted) return;
      if (data.migrationPending) {
        setMigrationPending(true);
      }
      if (data.partner) {
        setPartner(data.partner);
        setCompanyName(data.partner.company_name || '');
        setPayoutMethod(data.partner.payout_method || 'upi');
        setPayoutDetails(data.partner.payout_details || '');
      }
      setReferrals(data.referrals || []);
      setCommissions(data.commissions || []);
    } catch {
      if (!signal?.aborted) {
        toast.error('Failed to load Partner Portal');
      }
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    Promise.resolve().then(() => {
      if (!controller.signal.aborted) {
        void loadPartner(controller.signal);
      }
    });
    return () => {
      controller.abort();
    };
  }, [loadPartner]);

  const referralUrl =
    typeof window !== 'undefined' && partner
      ? `${window.location.origin}/signup?ref=${encodeURIComponent(partner.partner_code)}`
      : '';

  const handleCopy = async () => {
    if (!referralUrl) return;
    await navigator.clipboard.writeText(referralUrl);
    setCopied(true);
    toast.success('Referral link copied!');
    setTimeout(() => setCopied(false), 2000);
  };

  const handleEnroll = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch('/api/partner', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          partner_code: partnerCode,
          company_name: companyName,
          payout_method: payoutMethod,
          payout_details: payoutDetails,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to enroll');
      toast.success('Welcome to the WACRM Partner Program!');
      await loadPartner();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Enrollment failed');
    } finally {
      setSaving(false);
    }
  };

  const handleUpdatePayout = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch('/api/partner', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          company_name: companyName,
          payout_method: payoutMethod,
          payout_details: payoutDetails,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Update failed');
      setPartner(data.partner);
      toast.success('Payout preferences updated');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Update failed');
    } finally {
      setSaving(false);
    }
  };

  const activeReferrals = referrals.filter((r) => r.status === 'converted').length;
  const pendingCommission = commissions
    .filter((c) => c.status !== 'paid')
    .reduce((sum, c) => sum + Number(c.commission_amount || 0), 0);
  const paidCommission = commissions
    .filter((c) => c.status === 'paid')
    .reduce((sum, c) => sum + Number(c.commission_amount || 0), 0);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2.5 text-2xl font-bold tracking-tight">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Handshake className="h-5 w-5" />
            </span>
            Partner &amp; Reseller Portal
          </h1>
          <p className="text-muted-foreground mt-1 text-sm">
            Share your referral link, onboard businesses to WACRM, and track automated recurring commissions.
          </p>
        </div>
        {partner && (
          <Badge
            variant={partner.status === 'active' ? 'default' : 'secondary'}
            className="w-fit capitalize"
          >
            {partner.status} Partner · {Number(partner.commission_rate)}% RevShare
          </Badge>
        )}
      </div>

      {migrationPending && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-200">
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />
          <div>
            <p className="font-semibold">Partner Program database tables are pending migration</p>
            <p className="mt-0.5 text-xs text-amber-200/80">
              Run <code className="font-mono">supabase/migrations/044_partner_program.sql</code> in Supabase SQL Editor to enable live referrals and payouts.
            </p>
          </div>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-16">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      ) : !partner ? (
        <Card className="surface-elevated max-w-xl rounded-2xl">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Sparkles className="h-5 w-5 text-primary" />
              Become a WACRM Partner
            </CardTitle>
            <CardDescription>
              Create your unique partner referral code and earn recurring revenue on every workspace you onboard.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleEnroll} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="partner-code">Unique Referral Code</Label>
                <Input
                  id="partner-code"
                  placeholder="e.g. PIYUSH20 or ACMEAGENCY"
                  value={partnerCode}
                  onChange={(e) => setPartnerCode(e.target.value.toUpperCase())}
                  required
                />
                <p className="text-[11px] text-muted-foreground">
                  4–24 uppercase letters/numbers. Your link will look like /signup?ref=CODE.
                </p>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="company-name">Agency / Partner Name</Label>
                <Input
                  id="company-name"
                  placeholder="e.g. GrowthPulse Digital"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  required
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="payout-method">Payout Method</Label>
                  <select
                    id="payout-method"
                    value={payoutMethod}
                    onChange={(e) => setPayoutMethod(e.target.value as PayoutMethod)}
                    className="border-border bg-background h-9 w-full rounded-md border px-2.5 text-sm"
                  >
                    {VALID_PAYOUT_METHODS.map((m) => (
                      <option key={m} value={m}>
                        {m === 'upi' ? 'UPI ID' : m === 'bank_transfer' ? 'Bank Transfer (NEFT/IMPS)' : 'PayPal'}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="payout-details">UPI / Account / PayPal</Label>
                  <Input
                    id="payout-details"
                    placeholder="name@upi or account info"
                    value={payoutDetails}
                    onChange={(e) => setPayoutDetails(e.target.value)}
                  />
                </div>
              </div>
              <Button type="submit" disabled={saving || migrationPending}>
                {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Activate Partner Account
              </Button>
            </form>
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Referral Link Card */}
          <Card className="surface-elevated rounded-2xl">
            <CardContent className="flex flex-col gap-3 pt-6 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-primary">
                  <Link2 className="h-3.5 w-3.5" />
                  Your Referral Signup Link
                </p>
                <p className="mt-1 truncate font-mono text-sm text-foreground">
                  {referralUrl}
                </p>
              </div>
              <Button type="button" onClick={handleCopy} variant="outline" className="shrink-0 gap-2">
                {copied ? <Check className="h-4 w-4 text-emerald-500" /> : <Copy className="h-4 w-4" />}
                {copied ? 'Copied' : 'Copy Link'}
              </Button>
            </CardContent>
          </Card>

          {/* KPI Cards */}
          <div className="grid gap-4 sm:grid-cols-3">
            <Card className="surface-elevated rounded-2xl">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-xs uppercase text-muted-foreground">
                  Referred Workspaces
                </CardTitle>
                <Users className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold tabular-nums">{referrals.length}</div>
                <p className="text-xs text-muted-foreground">
                  {activeReferrals} paying / converted
                </p>
              </CardContent>
            </Card>
            <Card className="surface-elevated rounded-2xl">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-xs uppercase text-muted-foreground">
                  Pending Payout
                </CardTitle>
                <Wallet className="h-4 w-4 text-primary" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold tabular-nums">
                  ₹{pendingCommission.toLocaleString()}
                </div>
                <p className="text-xs text-muted-foreground">
                  Approved commissions awaiting transfer
                </p>
              </CardContent>
            </Card>
            <Card className="surface-elevated rounded-2xl">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-xs uppercase text-muted-foreground">
                  Total Paid Out
                </CardTitle>
                <IndianRupee className="h-4 w-4 text-emerald-500" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold tabular-nums">
                  ₹{paidCommission.toLocaleString()}
                </div>
                <p className="text-xs text-muted-foreground">
                  Lifetime settled partner payouts
                </p>
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            {/* Commissions Ledger */}
            <Card className="surface-elevated rounded-2xl lg:col-span-2">
              <CardHeader>
                <CardTitle className="text-base">Commission Ledger</CardTitle>
                <CardDescription>
                  Commissions are recorded automatically when a referred workspace activates a paid plan.
                </CardDescription>
              </CardHeader>
              <CardContent className="p-0">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-muted/50 text-xs uppercase text-muted-foreground border-y">
                      <tr>
                        <th className="px-4 py-2.5 text-left">Date</th>
                        <th className="px-4 py-2.5 text-left">Plan</th>
                        <th className="px-4 py-2.5 text-right">Commission</th>
                        <th className="px-4 py-2.5 text-left">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {commissions.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="py-8 text-center text-xs text-muted-foreground">
                            No commissions recorded yet. Share your referral link to start earning.
                          </td>
                        </tr>
                      ) : (
                        commissions.map((c) => (
                          <tr key={c.id}>
                            <td className="px-4 py-2.5 text-xs tabular-nums text-muted-foreground">
                              {new Date(c.created_at).toLocaleDateString()}
                            </td>
                            <td className="px-4 py-2.5 capitalize font-medium">
                              {c.plan_tier} ({c.commission_rate}%)
                            </td>
                            <td className="px-4 py-2.5 text-right font-semibold tabular-nums">
                              {c.currency === 'USD' ? '$' : '₹'}
                              {Number(c.commission_amount).toLocaleString()}
                            </td>
                            <td className="px-4 py-2.5">
                              <Badge
                                variant={c.status === 'paid' ? 'default' : 'secondary'}
                                className="text-[11px] capitalize"
                              >
                                {c.status}
                              </Badge>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>

            {/* Payout Settings */}
            <Card className="surface-elevated rounded-2xl">
              <CardHeader>
                <CardTitle className="text-base">Payout Settings</CardTitle>
                <CardDescription>Where we send your monthly payouts.</CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleUpdatePayout} className="space-y-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="edit-company">Agency Name</Label>
                    <Input
                      id="edit-company"
                      value={companyName}
                      onChange={(e) => setCompanyName(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="edit-method">Method</Label>
                    <select
                      id="edit-method"
                      value={payoutMethod}
                      onChange={(e) => setPayoutMethod(e.target.value as PayoutMethod)}
                      className="border-border bg-background h-9 w-full rounded-md border px-2.5 text-sm"
                    >
                      {VALID_PAYOUT_METHODS.map((m) => (
                        <option key={m} value={m}>
                          {m === 'upi' ? 'UPI ID' : m === 'bank_transfer' ? 'Bank Transfer' : 'PayPal'}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="edit-details">Payout Details</Label>
                    <Input
                      id="edit-details"
                      value={payoutDetails}
                      onChange={(e) => setPayoutDetails(e.target.value)}
                      placeholder="name@upi or IFSC + Account"
                    />
                  </div>
                  <Button type="submit" size="sm" disabled={saving} className="w-full">
                    {saving && <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />}
                    Save Payout Details
                  </Button>
                </form>
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
