import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Container } from "@/components/ui/Primitives";
import { BrandMark } from "@/components/BrandMark";
import { ForgotPasswordForm } from "@/components/ForgotPasswordForm";

export const metadata: Metadata = {
  title: "Forgot password",
  robots: { index: false, follow: false, nocache: true },
};

export default function ForgotPasswordPage() {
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

        <div className="rounded-3xl border border-border bg-surface p-6 sm:p-8 space-y-6">
          <div className="space-y-2 text-center">
            <div className="flex justify-center">
              <BrandMark className="h-10 w-10" />
            </div>
            <h1 className="text-2xl font-bold text-ink">Reset your password</h1>
            <p className="text-sm text-ink-muted">
              Enter your email address and we will send you a link to set a new
              password.
            </p>
          </div>

          <ForgotPasswordForm />
        </div>
      </div>
    </Container>
  );
}
