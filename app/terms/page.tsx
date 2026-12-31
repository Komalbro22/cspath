import type { Metadata } from "next";
import Link from "next/link";
import { Container, PageHeader } from "@/components/ui/Primitives";
import { siteConfig } from "@/lib/siteConfig";

export const metadata: Metadata = {
  title: "Terms of Use",
  description:
    "Terms governing the use of CS Path, accounts, study resources, community submissions, and copyright reporting.",
  alternates: { canonical: `${siteConfig.url}/terms` },
  openGraph: {
    title: "Terms of Use · CS Path",
    description:
      "Terms governing the use of CS Path, accounts, study resources, community submissions, and copyright reporting.",
    url: `${siteConfig.url}/terms`,
  },
};

export default function TermsPage() {
  return (
    <>
      <PageHeader
        eyebrow="Policies"
        title="Terms of Use"
        description={`Last updated: ${siteConfig.lastPolicyUpdate}. Clear ground rules for using CS Path safely and respectfully.`}
      />

      <Container className="py-12 md:py-16">
        <div className="max-w-3xl space-y-8">
          <article className="space-y-8 text-ink-muted leading-relaxed">
            <section className="space-y-2.5">
              <h2 className="text-xl font-bold text-ink">
                1. Independent study aid
              </h2>
              <p>
                {siteConfig.affiliationNotice} CS Path does not use the ICSI
                logo or represent official exam authorities. Always verify exam
                dates, syllabus updates, amendments, and applicable modules
                directly against official ICSI notifications.
              </p>
            </section>

            <section className="space-y-2.5">
              <h2 className="text-xl font-bold text-ink">
                2. Accounts &amp; acceptable use
              </h2>
              <p>
                You may sign in with Google, email and password, or an email
                magic link. You are responsible for keeping your login
                credentials secure and for activity under your account.
              </p>
              <ul className="list-disc space-y-1.5 pl-6 text-sm sm:text-base">
                <li>
                  Student accounts may delete their account and saved data
                  anytime from{" "}
                  <Link
                    href="/settings/subjects"
                    className="text-primary-text underline"
                  >
                    Manage subjects
                  </Link>
                  .
                </li>
                <li>
                  You may not attempt to bypass access controls, scrape or
                  overload the service, abuse the reporting system, or interfere
                  with other students&apos; use of the platform.
                </li>
                <li>
                  Accounts that repeatedly violate these terms or submit
                  infringing or abusive content may be suspended by an admin.
                </li>
              </ul>
            </section>

            <section className="space-y-2.5">
              <h2 className="text-xl font-bold text-ink">
                3. Study notes, questions, formats &amp; planner
              </h2>
              <p>
                Study notes, practice questions, drafting formats, and official
                ICSI study material links are provided for personal,
                non-commercial exam preparation. You may print notes, questions,
                and formats for your own study using the built-in print option.
                Days left and daily targets are calculated in India Standard
                Time (<code>Asia/Kolkata</code>) from active published papers
                only.
              </p>
            </section>

            <section className="space-y-2.5">
              <h2 className="text-xl font-bold text-ink">
                4. Community submissions &amp; prohibited content
              </h2>
              <p>
                Through <code>/contribute</code>, signed-in students may upload
                a PDF (max 10 MB) or submit a link (up to 5 pending submissions
                at a time). By submitting content, you confirm that either:
              </p>
              <ul className="list-disc space-y-1.5 pl-6 text-sm sm:text-base">
                <li>it is your own original work, or</li>
                <li>
                  you have provided the source and permission/credit applies.
                </li>
              </ul>
              <p>
                Uploading paid coaching lectures, pirated books, leaked exam
                material, malware, spam, or uncredited copyrighted notes is
                strictly prohibited. Pending files stay private until an admin
                approves them; approved submissions appear publicly with your
                display name (never your email). CS Path may reject, hide, or
                remove any submission at any time.
              </p>
            </section>

            <section className="space-y-2.5">
              <h2 className="text-xl font-bold text-ink">
                5. Copyright reports &amp; takedowns
              </h2>
              <p>
                Signed-in students can click <strong>Report</strong> on any
                note, lecture, or PDF on a chapter page. Copyright reports
                require details and automatically hide the reported item while
                an admin reviews it (up to 3 copyright reports per user per IST
                day). Rights holders without an account can email{" "}
                <a
                  href={`mailto:${siteConfig.contactEmail}`}
                  className="text-primary-text font-medium underline"
                >
                  {siteConfig.contactEmail}
                </a>
                . See our{" "}
                <Link href="/copyright" className="text-primary-text underline">
                  Copyright &amp; Takedown
                </Link>{" "}
                page for details.
              </p>
            </section>

            <section className="space-y-2.5">
              <h2 className="text-xl font-bold text-ink">
                6. Disclaimers &amp; availability
              </h2>
              <p>
                CS Path is provided &ldquo;as is&rdquo; without warranties of
                uninterrupted availability or guaranteed exam outcomes. Syllabus
                coverage grows over time and some elective papers may show
                partial or upcoming chapter lists while modules are verified.
                Core study access is free; we will provide clear notice before
                making any material changes to these terms.
              </p>
            </section>

            <section className="space-y-2.5">
              <h2 className="text-xl font-bold text-ink">
                7. Governing law &amp; contact
              </h2>
              <p>
                These Terms of Use are governed by the laws of India. For
                questions, feedback, or legal/grievance notices, write to{" "}
                <a
                  href={`mailto:${siteConfig.contactEmail}`}
                  className="text-primary-text font-medium underline"
                >
                  {siteConfig.contactEmail}
                </a>
                .
              </p>
            </section>
          </article>

          <div className="border-t border-border pt-6 text-sm text-ink-muted">
            See also:{" "}
            <Link href="/privacy" className="text-primary-text underline">
              Privacy Policy
            </Link>{" "}
            and{" "}
            <Link href="/copyright" className="text-primary-text underline">
              Copyright &amp; Takedown
            </Link>
            .
          </div>
        </div>
      </Container>
    </>
  );
}
