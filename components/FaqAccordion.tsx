import type { FaqItem } from "@/data/faq";

export function FaqAccordion({ items }: { items: FaqItem[] }) {
  return (
    <div className="cs-accordion divide-y divide-border rounded-3xl border border-border bg-surface">
      {items.map((item) => (
        <details key={item.id} className="group px-5 py-4 sm:px-6 sm:py-5">
          <summary className="text-base font-semibold text-ink transition-colors hover:text-primary-text sm:text-lg">
            <span>{item.question}</span>
          </summary>
          <div className="pt-3 pl-7 text-sm leading-relaxed text-ink-muted sm:text-base">
            <p>{item.answer}</p>
          </div>
        </details>
      ))}
    </div>
  );
}
