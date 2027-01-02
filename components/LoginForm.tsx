"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, Eye, EyeOff, Loader2, LogIn, Mail } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { getSafeNextPath } from "@/lib/validation";

type AuthMode = "password" | "magic";

export function LoginForm({
  nextPath,
  initialError,
}: {
  nextPath?: string;
  initialError?: string;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<AuthMode>("password");
  const [isSignUp, setIsSignUp] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loadingGoogle, setLoadingGoogle] = useState(false);
  const [loadingSubmit, setLoadingSubmit] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(
    initialError ? getReadableError(initialError) : null
  );

  const buildCallbackUrl = () => {
    const origin = window.location.origin;
    const safeNext = nextPath ? getSafeNextPath(nextPath, "/dashboard") : "";
    const query = safeNext ? `?next=${encodeURIComponent(safeNext)}` : "";
    return `${origin}/auth/callback${query}`;
  };

  const redirectAfterAuth = async (
    supabase: ReturnType<typeof createClient>,
    userId: string
  ) => {
    const { data: profile } = await supabase
      .from("profiles")
      .select("role, onboarding_completed")
      .eq("id", userId)
      .maybeSingle();

    const go = (dest: string) => {
      router.push(dest);
      router.refresh();
    };

    if (nextPath) {
      const safeNext = getSafeNextPath(nextPath, "/dashboard");
      if (safeNext.startsWith("/admin") && profile?.role !== "admin") {
        go("/dashboard?denied=admin");
        return;
      }
      go(safeNext);
      return;
    }

    if (profile?.role === "admin") {
      go("/admin");
      return;
    }

    if (!profile?.onboarding_completed) {
      go("/onboarding");
      return;
    }

    go("/dashboard");
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setStatusMessage(null);
    setLoadingGoogle(true);
    try {
      const supabase = createClient();
      const { error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: buildCallbackUrl(),
        },
      });
      if (oauthError) {
        setError(oauthError.message);
        setLoadingGoogle(false);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not start Google sign-in."
      );
      setLoadingGoogle(false);
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setStatusMessage(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setError("Enter your email address.");
      return;
    }
    if (!password) {
      setError("Enter your password.");
      return;
    }
    if (isSignUp && password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }

    setLoadingSubmit(true);
    try {
      const supabase = createClient();

      if (isSignUp) {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: trimmedEmail,
          password,
          options: {
            emailRedirectTo: buildCallbackUrl(),
          },
        });
        if (signUpError) {
          setError(signUpError.message);
          return;
        }
        if (data.session && data.user) {
          await redirectAfterAuth(supabase, data.user.id);
          return;
        }
        setStatusMessage(
          `Account created for ${trimmedEmail}. Check your inbox to confirm your email before signing in.`
        );
      } else {
        const { data, error: signInError } =
          await supabase.auth.signInWithPassword({
            email: trimmedEmail,
            password,
          });
        if (signInError) {
          setError(signInError.message);
          return;
        }
        if (data.user) {
          fetch("/api/auth/audit-login", { method: "POST" }).catch(() => {});
          await redirectAfterAuth(supabase, data.user.id);
          return;
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign-in failed.");
    } finally {
      setLoadingSubmit(false);
    }
  };

  const handleMagicLink = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setStatusMessage(null);

    const trimmed = email.trim();
    if (!trimmed) {
      setError("Enter your email address.");
      return;
    }

    setLoadingSubmit(true);
    try {
      const supabase = createClient();
      const { error: otpError } = await supabase.auth.signInWithOtp({
        email: trimmed,
        options: {
          emailRedirectTo: buildCallbackUrl(),
        },
      });
      if (otpError) {
        setError(otpError.message);
      } else {
        setStatusMessage(
          `Magic link sent to ${trimmed}. Check your inbox (and spam folder) to sign in.`
        );
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not send sign-in link."
      );
    } finally {
      setLoadingSubmit(false);
    }
  };

  const busy = loadingGoogle || loadingSubmit;

  return (
    <div className="space-y-6">
      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-border bg-danger-soft px-4 py-3 text-sm font-medium text-ink"
        >
          {error}
        </div>
      )}

      {statusMessage && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-2xl border border-border bg-success-soft px-4 py-3 text-sm text-success-text"
        >
          <CheckCircle2
            className="mt-0.5 h-4 w-4 shrink-0"
            aria-hidden="true"
          />
          <p>{statusMessage}</p>
        </div>
      )}

      <button
        type="button"
        onClick={handleGoogleSignIn}
        disabled={busy}
        className="flex h-11 w-full items-center justify-center gap-2.5 rounded-xl border border-border-strong bg-surface px-4 text-sm font-semibold text-ink transition-colors hover:bg-surface-muted disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
      >
        {loadingGoogle ? (
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        ) : (
          <svg
            viewBox="0 0 24 24"
            className="h-4 w-4"
            aria-hidden="true"
            fill="currentColor"
          >
            <path d="M12 10.2v3.9h5.5c-.2 1.3-1.5 3.9-5.5 3.9-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.9 1.5l2.7-2.6C16.9 3.3 14.7 2.4 12 2.4 6.7 2.4 2.4 6.7 2.4 12S6.7 21.6 12 21.6c6.9 0 9.6-4.8 9.6-7.3 0-.5-.1-.9-.1-1.3H12z" />
          </svg>
        )}
        Continue with Google
      </button>

      <div className="flex items-center gap-3 text-xs text-ink-muted">
        <span className="h-px flex-1 bg-border" aria-hidden="true" />
        <span>or continue with email</span>
        <span className="h-px flex-1 bg-border" aria-hidden="true" />
      </div>

      {/* Mode switch: Password | Magic link */}
      <div
        role="tablist"
        aria-label="Email sign-in method"
        className="grid grid-cols-2 gap-1 rounded-xl border border-border bg-bg p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={mode === "password"}
          onClick={() => {
            setMode("password");
            setError(null);
            setStatusMessage(null);
          }}
          className={`h-9 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
            mode === "password"
              ? "bg-surface text-ink shadow-sm border border-border"
              : "text-ink-muted hover:text-ink"
          }`}
        >
          Password
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === "magic"}
          onClick={() => {
            setMode("magic");
            setError(null);
            setStatusMessage(null);
          }}
          className={`h-9 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
            mode === "magic"
              ? "bg-surface text-ink shadow-sm border border-border"
              : "text-ink-muted hover:text-ink"
          }`}
        >
          Magic link
        </button>
      </div>

      {mode === "password" ? (
        <form onSubmit={handlePasswordSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="login-email"
              className="block text-sm font-semibold text-ink"
            >
              Email address
            </label>
            <input
              id="login-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              autoComplete="email"
              disabled={busy}
              className="h-11 w-full rounded-xl border border-border-strong bg-bg px-3.5 text-sm text-ink placeholder:text-ink-muted/70 disabled:opacity-60"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="login-password"
                className="block text-sm font-semibold text-ink"
              >
                Password
              </label>
              {!isSignUp && (
                <Link
                  href="/forgot-password"
                  className="text-xs font-semibold text-primary-text hover:underline"
                >
                  Forgot password?
                </Link>
              )}
            </div>
            <div className="relative">
              <input
                id="login-password"
                type={showPassword ? "text" : "password"}
                required
                minLength={isSignUp ? 6 : undefined}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={isSignUp ? "At least 6 characters" : "Enter your password"}
                autoComplete={isSignUp ? "new-password" : "current-password"}
                disabled={busy}
                className="h-11 w-full rounded-xl border border-border-strong bg-bg pl-3.5 pr-11 text-sm text-ink placeholder:text-ink-muted/70 disabled:opacity-60"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute right-2 top-1/2 -translate-y-1/2 inline-flex h-8 w-8 items-center justify-center rounded-lg text-ink-muted hover:text-ink cursor-pointer"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={busy}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-white transition-colors hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
          >
            {loadingSubmit ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <LogIn className="h-4 w-4" aria-hidden="true" />
            )}
            {isSignUp ? "Create account" : "Sign in"}
          </button>

          <p className="text-center text-xs text-ink-muted">
            {isSignUp ? "Already have an account?" : "New to CS Path?"}{" "}
            <button
              type="button"
              onClick={() => {
                setIsSignUp((v) => !v);
                setError(null);
                setStatusMessage(null);
              }}
              className="font-semibold text-primary-text underline cursor-pointer"
            >
              {isSignUp ? "Sign in" : "Create account"}
            </button>
          </p>
        </form>
      ) : (
        <form onSubmit={handleMagicLink} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="magic-email"
              className="block text-sm font-semibold text-ink"
            >
              Email address
            </label>
            <input
              id="magic-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              autoComplete="email"
              disabled={busy}
              className="h-11 w-full rounded-xl border border-border-strong bg-bg px-3.5 text-sm text-ink placeholder:text-ink-muted/70 disabled:opacity-60"
            />
          </div>

          <button
            type="submit"
            disabled={busy}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-white transition-colors hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
          >
            {loadingSubmit ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Mail className="h-4 w-4" aria-hidden="true" />
            )}
            Send magic link
          </button>
        </form>
      )}
    </div>
  );
}

function getReadableError(code: string): string {
  switch (code) {
    case "missing_code":
      return "Sign-in link was missing a verification code. Please try again.";
    case "auth_failed":
      return "Sign-in failed or the link expired. Request a new link and try again.";
    case "no_user":
      return "Could not load your account after signing in. Please try again.";
    default:
      return "Something went wrong while signing in. Please try again.";
  }
}
