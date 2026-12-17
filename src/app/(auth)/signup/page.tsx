"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { MessageSquare, CheckCircle, UsersRound, Loader2 } from "lucide-react";
import { GoogleAuthButton } from "@/components/auth/google-auth-button";
import { GstLookupField } from "@/components/auth/gst-lookup-field";
import { buildAuthCallbackUrl, getPostAuthPath } from "@/lib/auth/redirect";
import { validateGstin, type GstProfileData } from "@/lib/gst/gstin";

function SignupFallback() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <Card className="w-full max-w-md border-border bg-card">
        <CardContent className="flex flex-col items-center justify-center py-16">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
          <p className="mt-4 text-sm text-muted-foreground">Loading sign up...</p>
        </CardContent>
      </Card>
    </div>
  );
}

// `useSearchParams` opts the component out of static prerendering
// unless wrapped in Suspense — same pattern as /login.
export default function SignupPage() {
  return (
    <Suspense fallback={<SignupFallback />}>
      <SignupPageInner />
    </Suspense>
  );
}

function SignupPageInner() {
  const searchParams = useSearchParams();
  // When the user lands here from `/join/<token>` we carry the
  // invite token in the query so it survives the signup → email
  // verification → redirect round-trip. `emailRedirectTo` below
  // points back at /join/<token> so the user lands on the redeem
  // step after verifying instead of being dropped on /dashboard.
  const inviteToken = searchParams.get("invite");
  const partnerRef = searchParams.get("ref")?.trim() || null;

  const [fullName, setFullName] = useState("");
  const [gstin, setGstin] = useState("");
  const [gstProfile, setGstProfile] = useState<GstProfileData | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const supabase = createClient();

  const handleGstProfileFetched = (fetched: GstProfileData | null) => {
    setGstProfile(fetched);
    if (!fetched) return;
    const autoName = fetched.tradeName || fetched.legalName;
    if (autoName && !fullName.trim()) {
      setFullName(autoName);
    }
  };

  const stashPendingGstForOAuth = () => {
    if (typeof window === "undefined") return;
    const cleanGstin = gstin.trim();
    if (!cleanGstin && !gstProfile) return;
    try {
      localStorage.setItem(
        "wacrm_pending_gst",
        JSON.stringify({
          gstin: gstProfile?.gstin ?? cleanGstin,
          legalName: gstProfile?.legalName,
          tradeName: gstProfile?.tradeName,
          stateName: gstProfile?.stateName,
          address: gstProfile?.address,
          entityType: gstProfile?.entityType,
          status: gstProfile?.status,
          taxpayerType: gstProfile?.taxpayerType,
          registrationDate: gstProfile?.registrationDate,
          autoFetch: !gstProfile,
        })
      );
    } catch {
      // Ignore storage errors
    }
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (password !== confirmPassword) {
      setError("Passwords do not match");
      return;
    }

    if (password.length < 6) {
      setError("Password must be at least 6 characters");
      return;
    }

    if (gstin.trim()) {
      const check = validateGstin(gstin);
      if (!check.valid) {
        setError(check.error || "Please enter a valid 15-character GSTIN or leave it blank.");
        return;
      }
    }

    setLoading(true);

    if (partnerRef && typeof window !== "undefined") {
      try {
        localStorage.setItem("wacrm_partner_ref", partnerRef);
      } catch {
        // Ignore storage errors
      }
    }

    const postAuthPath = getPostAuthPath({ inviteToken, partnerRef });

    // Always set emailRedirectTo to the current origin so confirmation emails
    // route to the live production domain and exchange the auth code for a session.
    const emailRedirectTo = buildAuthCallbackUrl(window.location.origin, {
      inviteToken,
      partnerRef,
    });

    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          full_name: fullName,
          ...(gstProfile
            ? {
                gstin: gstProfile.gstin,
                gst_legal_name: gstProfile.legalName ?? undefined,
                gst_trade_name: gstProfile.tradeName ?? undefined,
                gst_pan: gstProfile.pan,
                gst_state: gstProfile.stateName ?? undefined,
                gst_state_code: gstProfile.stateCode,
                gst_address: gstProfile.address ?? undefined,
                gst_status: gstProfile.status ?? undefined,
                gst_taxpayer_type: gstProfile.taxpayerType ?? undefined,
                gst_entity_type: gstProfile.entityType ?? undefined,
                gst_registration_date: gstProfile.registrationDate ?? undefined,
                gst_verified: gstProfile.source === "live_api" ? "true" : "false",
              }
            : {}),
        },
        emailRedirectTo,
      },
    });

    if (error) {
      setError(error.message);
      setLoading(false);
      return;
    }

    // If Supabase signed the user in immediately (email confirmation disabled or auto-confirm)
    if (data.session) {
      window.location.href = postAuthPath;
      return;
    }

    setSuccess(true);
    setLoading(false);
  };

  if (success) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-4">
        <Card className="w-full max-w-md border-border bg-card">
          <CardHeader className="items-center text-center">
            <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10">
              <CheckCircle className="h-6 w-6 text-primary" />
            </div>
            <CardTitle className="text-xl text-foreground">
              Check your email
            </CardTitle>
            <CardDescription className="text-muted-foreground">
              We&apos;ve sent a confirmation link to{" "}
              <span className="text-foreground">{email}</span>. Please check your
              inbox and click the link to verify your account.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Link
              href={
                inviteToken
                  ? `/login?invite=${encodeURIComponent(inviteToken)}`
                  : "/login"
              }
            >
              <Button
                variant="outline"
                className="w-full border-border text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                Back to sign in
              </Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <Card className="w-full max-w-md border-border bg-card">
        <CardHeader className="items-center text-center">
          <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10">
            {inviteToken ? (
              <UsersRound className="h-6 w-6 text-primary" />
            ) : (
              <MessageSquare className="h-6 w-6 text-primary" />
            )}
          </div>
          <CardTitle className="text-xl text-foreground">
            {inviteToken ? "Create account & join" : "Start your 14-day free trial"}
          </CardTitle>
          <CardDescription className="text-muted-foreground">
            {inviteToken
              ? "Verify your email, then accept the invitation to join your team."
              : "Full Growth plan access for 14 days — no credit card required."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {error && (
            <div className="mb-4 rounded-lg border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-400">
              {error}
            </div>
          )}

          <GoogleAuthButton
            mode="signup"
            inviteToken={inviteToken}
            partnerRef={partnerRef}
            disabled={loading}
            onBeforeRedirect={stashPendingGstForOAuth}
            onError={setError}
          />

          <div className="relative my-5 flex items-center">
            <div className="flex-1 border-t border-border" />
            <span className="px-3 text-xs uppercase tracking-wider text-muted-foreground">
              or sign up with email
            </span>
            <div className="flex-1 border-t border-border" />
          </div>

          <form onSubmit={handleSignup} className="flex flex-col gap-4">
            {!inviteToken && (
              <GstLookupField
                value={gstin}
                onChange={setGstin}
                onProfileFetched={handleGstProfileFetched}
                disabled={loading}
                label="Business GSTIN (Optional — auto-fills profile)"
                compact
              />
            )}

            <div className="flex flex-col gap-2">
              <Label htmlFor="fullName" className="text-muted-foreground">
                Full name or Business name
              </Label>
              <Input
                id="fullName"
                type="text"
                placeholder="John Doe or Acme Enterprises"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
                className="border-border bg-muted text-foreground placeholder:text-muted-foreground focus-visible:border-primary focus-visible:ring-primary/20"
              />
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="email" className="text-muted-foreground">
                Email
              </Label>
              <Input
                id="email"
                type="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="border-border bg-muted text-foreground placeholder:text-muted-foreground focus-visible:border-primary focus-visible:ring-primary/20"
              />
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="password" className="text-muted-foreground">
                Password
              </Label>
              <Input
                id="password"
                type="password"
                placeholder="At least 6 characters"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="border-border bg-muted text-foreground placeholder:text-muted-foreground focus-visible:border-primary focus-visible:ring-primary/20"
              />
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="confirmPassword" className="text-muted-foreground">
                Confirm password
              </Label>
              <Input
                id="confirmPassword"
                type="password"
                placeholder="Repeat your password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                className="border-border bg-muted text-foreground placeholder:text-muted-foreground focus-visible:border-primary focus-visible:ring-primary/20"
              />
            </div>

            <Button
              type="submit"
              disabled={loading}
              className="mt-2 h-10 w-full bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
            >
              {loading ? "Creating account..." : "Create account"}
            </Button>
          </form>

          <p className="mt-6 text-center text-sm text-muted-foreground">
            Already have an account?{" "}
            <Link
              href={
                inviteToken
                  ? `/login?invite=${encodeURIComponent(inviteToken)}`
                  : "/login"
              }
              className="text-primary hover:text-primary/80"
            >
              Sign in
            </Link>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
