import type { Metadata } from "next";
import { Mail, ShieldAlert } from "lucide-react";
import { Container, DraftBanner, PageHeader } from "@/components/ui/Primitives";
import { siteConfig } from "@/lib/siteConfig";

export const metadata: Metadata = {
  title: "Copyright & Takedown",
  description:
    "How CS Path handles copyright concerns and takedown requests. Reported items are hidden while we review them.",
  alternates: { canonical: "/copyright" },
};

export default function CopyrightPage() {
  return (
    <>
      <PageHeader
        eyebrow="Content rights"
        title="Copyright & takedown requests"
        description="CS Path respects authors, faculty, and publishers. Reported items are hidden while we review them."
      />

      <Container className="py-12 md:py-16">
        <div className="mx-auto max-w-2xl space-y-8">
          <DraftBanner title="Form inactive in this build">
            The request form below does not submit data yet. To report a
            copyright concern right now, please write to the contact email
            below.
          </DraftBanner>

          {/* Single-config contact email card (TODO kept in lib/siteConfig.ts) */}
          <div className="flex items-start gap-4 rounded-2xl border border-border bg-surface p-5">
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary-text">
              <Mail className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="space-y-1 text-sm">
              <p className="font-semibold text-ink">Copyright contact email</p>
              <a
                href={`mailto:${siteConfig.contactEmail}`}
                className="font-mono text-sm font-medium text-primary-text underline break-all"
              >
                {siteConfig.contactEmail}
              </a>
            </div>
          </div>

          <section
            aria-labelledby="takedown-form-heading"
            className="rounded-3xl border border-border bg-surface p-6 sm:p-8 space-y-6"
          >
            <div className="space-y-1.5">
              <h2
                id="takedown-form-heading"
                className="text-xl font-bold text-ink"
              >
                Takedown request form
              </h2>
              <p className="text-sm text-ink-muted">
                Fields planned for submitting a complaint once backend handling
                is live.
              </p>
            </div>

            <form
              aria-label="Copyright takedown request form (disabled)"
              className="space-y-5"
            >
              <div className="space-y-1.5">
                <label
                  htmlFor="item-url"
                  className="block text-sm font-semibold text-ink"
                >
                  URL of the item on CS Path
                </label>
                <input
                  id="item-url"
                  type="url"
                  disabled
                  placeholder="https://..."
                  className="h-11 w-full rounded-xl border border-border bg-bg px-3.5 text-sm text-ink-muted placeholder:text-ink-muted/60 cursor-not-allowed"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="claimant-name"
                  className="block text-sm font-semibold text-ink"
                >
                  Your name or organisation
                </label>
                <input
                  id="claimant-name"
                  type="text"
                  disabled
                  placeholder="Full name or rights holder"
                  className="h-11 w-full rounded-xl border border-border bg-bg px-3.5 text-sm text-ink-muted placeholder:text-ink-muted/60 cursor-not-allowed"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="claimant-email"
                  className="block text-sm font-semibold text-ink"
                >
                  Reply email address
                </label>
                <input
                  id="claimant-email"
                  type="email"
                  disabled
                  placeholder="you@example.com"
                  className="h-11 w-full rounded-xl border border-border bg-bg px-3.5 text-sm text-ink-muted placeholder:text-ink-muted/60 cursor-not-allowed"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="ownership-details"
                  className="block text-sm font-semibold text-ink"
                >
                  Proof of ownership / description
                </label>
                <textarea
                  id="ownership-details"
                  rows={4}
                  disabled
                  placeholder="Describe the original work and why this item should be reviewed or removed."
                  className="w-full rounded-xl border border-border bg-bg px-3.5 py-2.5 text-sm text-ink-muted placeholder:text-ink-muted/60 cursor-not-allowed"
                />
              </div>

              <label className="flex items-start gap-3 text-sm text-ink-muted cursor-not-allowed">
                <input
                  type="checkbox"
                  disabled
                  className="mt-1 h-4 w-4 rounded border-border"
                />
                <span>
                  I confirm that the information provided is accurate and that I
                  am the rights holder or authorised to act on their behalf.
                </span>
              </label>

              <button
                type="button"
                disabled
                aria-disabled="true"
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary/50 px-5 text-sm font-semibold text-white cursor-not-allowed sm:w-auto"
              >
                <ShieldAlert className="h-4 w-4" aria-hidden="true" />
                Submit request (coming soon)
              </button>
            </form>
          </section>

          <section className="space-y-2.5 text-sm leading-relaxed text-ink-muted">
            <h2 className="text-lg font-bold text-ink">How review works</h2>
            <p>
              CS Path plans to embed only videos with written permission from
              the channel owner, link to official ICSI files instead of
              re-hosting them, and review student-submitted notes before
              publishing. Reported items are hidden while we review them.
            </p>
          </section>
        </div>
      </Container>
    </>
  );
}
