import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Container } from "@/components/ui/Primitives";

export default function NotFound() {
  return (
    <Container className="py-24 text-center">
      <div className="mx-auto max-w-md space-y-5">
        <p className="font-display text-6xl font-bold text-primary-text tabular-nums">
          404
        </p>
        <h1 className="text-2xl font-bold text-ink sm:text-3xl">
          This checkpoint isn&apos;t on the path.
        </h1>
        <p className="text-sm leading-relaxed text-ink-muted sm:text-base">
          The page you&apos;re looking for may have moved or doesn&apos;t exist
          in this preview build.
        </p>
        <div className="pt-2">
          <Link
            href="/"
            className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-white transition-colors hover:bg-primary-hover"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to home
          </Link>
        </div>
      </div>
    </Container>
  );
}
