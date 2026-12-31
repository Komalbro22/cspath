import type { Metadata } from "next";
import Link from "next/link";
import { Container, DraftBanner, PageHeader } from "@/components/ui/Primitives";
import { siteConfig } from "@/lib/siteConfig";

export const metadata: Metadata = {
  title: "Terms of Use (Draft)",
  description:
    "Draft terms of use for CS Path, marked for legal review.",
  alternates: { canonical: "/terms" },
};

export default function TermsPage() {
  return (
    <>
      <PageHeader
        eyebrow="Draft · Pending review"
        title="Terms of Use"
        description={`Last updated: ${siteConfig.lastPolicyUpdate}. Draft terms — pending legal review.`}
      />

      <Container className="py-12 md:py-16">
        <div className="max-w-3xl space-y-8">
          <DraftBanner title="Draft, pending review">
            These terms cover the current version of CS Path (accounts, subject
            selection, exam countdown, and admin-managed syllabus) and will be
            reviewed before launching community submissions or paid features.
          </DraftBanner>

          <article className="space-y-8 text-ink-muted leading-relaxed">
            <section className="space-y-2.5">
              <h2 className="text-xl font-bold text-ink">
                1. Independent study aid
              </h2>
              <p>
                {siteConfig.affiliationNotice} Always verify exam dates,
                syllabus changes, amendments, and paper titles against official
                ICSI notifications.
              </p>
            </section>

            <section className="space-y-2.5">
              <h2 className="text-xl font-bold text-ink">
                2. Accounts &amp; subject selection
              </h2>
              <p>
                You can sign in with Google, email and password, or an email
                magic link. Student accounts may delete their account and saved
                subject selections anytime from{" "}
                <Link href="/settings/subjects" className="text-primary-text underline">
                  Manage subjects
                </Link>
                . Days left and daily targets use India Standard Time
                (Asia/Kolkata) and active published papers only.
              </p>
            </section>

            <section className="space-y-2.5">
              <h2 className="text-xl font-bold text-ink">
                3. Syllabus accuracy &amp; future submissions
              </h2>
              <p>
                Syllabus details are added and verified progressively. When
                community note submissions open in a later phase, contributors
                will confirm ownership or permission; re-uploading paid classes,
                leaked files, or uncredited copyrighted material will be
                prohibited, and reported items are hidden while we review them.
              </p>
            </section>

            <section className="space-y-2.5">
              <h2 className="text-xl font-bold text-ink">
                4. Governing law &amp; contact
              </h2>
              <p>
                {/* TODO: Specify jurisdiction, operator details, liability, and grievance officer. */}
                Jurisdiction, operator details, and grievance officer details
                are pending legal review. Contact:{" "}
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
              Draft privacy policy
            </Link>{" "}
            and{" "}
            <Link href="/copyright" className="text-primary-text underline">
              Copyright &amp; takedown info
            </Link>
            .
          </div>
        </div>
      </Container>
    </>
  );
}
