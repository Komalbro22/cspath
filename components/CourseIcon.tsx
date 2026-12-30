import { BookOpen, Compass, GraduationCap } from "lucide-react";

export function CourseIcon({
  slug,
  className = "h-5 w-5",
}: {
  slug: string;
  className?: string;
}) {
  if (slug === "cseet") {
    return <Compass className={className} aria-hidden="true" />;
  }
  if (slug === "executive") {
    return <BookOpen className={className} aria-hidden="true" />;
  }
  return <GraduationCap className={className} aria-hidden="true" />;
}
