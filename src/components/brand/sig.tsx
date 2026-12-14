import { cn } from "@/lib/utils";

export type SigMood = "happy" | "thinking" | "working" | "cheer" | "calm" | "wink" | "sleepy" | "concerned";

/** AI 커리어 매니저 '시그(Sig)' — 독창적 SVG 캐릭터 */
export function Sig({ size = 64, mood = "happy", className, animate = false }: { size?: number; mood?: SigMood; className?: string; animate?: boolean }) {
  const eyes = {
    happy: <><path d="M23 33q3-3.5 6 0" /><path d="M35 33q3-3.5 6 0" /></>,
    cheer: <><path d="M23 32.5q3-4 6 0" /><path d="M35 32.5q3-4 6 0" /></>,
    wink: <><circle cx="26" cy="32" r="2.2" fill="var(--fg)" stroke="none" /><path d="M35 33q3-3.5 6 0" /></>,
    thinking: <><circle cx="26" cy="31.5" r="2.2" fill="var(--fg)" stroke="none" /><circle cx="38" cy="30.5" r="2.2" fill="var(--fg)" stroke="none" /></>,
    working: <><circle cx="26.5" cy="32" r="2.2" fill="var(--fg)" stroke="none" /><circle cx="38.5" cy="32" r="2.2" fill="var(--fg)" stroke="none" /></>,
    calm: <><path d="M23 32h6" /><path d="M35 32h6" /></>,
    sleepy: <><path d="M23 33q3 2 6 0" /><path d="M35 33q3 2 6 0" /></>,
    concerned: <><circle cx="26" cy="32.5" r="2.1" fill="var(--fg)" stroke="none" /><circle cx="38" cy="32.5" r="2.1" fill="var(--fg)" stroke="none" /><path d="M22.5 27.5l5 1.5" /><path d="M41.5 27.5l-5 1.5" /></>,
  }[mood];
  const mouth = {
    happy: <path d="M28.5 38.5q3.5 3 7 0" />,
    cheer: <path d="M27.5 37.5q4.5 5.5 9 0z" fill="var(--primary)" />,
    wink: <path d="M28.5 38.5q3.5 3 7 0" />,
    thinking: <path d="M29.5 39h5" />,
    working: <path d="M30 38.8q2 1.4 4 0" />,
    calm: <path d="M29.5 38.6q2.5 1.6 5 0" />,
    sleepy: <circle cx="32" cy="39" r="1.4" />,
    concerned: <path d="M29 40q3-2.2 6 0" />,
  }[mood];
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" className={cn(animate && "motion-safe:animate-[sig-bob_2.6s_ease-in-out_infinite]", className)} aria-label="시그" role="img">
      <style>{`@keyframes sig-bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-2px)}} @keyframes sig-wave{0%{opacity:0}40%{opacity:.9}100%{opacity:0}}`}</style>
      {/* 신호 파동 */}
      {(mood === "working" || mood === "cheer" || animate) && (
        <g stroke="var(--primary)" strokeWidth="1.6" strokeLinecap="round" fill="none">
          <path d="M38.5 6.5a7 7 0 0 1 0 8" style={{ animation: "sig-wave 1.8s ease-out infinite" }} />
          <path d="M25.5 6.5a7 7 0 0 0 0 8" style={{ animation: "sig-wave 1.8s ease-out infinite" }} />
        </g>
      )}
      {/* 안테나 */}
      <path d="M32 18.5V12" stroke="var(--primary)" strokeWidth="2" strokeLinecap="round" />
      <circle cx="32" cy="10.5" r="3.2" fill="var(--primary)" />
      <circle cx="31" cy="9.6" r="1" fill="#fff" opacity=".85" />
      {/* 몸 */}
      <path d="M12 36.5C12 25.7 20.9 18 32 18s20 7.7 20 18.5S43.1 54 32 54 12 47.3 12 36.5Z" fill="var(--surface)" stroke="var(--primary)" strokeWidth="2.2" />
      {/* 얼굴 패널 */}
      <path d="M18.5 34.5c0-5.8 6-9.2 13.5-9.2s13.5 3.4 13.5 9.2-6 9.5-13.5 9.5-13.5-3.7-13.5-9.5Z" fill="var(--primary-surface)" />
      <g stroke="var(--fg)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none">{eyes}{mouth}</g>
      {/* 볼 */}
      <ellipse cx="21.5" cy="38.5" rx="2.2" ry="1.3" fill="#F9A8D4" opacity=".55" />
      <ellipse cx="42.5" cy="38.5" rx="2.2" ry="1.3" fill="#F9A8D4" opacity=".55" />
      {/* 발 */}
      <path d="M24 54.2v1.8M40 54.2v1.8" stroke="var(--primary)" strokeWidth="2.2" strokeLinecap="round" />
      {mood === "thinking" && <g fill="var(--muted)"><circle cx="50" cy="20" r="1.4" /><circle cx="54" cy="16" r="2" /></g>}
      {mood === "sleepy" && <text x="47" y="22" fontSize="8" fill="var(--muted)" fontWeight="700">z</text>}
    </svg>
  );
}
