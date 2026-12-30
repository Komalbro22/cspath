import type { Metadata } from "next";
import Link from "next/link";
import { Compass, ShieldCheck, Sparkles } from "lucide-react";
import { Container, PageHeader } from "@/components/ui/Primitives";
import { siteConfig } from "@/lib/siteConfig";

export const metadata: Metadata = {
  title: "About",
  description:
    "About CS Path — an independent student project building a calm, free study planner and tracker for Indian Company Secretary students.",
  alternates: { canonical: "/about" },
};

export default function AboutPage() {
  return (
    <>
      <PageHeader
        eyebrow="About CS Path"
        title="A calm planner built around how CS students actually revise."
        description="Videos and PDFs already exist across the web. CS Path is focused on the missing piece: knowing what to study today, how much effort is left, and whether you are on course."
      />

      <Container className="py-12 md:py-16">
        <div className="max-w-3xl space-y-10">
          <section className="space-y-4">
            <h2 className="text-2xl font-bold text-ink">Independent project</h2>
            <p className="text-base leading-relaxed text-ink-muted">
              {siteConfig.affiliationNotice} We do not use the ICSI logo,
              re-host official study material without permission, or invent
              student metrics, reviews, or faculty endorsements.
            </p>
          </section>

          <div className="grid gap-5 sm:grid-cols-3">
            <div className="rounded-2xl border border-border bg-surface p-5 space-y-2">
              <Compass
                className="h-5 w-5 text-primary-text"
                aria-hidden="true"
              />
              <h3 className="text-base font-bold text-ink">Honest tracking</h3>
              <p className="text-sm text-ink-muted leading-relaxed">
                Progress weighted by chapter effort hours instead of chapter
                counts.
              </p>
            </div>
            <div className="rounded-2xl border border-border bg-surface p-5 space-y-2">
              <ShieldCheck
                className="h-5 w-5 text-success-text"
                aria-hidden="true"
              />
              <h3 className="text-base font-bold text-ink">Rights respected</h3>
              <p className="text-sm text-ink-muted leading-relaxed">
                Only permitted links and student-owned notes reviewed before
                publishing.
              </p>
            </div>
            <div className="rounded-2xl border border-border bg-surface p-5 space-y-2">
              <Sparkles
                className="h-5 w-5 text-accent-text"
                aria-hidden="true"
              />
              <h3 className="text-base font-bold text-ink">No noise</h3>
              <p className="text-sm text-ink-muted leading-relaxed">
                Built to reduce overwhelm during long law-heavy preparation
                cycles.
              </p>
            </div>
          </div>

          <section className="space-y-4 border-t border-border pt-8">
            <h2 className="text-2xl font-bold text-ink">Current phase</h2>
            <p className="text-base leading-relaxed text-ink-muted">
              Syllabus details across CSEET, Executive, and Professional are
              being added and checked directly against official ICSI
              publications. Student accounts, chapter tracking, quizzes, and
              community submissions are planned for later phases.
            </p>
            <div className="flex flex-wrap gap-4 pt-2 text-sm font-semibold">
              <Link href="/courses" className="text-primary-text hover:underline">
                View courses
              </Link>
              <Link href="/copyright" className="text-primary-text hover:underline">
                Copyright &amp; takedown info
              </Link>
              <Link href="/privacy" className="text-primary-text hover:underline">
                Draft privacy policy
              </Link>
            </div>
          </section>
        </div>
      </Container>
    </>
  );
}
