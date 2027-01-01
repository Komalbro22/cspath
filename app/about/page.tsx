import type { Metadata } from "next";
import Link from "next/link";
import { Compass, ShieldCheck, Sparkles } from "lucide-react";
import { Container, PageHeader } from "@/components/ui/Primitives";
import { siteConfig } from "@/lib/siteConfig";

export const metadata: Metadata = {
  title: "About",
  description:
    "About CS Path — an independent student project offering free CS notes, questions, formats, and a calm study planner for CSEET, Executive, and Professional students.",
  alternates: { canonical: `${siteConfig.url}/about` },
  openGraph: {
    title: "About · CS Path",
    description:
      "About CS Path — an independent student project for Indian Company Secretary students.",
    url: `${siteConfig.url}/about`,
  },
};

export default function AboutPage() {
  return (
    <>
      <PageHeader
        eyebrow="About CS Path"
        title="A calm study hub built around how CS students actually revise."
        description="Official PDFs and lectures already exist across the web. CS Path organises everything by paper and chapter so you can read, practise, and plan your exam target without clutter."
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
              <h3 className="text-base font-bold text-ink">Structured syllabus</h3>
              <p className="text-sm text-ink-muted leading-relaxed">
                Organized by level, group, paper, and chapter across CSEET,
                Executive, and Professional.
              </p>
            </div>
            <div className="rounded-2xl border border-border bg-surface p-5 space-y-2">
              <ShieldCheck
                className="h-5 w-5 text-success-text"
                aria-hidden="true"
              />
              <h3 className="text-base font-bold text-ink">Rights respected</h3>
              <p className="text-sm text-ink-muted leading-relaxed">
                Links to official ICSI files, private review before community
                PDFs go live, and reported items hidden while we review them.
              </p>
            </div>
            <div className="rounded-2xl border border-border bg-surface p-5 space-y-2">
              <Sparkles
                className="h-5 w-5 text-accent-text"
                aria-hidden="true"
              />
              <h3 className="text-base font-bold text-ink">No noise</h3>
              <p className="text-sm text-ink-muted leading-relaxed">
                Printable A4 notes, hidden-answer practice questions, and a
                focused daily study target calculator.
              </p>
            </div>
          </div>

          <section className="space-y-4 border-t border-border pt-8">
            <h2 className="text-2xl font-bold text-ink">What is live today</h2>
            <ul className="list-disc space-y-2 pl-6 text-sm sm:text-base leading-relaxed text-ink-muted">
              <li>
                Published syllabus directory across CSEET (4 papers), Executive
                (7 papers), and Professional (16 papers, including electives),
                with live search from the home page.
              </li>
              <li>
                Chapter pages with official ICSI study material links, study
                notes (<code>/notes</code>), practice questions with hidden
                answers that expand automatically on print (
                <code>/questions</code>), and drafting formats (
                <code>/formats</code>).
              </li>
              <li>
                Student accounts (Google, email/password, magic link, forgot &amp;
                reset password), subject &amp; elective selection, IST daily
                target calculator &amp; dashboard, and self-service account
                deletion.
              </li>
              <li>
                Community note submissions on <code>/contribute</code> (private
                PDF uploads up to 10 MB, served via short-lived signed links
                after admin approval) and copyright reporting on every resource.
              </li>
            </ul>
            <p className="text-sm leading-relaxed text-ink-muted">
              Remaining elective chapter lists continue to be added directly
              from official ICSI PDFs. Personal chapter progress checkmarks,
              video watch logs, spaced revision reminders, and a mistake
              notebook are planned next.
            </p>
            <div className="flex flex-wrap gap-4 pt-2 text-sm font-semibold">
              <Link href="/courses" className="text-primary-text hover:underline">
                Browse courses
              </Link>
              <Link href="/contribute" className="text-primary-text hover:underline">
                Contribute notes
              </Link>
              <Link href="/copyright" className="text-primary-text hover:underline">
                Copyright &amp; takedown
              </Link>
              <Link href="/privacy" className="text-primary-text hover:underline">
                Privacy Policy
              </Link>
              <Link href="/terms" className="text-primary-text hover:underline">
                Terms of Use
              </Link>
            </div>
          </section>

          <section className="space-y-3 border-t border-border pt-8">
            <h2 className="text-2xl font-bold text-ink">Contact</h2>
            <p className="text-sm sm:text-base leading-relaxed text-ink-muted">
              Questions, syllabus corrections, faculty permissions, or feedback?
              Write to{" "}
              <a
                href={`mailto:${siteConfig.contactEmail}`}
                className="font-semibold text-primary-text hover:underline"
              >
                {siteConfig.contactEmail}
              </a>
              .
            </p>
          </section>
        </div>
      </Container>
    </>
  );
}
