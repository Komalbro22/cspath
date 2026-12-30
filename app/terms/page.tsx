import type { Metadata } from "next";
import Link from "next/link";
import { Container, DraftBanner, PageHeader } from "@/components/ui/Primitives";
import { siteConfig } from "@/lib/siteConfig";

export const metadata: Metadata = {
  title: "Terms of Use (Draft)",
  description:
    "Draft terms of use for CS Path, marked for legal review before launch.",
  alternates: { canonical: "/terms" },
};

export default function TermsPage() {
  return (
    <>
      <PageHeader
        eyebrow="Draft · Pending legal review"
        title="Terms of Use"
        description={`Last updated: ${siteConfig.lastPolicyUpdate}. This draft must be reviewed before public launch.`}
      />

      <Container className="py-12 md:py-16">
        <div className="max-w-3xl space-y-8">
          <DraftBanner title="Draft — pending legal review">
            These terms are an early draft covering the planned operation of CS
            Path and will be reviewed before launching student accounts or
            community submissions.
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
                2. Syllabus accuracy
              </h2>
              <p>
                Syllabus details across CS levels are currently being added and
                verified. Always cross-check against official ICSI notifications
                for final exam guidance.
              </p>
            </section>

            <section className="space-y-2.5">
              <h2 className="text-xl font-bold text-ink">
                3. Community submissions (planned)
              </h2>
              <p>
                When note submissions open, contributors must confirm that
                uploaded notes are their own original work or properly permitted
                sources. Re-uploading paid classes, leaked files, or uncredited
                copyrighted material is prohibited. Reported items are hidden
                while we review them.
              </p>
            </section>

            <section className="space-y-2.5">
              <h2 className="text-xl font-bold text-ink">
                4. Governing law &amp; contact
              </h2>
              <p>
                {/* TODO: Specify jurisdiction, operator details, liability, and grievance officer. */}
                Jurisdiction, operator details, and grievance contact details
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
