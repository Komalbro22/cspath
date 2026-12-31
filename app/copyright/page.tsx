import type { Metadata } from "next";
import Link from "next/link";
import { Flag, Mail, ShieldCheck } from "lucide-react";
import { Container, PageHeader } from "@/components/ui/Primitives";
import { siteConfig } from "@/lib/siteConfig";

export const metadata: Metadata = {
  title: "Copyright & Takedown",
  description:
    "How CS Path handles copyright concerns and takedown requests. Reported items are hidden while we review them.",
  alternates: { canonical: `${siteConfig.url}/copyright` },
  openGraph: {
    title: "Copyright & Takedown · CS Path",
    description:
      "How CS Path handles copyright concerns and takedown requests.",
    url: `${siteConfig.url}/copyright`,
  },
};

const MAILTO_SUBJECT = encodeURIComponent("Copyright / Takedown Request — CS Path");
const MAILTO_BODY = encodeURIComponent(
  [
    "URL of the item on CS Path:",
    "Your name or organisation:",
    "Your relationship to the work (owner / authorised representative):",
    "Description and proof of ownership:",
    "Reply email address:",
  ].join("\n\n")
);

export default function CopyrightPage() {
  return (
    <>
      <PageHeader
        eyebrow="Content rights"
        title="Copyright & takedown requests"
        description="CS Path respects authors, faculty, and publishers. Reported items are hidden while we review them."
      />

      <Container className="py-12 md:py-16">
        <div className="mx-auto max-w-3xl space-y-8">
          <div className="grid gap-5 sm:grid-cols-2">
            {/* Option 1: External rights holders */}
            <section className="flex flex-col justify-between gap-5 rounded-3xl border border-border bg-surface p-6">
              <div className="space-y-3">
                <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-primary-soft text-primary-text">
                  <Mail className="h-5 w-5" aria-hidden="true" />
                </span>
                <h2 className="text-xl font-bold text-ink">
                  Email a takedown notice
                </h2>
                <p className="text-sm leading-relaxed text-ink-muted">
                  Rights holders and faculty do not need an account. Send the CS
                  Path URL, your name or organisation, and proof of ownership to{" "}
                  <a
                    href={`mailto:${siteConfig.contactEmail}`}
                    className="font-medium text-primary-text underline break-all"
                  >
                    {siteConfig.contactEmail}
                  </a>
                  .
                </p>
              </div>
              <a
                href={`mailto:${siteConfig.contactEmail}?subject=${MAILTO_SUBJECT}&body=${MAILTO_BODY}`}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-white transition-colors hover:bg-primary-hover"
              >
                <Mail className="h-4 w-4" aria-hidden="true" />
                Send copyright email
              </a>
            </section>

            {/* Option 2: In-app reporting for signed-in students */}
            <section className="flex flex-col justify-between gap-5 rounded-3xl border border-border bg-surface p-6">
              <div className="space-y-3">
                <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-accent-soft text-accent-text">
                  <Flag className="h-5 w-5" aria-hidden="true" />
                </span>
                <h2 className="text-xl font-bold text-ink">
                  Report directly on a chapter
                </h2>
                <p className="text-sm leading-relaxed text-ink-muted">
                  Signed-in students can click the <strong>Report</strong>{" "}
                  button beside any note link, lecture, or PDF on its chapter
                  page and pick <strong>Copyright</strong>. Items are hidden
                  automatically while an admin reviews them (up to 3 copyright
                  reports per user per day).
                </p>
              </div>
              <Link
                href="/courses"
                className="inline-flex h-11 items-center justify-center rounded-xl border border-border-strong bg-bg px-5 text-sm font-semibold text-ink transition-colors hover:bg-surface-muted"
              >
                Browse courses
              </Link>
            </section>
          </div>

          <section className="rounded-3xl border border-border bg-surface p-6 sm:p-8 space-y-4">
            <h2 className="text-xl font-bold text-ink">
              What to include in an email notice
            </h2>
            <ol className="list-decimal space-y-2 pl-6 text-sm leading-relaxed text-ink-muted">
              <li>
                The exact URL of the chapter page or resource on{" "}
                <code className="text-ink">cspath.in</code>.
              </li>
              <li>Your full name, organisation, and reply email address.</li>
              <li>
                A description of the original work and proof that you are the
                rights holder or authorised to act on their behalf.
              </li>
              <li>
                A brief statement that the details in your notice are accurate.
              </li>
            </ol>
          </section>

          <section className="rounded-3xl border border-border bg-surface-muted/60 p-6 space-y-3">
            <div className="flex items-center gap-2 text-ink">
              <ShieldCheck
                className="h-5 w-5 text-success-text"
                aria-hidden="true"
              />
              <h2 className="text-lg font-bold">How CS Path protects rights</h2>
            </div>
            <ul className="list-disc space-y-1.5 pl-6 text-sm leading-relaxed text-ink-muted">
              <li>
                Links to official ICSI study material PDFs instead of re-hosting
                them.
              </li>
              <li>
                Embeds only permitted YouTube lectures and links to verified
                sources.
              </li>
              <li>
                Community uploads on <code>/contribute</code> require an
                ownership or source confirmation and stay in a private storage
                bucket until an admin approves them.
              </li>
              <li>
                Reported items are hidden while we review them. If an admin
                verifies a resource is permitted and restores it, repeated
                student reports will not auto-hide it again without review.
              </li>
            </ul>
          </section>

          <div className="border-t border-border pt-6 text-sm text-ink-muted">
            See also:{" "}
            <Link href="/privacy" className="text-primary-text underline">
              Privacy Policy
            </Link>{" "}
            and{" "}
            <Link href="/terms" className="text-primary-text underline">
              Terms of Use
            </Link>
            .
          </div>
        </div>
      </Container>
    </>
  );
}
