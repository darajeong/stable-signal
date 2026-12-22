"use client";
/**
 * 첫 화면 입력창 아래: 접속하지 않는 동안 Stable Signal이 감지·판단·준비한 일이 알림 카드로 차례로 쌓이는 장면(예시).
 * 새 카드가 위에서 들어오고, 최대 3장만 보인다. 움직임 줄이기 설정이면 움직이지 않고 3장을 그대로 보여 준다.
 */
import * as React from "react";
import { BellOff, PauseCircle, Sparkles } from "lucide-react";
import { CompanyMark } from "@/components/ui/primitives";
import { COMPANIES } from "@/mocks/companies";
import { cn } from "@/lib/utils";

type Decision = "ACTION" | "SILENT" | "HOLD";
interface Alert { time: string; co: string; event: string; title: string; result: string; decision: Decision }

/** 데모 사용자 다라의 하루 (가상 공고·가상 공시 기준) */
const ALERTS: Alert[] = [
  { time: "오전 8:12", co: "samsung", event: "공고 변경 감지", title: "글로벌 사업 전략 · 지원 마감 7일 연장", result: "바뀐 일정에 맞춰 지원 전략서를 고쳐 두었어요", decision: "ACTION" },
  { time: "오전 9:40", co: "lg", event: "공고 변경 감지", title: "TVOD 제휴마케팅 · SQL 분석 경험 필수", result: "구매 데이터 분석 경험을 연결한 경력기술서 수정안을 준비했어요", decision: "ACTION" },
  { time: "오전 10:05", co: "kakao", event: "지원 상태 변경", title: "데이터 기반 마케팅 · 서류 합격", result: "면접 준비 자료와 캘린더 등록안을 준비했어요", decision: "ACTION" },
  { time: "오전 11:30", co: "toss", event: "새 공고 감지", title: "Product Manager · 이미 지원한 버전과 같음", result: "할 일이 없어서 알림 없이 기록만 남겼어요", decision: "SILENT" },
  { time: "오후 1:15", co: "naver", event: "공고 변경 감지", title: "AI 서비스 기획 · 필수 제출 서류 정보 없음", result: "근거가 부족해 멈추고 확인을 요청했어요", decision: "HOLD" },
];

const DECISION: Record<Decision, { label: string; icon: React.ElementType; pill: string; icoTone: string }> = {
  ACTION: { label: "승인 대기", icon: Sparkles, pill: "bg-primary text-primary-fg", icoTone: "text-primary" },
  SILENT: { label: "기록만", icon: BellOff, pill: "bg-surface-2 text-fg-2", icoTone: "text-muted" },
  HOLD: { label: "확인 필요", icon: PauseCircle, pill: "bg-warning-surface text-warning", icoTone: "text-warning" },
};

const EVERY_MS = 2800;
const VISIBLE = 3;

export function AlertFeed() {
  // tick 0: 첫 카드 1장 → 2800ms마다 한 장씩 위에 쌓이고, 다 돌면 처음부터
  const [tick, setTick] = React.useState(VISIBLE - 1);
  const [reduce, setReduce] = React.useState(false);
  React.useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduce(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);
  React.useEffect(() => {
    if (reduce) return;
    const t = setInterval(() => setTick((n) => n + 1), EVERY_MS);
    return () => clearInterval(t);
  }, [reduce]);

  const shown = Array.from({ length: VISIBLE }, (_, i) => {
    const n = tick - i;
    return { key: n, a: ALERTS[((n % ALERTS.length) + ALERTS.length) % ALERTS.length] };
  });

  return (
    <div className="mx-auto max-w-[760px] text-left" aria-label="Stable Signal이 대신 챙긴 일 (예시)">
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-1 text-[12px]">
        <span className="inline-flex items-center gap-2 font-medium text-fg-2">
          <span className="relative flex size-2"><span className="absolute inline-flex size-full animate-ping rounded-full bg-success opacity-60 motion-reduce:hidden" /><span className="relative size-2 rounded-full bg-success" /></span>
          내가 접속하지 않은 동안 챙긴 일
        </span>
        <span className="text-muted">판단 과정을 기록으로 남겨요</span>
      </div>
      <ol className="space-y-2" aria-live="off">
        {shown.map(({ key, a }, i) => {
          const co = COMPANIES.find((c) => c.id === a.co);
          const d = DECISION[a.decision];
          return (
            <li
              key={key}
              className={cn(
                "flex items-center gap-3 rounded-[14px] border border-border bg-surface px-3.5 py-3 shadow-[var(--shadow-sm)] transition-opacity duration-500",
                i === 0 && !reduce && "animate-slide-up",
                i === 1 && "opacity-90",
                i === 2 && "opacity-60",
              )}
            >
              <CompanyMark name={co?.name ?? ""} color={co?.color ?? "#71717a"} size={34} className="shrink-0 rounded-[9px]" />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 text-[11.5px] text-muted"><span className="num">{a.time}</span><span>·</span><span>{co?.name}</span><span>·</span><span className="font-medium text-fg-2">{a.event}</span></div>
                <div className="mt-0.5 line-clamp-2 text-[14px] font-semibold sm:truncate">{a.title}</div>
                <div className="mt-0.5 flex items-start gap-1 text-[12.5px] text-fg-2 sm:items-center"><d.icon className={cn("mt-0.5 size-3.5 shrink-0 sm:mt-0", d.icoTone)} /><span className="line-clamp-2 sm:truncate">{a.result}</span></div>
              </div>
              <span className={cn("shrink-0 rounded-full px-2.5 py-1 text-[11.5px] font-semibold", d.pill)}>{d.label}</span>
            </li>
          );
        })}
      </ol>
      <p className="mt-2 px-1 text-[11px] text-muted">예시 · 데모 사용자 정다라의 하루 (가상 공고·가상 공시)</p>
    </div>
  );
}
