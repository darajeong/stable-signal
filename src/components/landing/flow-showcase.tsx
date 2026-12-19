"use client";
/**
 * 랜딩 · 공고 하나로 이어지는 5단계 (삼성전자 글로벌 사업 전략 예시).
 * 공고 분석 → 기업 분석 → 지원서 작성 → AI 면접 → 지원 관리.
 * 각 단계는 실제 앱 화면을 줄여 놓은 모습이고, 아래 버튼을 누르면 다음 단계로 넘어간다.
 * 숫자와 문장은 데모 데이터(가상 공고·데모 사용자 정다라)에서 계산한다.
 */
import * as React from "react";
import { ArrowRight, Bookmark, BookmarkCheck, Building2, CalendarClock, Check, ChevronRight, ClipboardList, Compass, FileText, KanbanSquare, Mic, PenLine, Sparkles, Target } from "lucide-react";
import { Badge, CompanyMark, InferBadge, MockBadge } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { analyzeJob, matchJob } from "@/features/analysis";
import { JOBS, currentVersion } from "@/mocks/jobs";
import { COMPANIES } from "@/mocks/companies";
import { PROFILES, PROJECTS } from "@/mocks/users";
import { QUESTIONS } from "@/mocks/interview";
import { cn, dday } from "@/lib/utils";

const JOB = JOBS.find((j) => j.id === "samsung-gbs")!;
const CO = COMPANIES.find((c) => c.id === JOB.companyId)!;

const STEPS = [
  { key: "job", icon: Compass, t: "공고 분석", where: "직무 탐색 › 공고 분석" },
  { key: "company", icon: Building2, t: "기업 분석", where: "기업 분석 › 삼성전자" },
  { key: "docs", icon: PenLine, t: "지원서 작성", where: "지원서 작성" },
  { key: "interview", icon: Mic, t: "AI 면접", where: "면접 준비 › AI 모의 면접" },
  { key: "manage", icon: KanbanSquare, t: "지원 관리", where: "지원 관리 › 지원 현황" },
] as const;
type StepKey = (typeof STEPS)[number]["key"];

/** 기업 분석 결과를 지원에 쓰는 법 (기업 화면과 같은 표) */
export const COMPANY_USES = [
  { what: "최근 사업 전략", use: "지원동기 작성" },
  { what: "신규 사업 진출", use: "입사 후 포부 작성" },
  { what: "최근 공시", use: "기업 관련 예상 면접 질문" },
  { what: "채용 직무의 요구 역량", use: "내 프로젝트 경험과 연결" },
  { what: "경쟁사 분석", use: "산업 이해도와 면접 답변 준비" },
];

function useDemo() {
  return React.useMemo(() => {
    const v = currentVersion(JOB);
    const a = analyzeJob(JOB);
    const m = matchJob({ jobId: JOB.id, userId: "dara", roleKey: JOB.roleKey, version: v, projects: PROJECTS.filter((p) => p.userId === "dara"), profile: PROFILES.dara });
    const companyQ = QUESTIONS.find((q) => q.companyId === CO.id);
    return { v, a, m, companyQ };
  }, []);
}

function NextBox({ title, desc, children }: { title: string; desc: string; children: React.ReactNode }) {
  return (
    <div className="mt-5 flex flex-col gap-3 rounded-[14px] border border-primary/30 bg-primary-surface/50 p-4 sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1">
        <div className="text-[14px] font-semibold">{title}</div>
        <p className="mt-0.5 text-[12.5px] text-fg-2">{desc}</p>
      </div>
      <div className="flex shrink-0 flex-wrap gap-2">{children}</div>
    </div>
  );
}

function StepJob({ go }: { go: (k: StepKey) => void }) {
  const { v, a, m } = useDemo();
  const [saved, setSaved] = React.useState(false);
  const [sel, setSel] = React.useState(0);
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2 text-[12px] text-muted"><CompanyMark name={CO.name} color={CO.color} size={22} className="rounded-[6px]" />{CO.name} · {JOB.department}<MockBadge label="가상 공고" /><Badge size="sm" tone="warning">v{v.version} · {v.changeNote}</Badge></div>
      <div className="mt-1.5 text-[20px] font-bold tracking-[-0.02em]">{v.title}</div>
      <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_1fr]">
        <div className="space-y-4">
          <div>
            <div className="mb-2 text-[12px] font-semibold text-muted">주요 업무</div>
            <ul className="space-y-1.5">{a.responsibilities.slice(0, 3).map((r) => <li key={r.text} className="rounded-[10px] border border-border px-3 py-2"><div className="text-[13px] font-semibold">{r.text}</div><div className="mt-0.5 line-clamp-1 text-[12px] text-fg-2">{r.meaning}</div></li>)}</ul>
          </div>
          <div>
            <div className="mb-2 text-[12px] font-semibold text-muted">필요 역량</div>
            <ul className="space-y-1.5">{a.competencies.slice(0, 4).map((c) => <li key={c.key} className="grid grid-cols-[110px_1fr_28px] items-center gap-2 text-[12.5px]"><span className="truncate">{c.label}</span><span className="h-1.5 overflow-hidden rounded-full bg-surface-3"><span className="block h-full rounded-full bg-primary" style={{ width: `${c.weight}%` }} /></span><span className="num text-right text-muted">{c.weight}</span></li>)}</ul>
          </div>
        </div>
        <div className="space-y-4">
          <div>
            <div className="mb-2 flex items-center gap-2 text-[12px] font-semibold text-muted">직무 체험 · 입사 후 하루 <InferBadge /></div>
            <ol className="space-y-0.5">{a.day.slice(0, 4).map((t, i) => <li key={t.time}><button type="button" onClick={() => setSel(i)} className={cn("flex w-full items-center gap-2.5 rounded-[9px] px-2.5 py-1.5 text-left text-[12.5px] transition", sel === i ? "bg-primary-surface" : "hover:bg-surface-2")}><span className={cn("num w-11 font-semibold", sel === i ? "text-primary" : "text-muted")}>{t.time}</span><span className={sel === i ? "font-semibold" : "text-fg-2"}>{t.task}</span></button></li>)}</ol>
            <p className="mt-1.5 rounded-[9px] bg-surface-2 px-3 py-2 text-[12px] leading-relaxed text-fg-2">{a.day[sel].purpose}</p>
          </div>
          <div className="rounded-[12px] border border-border p-3">
            <div className="flex items-baseline gap-2"><span className="num text-[26px] font-bold">{m.requiredMet}<span className="text-[15px] text-muted">/{m.requiredTotal}</span></span><span className="text-[12.5px] text-fg-2">필수요건에 내 프로젝트 근거가 있어요</span></div>
            <ul className="mt-1.5 space-y-0.5 text-[12px] text-fg-2">{m.topProjects.slice(0, 2).map((t) => <li key={t.project.id} className="flex gap-1.5"><Check className="mt-0.5 size-3.5 shrink-0 text-success" /><span className="truncate">{t.project.name}</span></li>)}</ul>
          </div>
        </div>
      </div>
      <NextBox title="이 직무에 관심이 생겼나요?" desc={`${CO.name}가 어떤 사업을 하고, 왜 이 직무를 채용하는지 알아보세요.`}>
        <Button size="sm" onClick={() => go("company")}>{CO.name} 분석하기<ArrowRight /></Button>
        <Button size="sm" variant={saved ? "soft" : "secondary"} onClick={() => setSaved((s) => !s)} aria-pressed={saved}>{saved ? <BookmarkCheck /> : <Bookmark />}{saved ? "저장됨" : "관심 공고에 저장"}</Button>
      </NextBox>
    </div>
  );
}

function StepCompany({ go }: { go: (k: StepKey) => void }) {
  const { companyQ } = useDemo();
  const examples = [
    `${CO.hiringThemes[0]?.change ?? "사업 전략"} → "이 변화에서 제가 기여할 수 있는 부분은…"`,
    `${CO.hiringThemes[1]?.change ?? "신규 사업"} → 3년 차에 맡고 싶은 일로 연결`,
    companyQ ? `"${companyQ.question}"` : "최근 공시 기반 질문",
    "시장 조사·재무 분석 요건 → KAIST 기업 분석 프로젝트",
    "경쟁사와 다른 점을 한 문장으로",
  ];
  return (
    <div>
      <div className="flex items-center gap-3">
        <CompanyMark name={CO.name} color={CO.color} size={44} className="rounded-[12px]" />
        <div>
          <div className="text-[20px] font-bold tracking-[-0.02em]">{CO.name}</div>
          <div className="mt-0.5 inline-flex items-center gap-1.5 rounded-full bg-primary-surface px-2.5 py-0.5 text-[12px] font-medium text-primary"><Target className="size-3" />글로벌 사업 전략 직무를 기준으로 분석하고 있어요.</div>
        </div>
      </div>
      <div className="mt-4 flex gap-1 overflow-x-auto border-b border-border text-[13px]">{["개요", "재무 분석", "공시 분석", "심층 리포트"].map((t, i) => <span key={t} className={cn("-mb-px shrink-0 border-b-2 px-3 py-2", i === 0 ? "border-fg font-medium text-fg" : "border-transparent text-muted")}>{t}</span>)}</div>
      <div className="mt-4 overflow-hidden rounded-[12px] border border-border">
        <table className="w-full text-[12.5px]">
          <thead><tr className="bg-surface-2/60 text-left text-[11.5px] text-muted"><th className="px-3 py-2 font-medium">분석 내용</th><th className="px-3 py-2 font-medium">지원에 활용하는 방법</th><th className="hidden px-3 py-2 font-medium md:table-cell">{CO.name} 예시</th></tr></thead>
          <tbody>{COMPANY_USES.map((r, i) => <tr key={r.what} className="border-t border-border"><td className="px-3 py-2 font-medium">{r.what}</td><td className="px-3 py-2"><span className="inline-flex items-center gap-1 text-primary"><ArrowRight className="size-3" />{r.use}</span></td><td className="hidden px-3 py-2 text-fg-2 md:table-cell"><span className="line-clamp-1">{examples[i]}</span></td></tr>)}</tbody>
        </table>
      </div>
      <NextBox title={`${CO.name} 지원을 준비해 볼까요?`} desc="분석한 기업 정보와 내 경험을 바탕으로 지원서를 작성하고 면접을 준비하세요.">
        <Button size="sm" onClick={() => go("docs")}>맞춤 지원서 작성하기<ArrowRight /></Button>
        <Button size="sm" variant="secondary" onClick={() => go("interview")}>AI 면접 준비하기<ArrowRight /></Button>
      </NextBox>
    </div>
  );
}

function StepDocs({ go }: { go: (k: StepKey) => void }) {
  const { v, a, m } = useDemo();
  const linked = [
    ["지원 기업", CO.name],
    ["지원 직무", `${v.title} · ${JOB.department}`],
    ["채용공고 원문", `v${v.version} · ${v.changeNote ?? "최신"}`],
    ["요구 역량", a.competencies.slice(0, 3).map((c) => c.label).join(" · ")],
    ["기업 분석 결과", CO.hiringThemes.map((h) => h.change).join(" · ")],
    ["MY 커리어", `적용한 프로젝트 중 이 공고에 맞는 ${m.topProjects.length}개`],
  ];
  return (
    <div>
      <div className="text-[20px] font-bold tracking-[-0.02em]">{CO.name} {v.title} 지원서</div>
      <p className="mt-1 text-[13px] text-fg-2">기업 분석에서 넘어오면 아래 정보가 자동으로 연결돼요. 다시 입력할 필요가 없어요.</p>
      <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_1fr]">
        <ul className="space-y-1.5">{linked.map(([k, val]) => <li key={k} className="flex items-start gap-2.5 rounded-[10px] border border-border px-3 py-2 text-[12.5px]"><span className="mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full bg-success text-white"><Check className="size-3" /></span><span className="w-[92px] shrink-0 text-muted">{k}</span><span className="min-w-0 flex-1 font-medium">{val}</span></li>)}</ul>
        <div>
          <div className="mb-2 text-[12px] font-semibold text-muted">지원서에 먼저 넣을 프로젝트</div>
          <ol className="space-y-1.5">{m.topProjects.slice(0, 3).map((t) => <li key={t.project.id} className="flex gap-2.5 rounded-[10px] bg-surface-2 px-3 py-2"><span className="num text-[14px] font-bold text-primary">{t.rank}</span><div className="min-w-0"><div className="truncate text-[12.5px] font-semibold">{t.project.name}</div><div className="line-clamp-1 text-[11.5px] text-muted">{t.reason}</div></div></li>)}</ol>
          <div className="mt-3 flex flex-wrap gap-2">{[["경력기술서 작성", FileText], ["자기소개서 작성", PenLine], ["강점과 약점 분석", ClipboardList]].map(([l, I]) => { const Icon = I as typeof FileText; return <span key={l as string} className="inline-flex h-8 items-center gap-1.5 rounded-[9px] border border-border bg-surface px-3 text-[12.5px] font-medium"><Icon className="size-3.5 text-primary" />{l as string}</span>; })}</div>
        </div>
      </div>
      <NextBox title="지원서를 다 썼다면" desc="작성한 지원서가 그대로 면접 질문의 재료가 돼요.">
        <Button size="sm" onClick={() => go("interview")}>작성한 지원서로 면접 준비하기<ArrowRight /></Button>
      </NextBox>
    </div>
  );
}

function StepInterview({ go }: { go: (k: StepKey) => void }) {
  const { v, a, m, companyQ } = useDemo();
  const top = m.topProjects[0]?.project;
  const qs = [
    { src: "공고 기반", q: `'${a.responsibilities[0]?.text}' 업무에서 가장 먼저 확인할 지표는 무엇인가요?` },
    { src: "기업 전략 기반", q: companyQ?.question ?? `${CO.name}의 '${CO.hiringThemes[0]?.change}'에서 이 직무의 역할은?` },
    { src: "자기소개서 기반", q: "자기소개서에 쓴 시장 조사 경험에서, 처음 가설이 틀렸던 순간이 있었나요?" },
    { src: "프로젝트 기반", q: top ? `'${top.name}'에서 본인이 맡은 역할과 결과를 숫자로 설명해 주세요.` : "대표 프로젝트의 역할과 결과를 설명해 주세요." },
    { src: "경력기술서 꼬리 질문", q: "그 결과를 본인 기여라고 볼 수 있는 근거는 무엇인가요?" },
  ];
  return (
    <div>
      <div className="text-[20px] font-bold tracking-[-0.02em]">{CO.name} {v.title} 모의 면접</div>
      <p className="mt-1 text-[13px] text-fg-2">채용공고, 기업 분석 결과, 작성한 지원서를 바탕으로 면접을 준비했어요.</p>
      <ol className="mt-4 space-y-2">
        {qs.map((x, i) => (
          <li key={x.src} className="flex items-start gap-3 rounded-[12px] border border-border px-3.5 py-2.5">
            <span className="num mt-0.5 text-[12px] font-semibold text-muted">Q{i + 1}</span>
            <div className="min-w-0 flex-1"><Badge size="sm" tone={i === 4 ? "warning" : "primary"}>{x.src}</Badge><div className="mt-1 text-[13.5px] leading-snug font-medium">{x.q}</div></div>
          </li>
        ))}
      </ol>
      <NextBox title="실제 지원 기업과 내 경험에 맞춘 면접" desc="답변하면 근거·구조·수치 사용을 바로 피드백하고, 꼬리 질문을 이어서 해요.">
        <Button size="sm" onClick={() => go("manage")}>AI 모의 면접 시작하기<ArrowRight /></Button>
      </NextBox>
    </div>
  );
}

function StepManage() {
  const { v } = useDemo();
  const stages = ["관심", "지원 준비", "서류 전형", "면접", "처우 협의", "입사 준비"];
  const at = 1;
  return (
    <div>
      <div className="text-[20px] font-bold tracking-[-0.02em]">지원 현황부터 입사 준비까지</div>
      <p className="mt-1 text-[13px] text-fg-2">단계를 옮기면 그 단계에 필요한 것을 알아서 준비해요.</p>
      <ol className="mt-4 grid grid-cols-3 gap-1.5 sm:grid-cols-6">
        {stages.map((s, i) => (
          <li key={s} className={cn("rounded-[10px] border px-2 py-2 text-center text-[12px]", i === at ? "border-primary bg-primary-surface font-semibold text-primary" : i < at ? "border-border bg-surface-2 text-fg-2" : "border-dashed border-border text-muted")}>{s}</li>
        ))}
      </ol>
      <div className="mt-3 flex items-center gap-3 rounded-[12px] border border-border px-3.5 py-3">
        <CompanyMark name={CO.name} color={CO.color} size={34} className="rounded-[9px]" />
        <div className="min-w-0 flex-1"><div className="text-[13.5px] font-semibold">{CO.name} · {v.title}</div><div className="text-[12px] text-muted">지원서 2개 작성 · 모의 면접 1회 · 마감 {dday(v.deadline)}</div></div>
        <Badge tone="primary">지원 준비</Badge>
      </div>
      <ul className="mt-4 grid gap-2 sm:grid-cols-3">
        {[
          [CalendarClock, "마감·면접 일정", "다가오면 알림·승인에서 먼저 알려 줘요"],
          [Mic, "서류 합격 표시", "면접 준비 패키지를 바로 만들어요"],
          [Sparkles, "처우 협의 단계", "오퍼 비교표와 협상 포인트를 준비해요"],
        ].map(([I, t, d]) => { const Icon = I as typeof Mic; return <li key={t as string} className="rounded-[12px] bg-surface-2 p-3"><Icon className="size-4 text-primary" /><div className="mt-1.5 text-[13px] font-semibold">{t as string}</div><div className="mt-0.5 text-[12px] text-fg-2">{d as string}</div></li>; })}
      </ul>
    </div>
  );
}

const AUTO_MS = 6000;
const RM = "(prefers-reduced-motion: reduce)";
/** 움직임 줄이기 설정 (서버에서는 꺼진 것으로 본다) */
function useReducedMotion() {
  return React.useSyncExternalStore(
    (cb) => { const mq = window.matchMedia(RM); mq.addEventListener("change", cb); return () => mq.removeEventListener("change", cb); },
    () => window.matchMedia(RM).matches,
    () => false,
  );
}

export function FlowShowcase() {
  const [step, setStep] = React.useState<StepKey>("job");
  const idx = STEPS.findIndex((s) => s.key === step);
  const panelRef = React.useRef<HTMLDivElement>(null);
  const sectionRef = React.useRef<HTMLElement>(null);
  // 자동 넘김: 섹션이 화면에 보일 때만, 마우스를 올리거나 초점이 들어오면 멈춤, 직접 누르면 그만둔다
  const [auto, setAuto] = React.useState(true);
  const [hover, setHover] = React.useState(false);
  const [inView, setInView] = React.useState(false);
  const reduce = useReducedMotion();
  React.useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { threshold: 0.35 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const running = auto && !hover && inView && !reduce;
  React.useEffect(() => {
    if (!running) return;
    const t = setTimeout(() => setStep(STEPS[(idx + 1) % STEPS.length].key), AUTO_MS);
    return () => clearTimeout(t);
  }, [running, idx]);

  const go = (k: StepKey) => {
    setAuto(false);
    setStep(k);
    // 다음 단계 버튼으로 넘어가면 화면 위쪽이 보이게
    requestAnimationFrame(() => {
      const el = panelRef.current;
      if (el && el.getBoundingClientRect().top < 80) el.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  };
  const cur = STEPS[idx];
  return (
    <section ref={sectionRef} id="flow" className="mx-auto max-w-[1120px] scroll-mt-20 px-5 py-24">
      <div className="max-w-2xl">
        <Badge tone="primary"><Compass />공고 하나로</Badge>
        <h2 className="mt-4 text-[30px] leading-tight font-bold tracking-[-0.035em] md:text-[38px]">채용공고 하나를 넣으면,<br />면접 준비까지 이어져요.</h2>
        <p className="mt-4 text-[16px] leading-relaxed text-fg-2">같은 정보를 다시 입력할 필요가 없어요. 공고에서 시작해 기업 분석, 지원서, 면접, 지원 관리까지 한 줄로 연결돼요. {CO.name} 글로벌 사업 전략 공고로 따라가 보세요.</p>
      </div>

      <ol className="no-scrollbar mt-10 flex items-stretch gap-1 overflow-x-auto" aria-label="5단계">
        {STEPS.map((s, i) => {
          const on = s.key === step;
          const done = i < idx;
          return (
            <li key={s.key} className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={() => go(s.key)}
                aria-current={on ? "step" : undefined}
                className={cn("relative flex items-center gap-2.5 overflow-hidden rounded-[12px] border px-3.5 py-2.5 text-left transition", on ? "border-fg bg-fg text-bg" : done ? "border-border bg-surface text-fg" : "border-border bg-surface text-fg-2 hover:border-border-strong")}
              >
                <span className={cn("num flex size-6 items-center justify-center rounded-full text-[12px] font-bold", on ? "bg-bg text-fg" : done ? "bg-success text-white" : "bg-surface-2 text-fg-2")}>{done ? <Check className="size-3.5" /> : i + 1}</span>
                <span className="text-[14px] font-semibold whitespace-nowrap">{s.t}</span>
                {/* 다음 단계까지 남은 시간 */}
                {on && auto && !reduce && (
                  <span key={`${step}-${inView}`} aria-hidden className="absolute inset-x-0 bottom-0 h-[3px] origin-left bg-primary" style={{ animation: `flow-progress ${AUTO_MS}ms linear forwards`, animationPlayState: running ? "running" : "paused" }} />
                )}
              </button>
              {i < STEPS.length - 1 && <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden />}
            </li>
          );
        })}
      </ol>

      <div className="mt-2 flex items-center gap-2 text-[12px] text-muted">
        {auto && !reduce ? (
          <><span className="relative flex size-1.5"><span className={cn("absolute inline-flex size-full rounded-full bg-primary opacity-60", running && "animate-ping")} /><span className="relative size-1.5 rounded-full bg-primary" /></span>{running ? "6초마다 다음 단계로 넘어가요 · 마우스를 올리면 멈춰요" : "잠시 멈춤"}<button type="button" onClick={() => setAuto(false)} className="ml-1 underline-offset-2 hover:text-fg hover:underline">자동 넘김 끄기</button></>
        ) : (
          <button type="button" onClick={() => setAuto(true)} className="underline-offset-2 hover:text-fg hover:underline" disabled={reduce}>{reduce ? "움직임 줄이기 설정이라 자동으로 넘기지 않아요" : "자동 넘김 다시 켜기"}</button>
        )}
      </div>

      <div ref={panelRef} onPointerEnter={(e) => { if (e.pointerType === "mouse") setHover(true); }} onPointerLeave={() => setHover(false)} onFocus={() => setHover(true)} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setHover(false); }} className="mt-4 scroll-mt-24 overflow-hidden rounded-[18px] border border-border bg-surface shadow-[var(--shadow-lg)]">
        <div className="flex items-center gap-3 border-b border-border bg-surface-2/60 px-4 py-2.5">
          <div className="flex gap-1.5"><span className="size-2.5 rounded-full bg-border-strong" /><span className="size-2.5 rounded-full bg-border-strong" /><span className="size-2.5 rounded-full bg-border-strong" /></div>
          <div className="flex-1 truncate text-center text-[12px] text-muted">Stable Signal · {cur.where}</div>
          <span className="num text-[12px] text-muted">{idx + 1} / {STEPS.length}</span>
        </div>
        <div key={step} className="min-h-[560px] animate-fade-in p-5 md:p-6">
          {step === "job" && <StepJob go={go} />}
          {step === "company" && <StepCompany go={go} />}
          {step === "docs" && <StepDocs go={go} />}
          {step === "interview" && <StepInterview go={go} />}
          {step === "manage" && <StepManage />}
        </div>
      </div>
      <p className="mt-3 text-[12px] text-muted">실제 기업명을 사용한 가상 공고와 데모 사용자 정다라의 가상 프로필로 계산한 화면이에요.</p>
    </section>
  );
}
