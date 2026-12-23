"use client";
/**
 * 랜딩 · 시그 레이더 깊게 보기: 감지 → 판단 → 준비 → 승인.
 * 오른쪽은 가상 공고 변경을 처리하는 단계를 예시로 보여 준다.
 */
import * as React from "react";
import { BellOff, BellRing, Building2, CalendarClock, Check, FileDiff, FileSearch, Gavel, Hourglass, PauseCircle, Radar, RefreshCcw, ShieldCheck, Sparkles, UserCheck } from "lucide-react";
import { Badge } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";

const WATCH = [
  { icon: BellRing, t: "새로운 공고" },
  { icon: RefreshCcw, t: "공고 변경" },
  { icon: Radar, t: "재도전 기회" },
  { icon: Building2, t: "기업 공시" },
  { icon: Hourglass, t: "지원 마감" },
  { icon: CalendarClock, t: "면접 일정" },
];

const PIPE = [
  { n: 1, icon: Radar, t: "감지", d: "관심 공고·기업·지원 현황에 변화가 생기면 사건으로 받아요." },
  { n: 2, icon: Gavel, t: "판단", d: "내 경력과 지원 이력을 기준으로 할 일이 있는지 먼저 판단해요. 없으면 조용히 끝내요." },
  { n: 3, icon: FileDiff, t: "준비", d: "할 일이 있으면 지원서 수정안·지원 전략서·면접 자료를 근거와 함께 미리 만들어요." },
  { n: 4, icon: UserCheck, t: "승인", d: "내가 승인하기 전에는 결과물이 밖으로 나가지 않아요. 승인 직전에 최신 공고인지 다시 확인해요." },
];

const DECISIONS = [
  { icon: Sparkles, tone: "text-primary bg-primary-surface", k: "ACTION", t: "검토할 작업이 있어요.", d: "충분한 근거와 필요한 행동이 있을 때 결과물을 만들고 승인을 요청해요. 승인 직전 최신 버전과 만료 여부를 다시 확인합니다." },
  { icon: BellOff, tone: "text-muted bg-surface-2", k: "SILENT", t: "추가로 필요한 작업이 없어요.", d: "중복 이벤트, 무관한 공고, 이미 지원한 버전은 알림 없이 처리 기록만 남겨요." },
  { icon: PauseCircle, tone: "text-warning bg-warning-surface", k: "HOLD", t: "확인이 필요한 정보가 있어요.", d: "필수 정보 누락이나 근거 부족이면 실행을 보류해요. 근거 재검색은 최대 2회까지만." },
];

/** 한 번의 실행 기록 (예시: LG전자 공고 변경) */
const TRACE = [
  { agent: "Career Manager", step: "사건 받기 · 관련 있는 공고인지 판단", ms: 410, icon: Gavel },
  { agent: "Job Analyst", step: "변경 전후 공고 비교 (v1 → v2)", ms: 880, icon: FileSearch },
  { agent: "Company Researcher", step: "최근 공시·사업 전략 다시 읽기", ms: 1120, icon: Building2 },
  { agent: "Career Matcher", step: "내 프로젝트와 필수요건 다시 맞추기", ms: 690, icon: Check },
  { agent: "Resume Editor", step: "경력기술서 수정안 만들기", ms: 1340, icon: FileDiff },
  { agent: "Approval Gate", step: "승인 요청 만들기 · 최신 버전 확인", ms: 160, icon: ShieldCheck },
];

function TracePanel() {
  const total = TRACE.reduce((s, x) => s + x.ms, 0);
  return (
    <div className="overflow-hidden rounded-[18px] border border-border bg-surface shadow-[var(--shadow-lg)]">
      <div className="flex items-center gap-2 border-b border-border bg-surface-2/60 px-4 py-2.5 text-[12px]">
        <span className="font-semibold text-fg">실행 기록</span>
        <span className="text-muted">· 시뮬레이션 예시</span>
        <Badge tone="primary" size="sm" className="ml-auto">ACTION</Badge>
      </div>
      <div className="border-b border-border px-4 py-3">
        <div className="text-[13px] font-semibold">LG전자 TVOD 제휴마케팅 v2</div>
        <div className="mt-0.5 text-[12px] text-muted">SQL 데이터 분석 경험이 우대에서 필수로 변경 · 에이전트 {TRACE.length}개 · <span className="num">{(total / 1000).toFixed(1)}초</span></div>
      </div>
      <ol className="px-2 py-2">
        {TRACE.map((x, i) => (
          <li key={x.agent} className="grid grid-cols-[18px_1fr_auto] items-center gap-2.5 rounded-[9px] px-2 py-2 text-[12.5px] hover:bg-surface-2">
            <span className="flex flex-col items-center self-stretch">
              <span className="flex size-[18px] items-center justify-center rounded-full bg-primary-surface text-primary"><x.icon className="size-3" /></span>
              {i < TRACE.length - 1 && <span className="mt-0.5 w-px flex-1 bg-border" />}
            </span>
            <span className="min-w-0">
              <span className="block font-mono text-[11px] text-muted">{x.agent}</span>
              <span className="block truncate font-medium">{x.step}</span>
            </span>
            <span className="flex w-[92px] items-center gap-1.5">
              <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-3"><span className="block h-full rounded-full bg-primary/70" style={{ width: `${Math.max(8, (x.ms / 1400) * 100)}%` }} /></span>
              <span className="num w-9 text-right text-[11px] text-muted">{(x.ms / 1000).toFixed(1)}s</span>
            </span>
          </li>
        ))}
      </ol>
      <div className="border-t border-border bg-surface-2/40 px-4 py-3 text-[12px] leading-relaxed text-fg-2">
        시뮬레이션의 판단과 근거는 앱의 실행 기록에서 확인할 수 있어요. 서버 실행 중 추적이 기록된 건은 LangSmith에서도 확인할 수 있어요.
      </div>
    </div>
  );
}

export function SignalSection() {
  return (
    <section id="how" className="scroll-mt-20 border-t border-border bg-surface">
      <div className="mx-auto max-w-[1120px] px-5 py-24">
        <div className="max-w-2xl">
          <Badge tone="primary"><BellRing />시그 레이더</Badge>
          <h2 className="mt-4 text-[30px] leading-tight font-bold tracking-[-0.035em] md:text-[38px]">접속하지 않는 동안에도,<br />다음 할 일을 먼저 준비해요.</h2>
          <p className="mt-4 text-[16px] leading-relaxed text-fg-2">새 공고와 마감, 면접 일정은 매일 아침 스스로 확인해 슬랙으로 알려요. 공고가 바뀌면 필요한 결과물을 먼저 만들어 두고, 나는 확인하고 승인만 하면 돼요. 체험에서는 가상 공고로 보여 드려요.</p>
        </div>

        <div className="mt-8 flex flex-wrap gap-2" aria-label="지켜보는 변화">
          {WATCH.map((w) => <span key={w.t} className="inline-flex items-center gap-1.5 rounded-full border border-border-strong bg-surface px-3 py-1.5 text-[13px] font-medium text-fg shadow-[var(--shadow-sm)]"><w.icon className="size-3.5 text-primary" />{w.t}</span>)}
        </div>

        <div className="mt-12 grid items-start gap-8 lg:grid-cols-[1fr_440px]">
          <ol className="relative space-y-3">
            {PIPE.map((p, i) => (
              <li key={p.n} className="relative flex gap-4 rounded-[16px] border border-border bg-surface p-5 shadow-[var(--shadow-sm)]">
                {i < PIPE.length - 1 && <span className="absolute top-[64px] bottom-[-14px] left-[38px] w-px bg-border" aria-hidden />}
                <span className="relative flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-primary text-primary-fg"><p.icon className="size-[18px]" /></span>
                <div>
                  <div className="flex items-center gap-2"><span className="num text-[12px] font-semibold text-primary">STEP {p.n}</span><span className="text-[17px] font-semibold">{p.t}</span></div>
                  <p className="mt-1 text-[14px] leading-relaxed text-fg-2">{p.d}</p>
                </div>
              </li>
            ))}
          </ol>
          <TracePanel />
        </div>

        <div className="mt-16">
          <h3 className="text-[20px] font-semibold tracking-[-0.02em]">필요할 때만 움직여요</h3>
          <p className="mt-1.5 text-[14px] text-fg-2">모든 사건을 세 가지로 판단해요. 이미 처리했거나 관계없는 공고는 알림 없이 조용히 끝내고, 정보가 부족하면 멈춥니다.</p>
          <div className="mt-6 grid gap-4 md:grid-cols-3">
            {DECISIONS.map((x) => (
              <div key={x.k} className="rounded-[16px] border border-border bg-surface p-6 shadow-[var(--shadow-sm)]">
                <span className={cn("inline-flex size-10 items-center justify-center rounded-[10px]", x.tone)}><x.icon className="size-5" /></span>
                <div className="mt-4 font-mono text-[11px] text-muted">{x.k}</div>
                <div className="mt-1 text-[17px] font-semibold">{x.t}</div>
                <p className="mt-2 text-[14px] leading-relaxed text-fg-2">{x.d}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
