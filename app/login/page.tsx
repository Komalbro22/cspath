import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Container } from "@/components/ui/Primitives";
import { BrandMark } from "@/components/BrandMark";
import { LoginForm } from "@/components/LoginForm";
import { getAuthContext } from "@/lib/supabase/queries";

export const metadata: Metadata = {
  title: "Sign in",
  description: "Sign in to CS Path with Google or an email magic link.",
  robots: {
    index: false,
    follow: false,
    nocache: true,
  },
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const ctx = await getAuthContext();
  if (ctx) {
    if (ctx.profile.role === "admin") redirect("/admin");
    if (!ctx.profile.onboarding_completed) redirect("/onboarding");
    redirect("/dashboard");
  }

  const params = await searchParams;

  return (
    <Container className="py-12 md:py-20">
      <div className="mx-auto max-w-md space-y-6">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary-text hover:underline"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to home
        </Link>

        <div className="rounded-3xl border border-border bg-surface p-6 sm:p-8 space-y-6">
          <div className="space-y-2 text-center">
            <div className="flex justify-center">
              <BrandMark className="h-10 w-10" />
            </div>
            <h1 className="text-2xl font-bold text-ink">
              Sign in to CS Path
            </h1>
            <p className="text-sm text-ink-muted">
              Continue with Google, email and password, or a magic link.
            </p>
          </div>

          <LoginForm nextPath={params.next} initialError={params.error} />

          <p className="text-center text-xs leading-relaxed text-ink-muted">
            By signing in, you agree to our{" "}
            <Link href="/terms" className="text-primary-text underline">
              draft terms
            </Link>{" "}
            and{" "}
            <Link href="/privacy" className="text-primary-text underline">
              draft privacy policy
            </Link>
            .
          </p>
        </div>
      </div>
    </Container>
  );
}
