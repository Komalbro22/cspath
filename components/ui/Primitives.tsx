import Link from "next/link";
import { AlertCircle } from "lucide-react";

export function Container({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`mx-auto w-full max-w-6xl px-4 sm:px-6 ${className}`}>
      {children}
    </div>
  );
}

export function Badge({
  children,
  tone = "primary",
  className = "",
}: {
  children: React.ReactNode;
  tone?: "primary" | "accent" | "success" | "neutral" | "danger";
  className?: string;
}) {
  const styles: Record<typeof tone, string> = {
    primary: "bg-primary-soft text-primary-text border-transparent",
    accent: "bg-accent-soft text-accent-text border-transparent",
    success: "bg-success-soft text-success-text border-transparent",
    neutral: "bg-surface-muted text-ink-muted border-border",
    danger: "bg-danger-soft text-danger border-transparent",
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${styles[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

export function ButtonLink({
  href,
  children,
  variant = "primary",
  className = "",
}: {
  href: string;
  children: React.ReactNode;
  variant?: "primary" | "secondary" | "inverted";
  className?: string;
}) {
  const styles: Record<typeof variant, string> = {
    primary:
      "bg-primary text-white hover:bg-primary-hover border border-transparent",
    secondary:
      "bg-surface text-ink hover:bg-surface-muted border border-border-strong",
    inverted:
      "bg-[#FAF7F2] text-[#14213D] hover:bg-white border border-transparent",
  };

  return (
    <Link
      href={href}
      className={`inline-flex h-11 items-center justify-center gap-2 rounded-xl px-5 text-sm font-semibold transition-colors ${styles[variant]} ${className}`}
    >
      {children}
    </Link>
  );
}

export function DraftBanner({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div
      role="note"
      className="flex items-start gap-3 rounded-2xl border border-border bg-accent-soft p-4 text-sm text-ink"
    >
      <AlertCircle
        className="mt-0.5 h-5 w-5 shrink-0 text-accent-text"
        aria-hidden="true"
      />
      <div className="space-y-1">
        <p className="font-semibold text-ink">{title}</p>
        <div className="text-ink-muted leading-relaxed">{children}</div>
      </div>
    </div>
  );
}

export function PageHeader({
  eyebrow,
  title,
  description,
}: {
  eyebrow?: string;
  title: string;
  description: string;
}) {
  return (
    <div className="border-b border-border bg-surface-muted/60">
      <Container className="py-12 md:py-16">
        <div className="max-w-2xl space-y-4">
          {eyebrow && <Badge tone="primary">{eyebrow}</Badge>}
          <h1 className="text-3xl font-bold tracking-tight text-ink sm:text-4xl md:text-5xl">
            {title}
          </h1>
          <p className="text-base leading-relaxed text-ink-muted sm:text-lg">
            {description}
          </p>
        </div>
      </Container>
    </div>
  );
}
