export function BrandMark({ className = "h-7 w-7" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <rect width="32" height="32" rx="9" fill="var(--primary)" />
      <path
        d="M9.5 22.5C9.5 18 13 17.5 16 16C19 14.5 22.5 14 22.5 9.5"
        stroke="#FFFFFF"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <circle cx="9.5" cy="22.5" r="2.75" fill="#FFB000" />
      <circle cx="22.5" cy="9.5" r="2.75" fill="#FFFFFF" />
    </svg>
  );
}
