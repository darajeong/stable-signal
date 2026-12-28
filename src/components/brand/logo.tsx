import { SeasonSig } from "@/components/brand/season-sig";
import { cn } from "@/lib/utils";

/** 로고 그림: 계절 옷을 입고 살짝 흔들리는 시그. 브라우저 탭의 아이콘(public/favicon.svg)은 S 모양 그대로다 */
export function LogoMark({ size = 30, className }: { size?: number; className?: string }) {
  return <SeasonSig size={size} className={className} />;
}

/** 글자는 시그와 같은 보라색 (12/28 다라) */
export function Logo({ className, size = 30, wordmark = true }: { className?: string; size?: number; wordmark?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <LogoMark size={size} />
      {wordmark && (
        <span className="font-[family-name:var(--font-geist-sans)] text-[19px] leading-none font-semibold tracking-[-0.05em] text-primary">
          Stable Signal
        </span>
      )}
    </span>
  );
}
