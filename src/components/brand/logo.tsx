import { cn } from "@/lib/utils";

/** Stable Signal 심볼 — 안정적인 S 곡선 + 신호 포인트 */
export function LogoMark({ size = 28, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" fill="none" className={className} aria-hidden>
      <rect width="28" height="28" rx="8" fill="var(--primary)" />
      <path d="M18.6 8.6H12.4a3.4 3.4 0 0 0 0 6.8h3.2a3.4 3.4 0 0 1 0 6.8H9" stroke="var(--primary-fg)" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="20.6" cy="8.6" r="1.75" fill="var(--primary-fg)" />
      <path d="M22.6 5.1a4.6 4.6 0 0 1 1.5 2.1" stroke="var(--primary-fg)" strokeOpacity=".55" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

export function Logo({ className, size = 28, wordmark = true }: { className?: string; size?: number; wordmark?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark size={size} />
      {wordmark && (
        <span className="font-[family-name:var(--font-geist-sans)] text-[19px] leading-none font-semibold tracking-[-0.05em] text-fg">
          Stable Signal
        </span>
      )}
    </span>
  );
}
