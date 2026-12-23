"use client";
/**
 * 랜딩 · 공고 하나로 이어지는 5단계 (LG전자·삼성전자 예제 공고).
 * 공고 분석 → 기업 분석 → 지원서 작성 → AI 면접 → 처우 협의·입사 준비.
 * 각 단계는 실제 앱 화면을 줄여 놓은 모습이고, 아래 버튼을 누르면 다음 단계로 넘어간다.
 * 숫자와 문장은 데모 데이터(가상 공고·데모 사용자 정다라)에서 계산한다.
 */
import * as React from "react";
import Link from "next/link";
import { ArrowRight, Bookmark, BookmarkCheck, Building2, Check, ChevronRight, ClipboardList, Compass, FileText, Flag, Handshake, Mic, PenLine, Target } from "lucide-react";
import { Badge, CompanyMark, InferBadge, MockBadge } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { analyzeJob, matchJob } from "@/features/analysis";
import { JOBS, currentVersion } from "@/mocks/jobs";
import { COMPANIES } from "@/mocks/companies";
import { PROFILES, PROJECTS } from "@/mocks/users";
import { QUESTIONS } from "@/mocks/interview";
import { OFFERS } from "@/mocks/users";
import { ROLES } from "@/mocks/roles";
import { cn } from "@/lib/utils";

const EXAMPLE_JOBS = [
  { id: "lg-tvod", label: "LG전자 TVOD 제휴마케팅" },
  { id: "samsung-gbs", label: "삼성전자 글로벌 사업 전략" },
] as const;
type DemoJob = (typeof EXAMPLE_JOBS)[number]["id"];
type StepProps = { jobId: DemoJob; go: (key: StepKey) => void };

const STEPS = [
  { key: "job", icon: Compass, t: "공고 분석", where: "직무 탐색 › 공고 검색 · 공고 직접 분석" },
  { key: "company", icon: Building2, t: "기업 분석", where: "기업 분석" },
  { key: "docs", icon: PenLine, t: "지원서 작성", where: "지원서 작성" },
  { key: "interview", icon: Mic, t: "AI 면접", where: "면접 준비 › AI 모의 면접" },
  { key: "after", icon: Handshake, t: "처우·입사 준비", where: "지원 관리 › 처우 협의 · 입사 준비" },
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

function useDemo(jobId: DemoJob) {
  return React.useMemo(() => {
    const JOB = JOBS.find((job) => job.id === jobId)!;
    const CO = COMPANIES.find((company) => company.id === JOB.companyId)!;
    const v = currentVersion(JOB);
    const a = analyzeJob(JOB);
    const m = matchJob({ jobId: JOB.id, userId: "dara", roleKey: JOB.roleKey, version: v, projects: PROJECTS.filter((p) => p.userId === "dara"), profile: PROFILES.dara });
    const companyQ = QUESTIONS.find((q) => q.companyId === CO.id);
    return { JOB, CO, v, a, m, companyQ };
  }, [jobId]);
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

function StepJob({ go, jobId }: StepProps) {
  const { JOB, CO, v, a, m } = useDemo(jobId);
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
            <div className="mb-2 flex items-center gap-2 text-[12px] font-semibold text-muted">입사 후 미리보기 · 입사 후 하루 <InferBadge /></div>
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

function StepCompany({ go, jobId }: StepProps) {
  const { CO, v, m, companyQ } = useDemo(jobId);
  const examples = [
    `${CO.hiringThemes[0]?.change ?? "사업 전략"} → "이 변화에서 제가 기여할 수 있는 부분은…"`,
    `${CO.hiringThemes[1]?.change ?? "신규 사업"} → 3년 차에 맡고 싶은 일로 연결`,
    companyQ ? `"${companyQ.question}"` : "최근 공시 기반 질문",
    m.topProjects[0] ? `공고 요건 → ${m.topProjects[0].project.name}` : "공고 요건과 내 경험 비교",
    "경쟁사와 다른 점을 한 문장으로",
  ];
  return (
    <div>
      <div className="flex items-center gap-3">
        <CompanyMark name={CO.name} color={CO.color} size={44} className="rounded-[12px]" />
        <div>
          <div className="text-[20px] font-bold tracking-[-0.02em]">{CO.name}</div>
          <div className="mt-0.5 inline-flex items-center gap-1.5 rounded-full bg-primary-surface px-2.5 py-0.5 text-[12px] font-medium text-primary"><Target className="size-3" />{v.title} 직무를 기준으로 분석하고 있어요.</div>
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

function StepDocs({ go, jobId }: StepProps) {
  const { JOB, CO, v, a, m } = useDemo(jobId);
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

function StepInterview({ go, jobId }: StepProps) {
  const { CO, v, a, m, companyQ } = useDemo(jobId);
  const top = m.topProjects[0]?.project;
  const qs = [
    { src: "공고 기반", q: `'${a.responsibilities[0]?.text}' 업무에서 가장 먼저 확인할 지표는 무엇인가요?` },
    { src: "기업 전략 기반", q: companyQ?.question ?? `${CO.name}의 '${CO.hiringThemes[0]?.change}'에서 이 직무의 역할은?` },
    { src: "자기소개서 기반", q: "자기소개서에 쓴 경험에서, 처음 가설이 틀렸던 순간이 있었나요?" },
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
        <Button size="sm" onClick={() => go("after")}>합격 후 준비 보기<ArrowRight /></Button>
      </NextBox>
    </div>
  );
}

/** 첫해 보상 (만 원): 기본급 + 고정 수당 + 성과급 + 복지 + 사이닝 */
const firstYear = (o: (typeof OFFERS)[number]) => o.base + o.fixedAllowance + o.bonus + o.welfare + o.signing;

/** 90일 계획 한 줄: 그 시기 할 일 + 익힐 것 (입사 준비 화면과 같은 직무 데이터) */
const step90 = (lt?: { tasks: string[]; growth: string[] }) => (lt ? [...lt.tasks.slice(0, 2), lt.growth[0]].filter(Boolean).join(" · ") : "");

function StepAfter({ go, jobId }: StepProps) {
  const { JOB, CO } = useDemo(jobId);
  const cur = OFFERS.find((o) => o.isCurrent);
  const offers = OFFERS.filter((o) => !o.isCurrent);
  const best = Math.max(...offers.map(firstYear));
  const asks = offers.flatMap((o) => o.unknown.map((u) => `${o.company} · ${u}`)).slice(0, 3);
  const role = ROLES[JOB.roleKey];
  const plan = [
    { t: "입사 전", item: `${CO.name} 최근 공시·IR 다시 읽기` },
    { t: "1~30일", item: step90(role.longTerm[1]) || "팀 KPI와 보고 체계 파악" },
    { t: "31~60일", item: step90(role.longTerm[2]) || "주간 리포트 직접 작성" },
    { t: "61~90일", item: step90(role.longTerm[3]) || "첫 성과 지표 공유" },
  ];
  const won = (n: number) => `${n.toLocaleString()}만`;
  return (
    <div>
      <div className="text-[20px] font-bold tracking-[-0.02em]">합격 후, 처우 협의와 입사 준비까지</div>
      <p className="mt-1 text-[13px] text-fg-2">최종 합격을 표시하면 받은 오퍼를 한 표로 비교하고, 입사 첫 90일 계획을 직무에 맞춰 만들어요.</p>
      <div className="mt-4 grid gap-3 lg:grid-cols-[1.25fr_1fr]">
        <div className="rounded-[14px] border border-border p-4">
          <div className="flex items-center gap-2 text-[14px] font-semibold"><Handshake className="size-4 text-primary" />처우 협의 · 오퍼 비교<MockBadge className="ml-auto" /></div>
          <table className="mt-3 w-full text-[12.5px]">
            <thead><tr className="text-left text-[11.5px] text-muted"><th className="pb-1.5 font-medium">회사</th><th className="pb-1.5 text-right font-medium">기본 연봉</th><th className="pb-1.5 text-right font-medium">첫해 총보상</th><th className="pb-1.5 text-right font-medium">지금 대비</th></tr></thead>
            <tbody className="divide-y divide-border">
              {[...(cur ? [cur] : []), ...offers].map((o) => {
                const diff = cur && !o.isCurrent ? Math.round(((firstYear(o) - firstYear(cur)) / firstYear(cur)) * 100) : null;
                return (
                  <tr key={o.id} className={cn(o.isCurrent && "text-fg-2")}>
                    <td className="py-2 font-medium">{o.isCurrent ? "현재 회사" : o.company}{!o.isCurrent && firstYear(o) === best && <Badge size="sm" tone="primary" className="ml-1.5">총보상 최고</Badge>}</td>
                    <td className="num py-2 text-right">{won(o.base)}</td>
                    <td className="num py-2 text-right font-semibold">{won(firstYear(o))}</td>
                    <td className={cn("num py-2 text-right", diff !== null && diff > 0 ? "text-success" : "text-muted")}>{diff === null ? "-" : `${diff > 0 ? "+" : ""}${diff}%`}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {asks.length > 0 && (
            <div className="mt-3 rounded-[10px] bg-surface-2 p-3">
              <div className="text-[12px] font-semibold">아직 모르는 조건 → HR 질문 초안</div>
              <ul className="mt-1.5 flex flex-wrap gap-1.5">{asks.map((a) => <li key={a} className="rounded-full border border-border bg-surface px-2 py-0.5 text-[11.5px] text-fg-2">{a}</li>)}</ul>
              <p className="mt-1.5 text-[11.5px] text-muted">승인하면 보낸 기록으로 남아요.</p>
            </div>
          )}
        </div>
        <div className="rounded-[14px] border border-border p-4">
          <div className="flex items-center gap-2 text-[14px] font-semibold"><Flag className="size-4 text-primary" />입사 준비 · 첫 90일</div>
          <div className="mt-0.5 text-[12px] text-muted">{CO.name} · {JOB.title}</div>
          <ol className="mt-3 space-y-2">
            {plan.map((p, i) => (
              <li key={p.t} className="flex items-start gap-2.5">
                <span className="num mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-primary-surface text-[11px] font-bold text-primary">{i + 1}</span>
                <div className="min-w-0"><div className="text-[11.5px] font-semibold text-muted">{p.t}</div><div className="text-[13px] leading-snug">{p.item}</div></div>
              </li>
            ))}
          </ol>
          <p className="mt-3 text-[11.5px] text-muted">지원할 때 쓴 프로젝트와 직무 요건으로 학습 계획과 상사에게 물어볼 질문도 함께 만들어요.</p>
        </div>
      </div>
      <NextBox title="공고 하나로 입사 첫날까지" desc="분석한 공고·기업·지원서·면접 기록이 합격 후 준비에도 그대로 이어져요.">
        <Button size="sm" variant="secondary" onClick={() => go("job")}>처음부터 다시 보기</Button>
      </NextBox>
    </div>
  );
}

const AUTO_MS = 3000;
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
  const [jobId, setJobId] = React.useState<DemoJob>("lg-tvod");
  const [step, setStep] = React.useState<StepKey>("job");
  const idx = STEPS.findIndex((s) => s.key === step);
  const panelRef = React.useRef<HTMLDivElement>(null);
  const sectionRef = React.useRef<HTMLElement>(null);
  // 자동 넘김(3초): 섹션이 화면에 보일 때만, 마우스를 올리거나 초점이 들어오면 잠시 멈춤, 단계나 공고를 직접 누르면 그만둔다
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
      if (el && el.getBoundingClientRect().top < 80) el.scrollIntoView({ behavior: reduce ? "instant" : "smooth", block: "start" });
    });
  };
  const cur = STEPS[idx];
  return (
    <section ref={sectionRef} id="flow" className="mx-auto max-w-[1120px] scroll-mt-20 px-5 py-24">
      <div className="max-w-2xl">
        <Badge tone="primary"><Compass />공고 하나로</Badge>
        <h2 className="mt-4 text-[30px] leading-tight font-bold tracking-[-0.035em] md:text-[38px]">채용공고 하나를 넣으면,<br />입사 준비까지 이어져요.</h2>
        <p className="mt-4 text-[16px] leading-relaxed text-fg-2">같은 정보를 다시 입력할 필요가 없어요. 공고에서 시작해 기업 분석, 지원서, 면접, 합격 후 처우 협의와 입사 준비까지 한 줄로 연결돼요.</p>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-2" role="group" aria-label="이용 흐름 예제 공고">
        {EXAMPLE_JOBS.map((job) => <Button key={job.id} size="sm" variant={jobId === job.id ? "primary" : "secondary"} aria-pressed={jobId === job.id} onClick={() => { setJobId(job.id); go("job"); }}>{job.label}</Button>)}
        <Link href={`/jobs/${jobId}?instant=1`} className="inline-flex items-center gap-1 px-2 text-sm font-semibold text-primary hover:underline">선택한 예제 공고 열기<ArrowRight className="size-4" /></Link>
      </div>

      <ol className="no-scrollbar mt-6 flex items-stretch gap-1 overflow-x-auto" aria-label="5단계">
        {STEPS.map((s, i) => {
          const on = s.key === step;
          const done = i < idx;
          return (
            <li key={s.key} className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={() => go(s.key)}
                aria-current={on ? "step" : undefined}
                className={cn("group relative flex cursor-pointer items-center gap-2.5 overflow-hidden rounded-[12px] border px-3.5 py-2.5 text-left transition active:scale-[0.97]", on ? "border-fg bg-fg text-bg" : "border-border bg-surface hover:border-fg-2/40 hover:bg-surface-3 hover:text-fg active:bg-border", !on && (done ? "text-fg" : "text-fg-2"))}
              >
                <span className={cn("num flex size-6 items-center justify-center rounded-full text-[12px] font-bold", on ? "bg-bg text-fg" : done ? "bg-success text-white" : "bg-surface-2 text-fg-2 group-hover:bg-surface group-hover:text-fg")}>{done ? <Check className="size-3.5" /> : i + 1}</span>
                <span className="text-[14px] font-semibold whitespace-nowrap">{s.t}</span>
                {/* 다음 단계까지 남은 시간 */}
                {on && auto && !reduce && (
                  <span key={`${step}-${inView}`} aria-hidden className="absolute inset-x-0 bottom-0 h-1 origin-left bg-[#a5b4fc] dark:bg-primary" style={{ animation: `flow-progress ${AUTO_MS}ms linear forwards`, animationPlayState: running ? "running" : "paused" }} />
                )}
              </button>
              {i < STEPS.length - 1 && <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden />}
            </li>
          );
        })}
      </ol>


      <div ref={panelRef} onPointerEnter={(e) => { if (e.pointerType === "mouse") setHover(true); }} onPointerLeave={() => setHover(false)} onFocus={() => setHover(true)} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setHover(false); }} className="mt-4 scroll-mt-24 overflow-hidden rounded-[18px] border border-border bg-surface shadow-[var(--shadow-lg)]">
        <div className="flex items-center gap-3 border-b border-border bg-surface-2/60 px-4 py-2.5">
          <div className="flex gap-1.5"><span className="size-2.5 rounded-full bg-border-strong" /><span className="size-2.5 rounded-full bg-border-strong" /><span className="size-2.5 rounded-full bg-border-strong" /></div>
          <div className="flex-1 truncate text-center text-[12px] text-muted">Stable Signal · {cur.where}</div>
          <span className="num text-[12px] text-muted">{idx + 1} / {STEPS.length}</span>
        </div>
        <div key={`${jobId}-${step}`} className="min-h-[560px] animate-fade-in p-5 md:p-6">
          {step === "job" && <StepJob go={go} jobId={jobId} />}
          {step === "company" && <StepCompany go={go} jobId={jobId} />}
          {step === "docs" && <StepDocs go={go} jobId={jobId} />}
          {step === "interview" && <StepInterview go={go} jobId={jobId} />}
          {step === "after" && <StepAfter go={go} jobId={jobId} />}
        </div>
      </div>
      <p className="mt-3 text-[12px] text-muted">실제 기업명을 사용한 가상 공고와 데모 사용자 정다라의 가상 프로필로 계산한 화면이에요.</p>
    </section>
  );
}
