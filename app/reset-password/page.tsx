import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Container, DraftBanner } from "@/components/ui/Primitives";
import { BrandMark } from "@/components/BrandMark";
import { ResetPasswordForm } from "@/components/ResetPasswordForm";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Set new password",
  robots: { index: false, follow: false, nocache: true },
};

export default async function ResetPasswordPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return (
    <Container className="py-12 md:py-20">
      <div className="mx-auto max-w-md space-y-6">
        <Link
          href="/login"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary-text hover:underline"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to sign in
        </Link>

        {!user ? (
          <DraftBanner title="Reset link expired or missing">
            Please open the latest password reset link from your email, or{" "}
            <Link href="/forgot-password" className="text-primary-text underline">
              request a new one
            </Link>
            .
          </DraftBanner>
        ) : (
          <div className="rounded-3xl border border-border bg-surface p-6 sm:p-8 space-y-6">
            <div className="space-y-2 text-center">
              <div className="flex justify-center">
                <BrandMark className="h-10 w-10" />
              </div>
              <h1 className="text-2xl font-bold text-ink">Set a new password</h1>
              <p className="text-sm text-ink-muted">
                Choose a new password for your CS Path account.
              </p>
            </div>
            <ResetPasswordForm />
          </div>
        )}
      </div>
    </Container>
  );
}
