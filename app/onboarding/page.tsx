"use client";
import { useRouter } from "next/navigation";
import { useRequireRole } from "@/components/shared/app-shell";
import { useApi } from "@/components/shared/api";
import { useApp } from "@/components/shared/providers";
import { ErrorState, PageSkeleton } from "@/components/shared/states";
import { ProfileWizard } from "@/components/learn/profile-wizard";
import type { Preferences, Profile } from "@/lib/validation";

export default function OnboardingPage() {
  const gate = useRequireRole("student");
  const { refreshSession } = useApp();
  const router = useRouter();
  const { data, error, loading, reload } = useApi<{ profile: Profile | null; preferences: Preferences | null }>(gate.ok ? "/api/profile" : null);
  if (!gate.ok || (loading && !data)) return <PageSkeleton />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  return (
    <ProfileWizard
      initialProfile={data?.profile}
      initialPrefs={data?.preferences}
      onDone={async () => { await refreshSession(); router.replace("/"); }}
    />
  );
}
