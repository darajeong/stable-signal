"use client";
/**
 * 공고 분석 탭
 * ① 채용공고 원문 ② 한눈에 보기(요구 역량 포함) ③ 주요 업무 ④ 필요한 기술과 도구
 */
import * as React from "react";
import Link from "next/link";
import { Building2, ChevronDown, ChevronUp, Lightbulb, ListChecks, Sparkles } from "lucide-react";
import type { JobAnalysis, JobPosting, JobVersion, Project, RoleKey } from "@/types";
import { COMPANIES } from "@/mocks/companies";
import { Badge, Card, Skeleton } from "@/components/ui/primitives";
import { cn, fmtDateTime } from "@/lib/utils";
import { jobPostingSections } from "@/mocks/jd-text";
import { JD_DETAIL } from "@/mocks/jd-detail";
import { ROLES } from "@/mocks/roles";
import { fillCo, orgType, ROLE_PROFILE, ROLE_TECH } from "@/mocks/role-insight";

type Ver = Pick<JobVersion, "id" | "version" | "publishedAt" | "responsibilities" | "required" | "preferred" | "documents" | "changeNote">;
type Item = { key: string; text: string; added?: boolean; removed?: boolean };

function VerList({ title, items }: { title: string; items: Item[] }) {
  return (
    <>
      <div className="mt-4 text-[12px] font-semibold text-muted">{title}</div>
      <ul className="mt-1 space-y-1 text-[14px]">{items.map((x) => <li key={x.key} className={cn(x.added && "rounded bg-success-surface px-1 font-medium text-success", x.removed && "text-fg-2 line-through decoration-error/50")}>• {x.text}</li>)}</ul>
    </>
  );
}

/* ① 채용공고 원문: 버전이 바뀐 공고는 이전·현재를 나란히 (추가는 초록, 빠진 것은 취소선) */
export function PostingVersions({ versions, current, source, job }: { versions: Ver[]; current: number; source?: string; job?: JobPosting }) {
  const v = versions.find((x) => x.version === current) ?? versions[versions.length - 1];
  const prev = versions.find((x) => x.version === v.version - 1);
  const [more, setMore] = React.useState(false);
  const extra = job ? jobPostingSections(job).sections.filter((s) => ["회사 소개", "포지션 소개", "근무 조건", "전형 절차", "접수 기간"].includes(s.title)) : [];
  const diff = (ver: Ver, pick: (x: Ver) => string[]): Item[] => {
    const isCur = ver.version === v.version;
    return pick(ver).map((t, i) => ({ key: `${i}-${t}`, text: t, added: !!prev && isCur && !pick(prev).includes(t), removed: !!prev && !isCur && !pick(v).includes(t) }));
  };
  return (
    <div>
      <div className={cn("grid gap-4", prev && "lg:grid-cols-2")}>
        {[prev, v].filter((x): x is Ver => !!x).map((ver) => (
          <Card key={ver.id} className={cn("p-6", ver.version === v.version && prev && "border-primary/40")}>
            <div className="flex items-center gap-2"><Badge tone={ver.version === v.version ? "primary" : "neutral"}>v{ver.version} {ver.version === v.version ? "현재" : "이전"}</Badge><span className="text-[12px] text-muted">{fmtDateTime(ver.publishedAt)}</span></div>
            {ver.changeNote && <div className="mt-3 rounded-[10px] bg-warning-surface px-3 py-2 text-[13px] text-warning">{ver.changeNote}</div>}
            <VerList title="주요 업무" items={diff(ver, (x) => x.responsibilities)} />
            <VerList title="자격 요건" items={diff(ver, (x) => x.required.map((r) => r.text))} />
            <VerList title="우대 사항" items={diff(ver, (x) => x.preferred.map((r) => r.text))} />
            <div className="mt-4 text-[12px] font-semibold text-muted">제출 서류</div><div className="mt-1 text-[14px]">{ver.documents?.join(", ") ?? <span className="text-warning">표기 없음</span>}</div>
          </Card>
        ))}
      </div>
      {extra.length > 0 && (
        <div className="mt-3">
          <button type="button" onClick={() => setMore(!more)} aria-expanded={more} className="inline-flex items-center gap-1 text-[13px] font-medium text-primary hover:underline">{more ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}회사 소개 · 근무 조건 · 전형 절차 {more ? "접기" : "보기"}</button>
          {more && (
            <Card className="mt-2 grid gap-5 p-6 text-[14px] leading-relaxed md:grid-cols-2">
              {extra.map((s) => (
                <section key={s.title}>
                  <h4 className="text-[12px] font-semibold text-muted">{s.title}</h4>
                  {s.kind === "list" ? <ul className="mt-1 space-y-1">{s.lines.map((l) => <li key={l}>• {l}</li>)}</ul> : s.kind === "steps" ? <p className="mt-1">{s.lines.join(" → ")}</p> : s.lines.map((l) => <p key={l} className="mt-1">{l}</p>)}
                </section>
              ))}
            </Card>
          )}
        </div>
      )}
      {source && <p className="mt-3 text-[12px] text-muted">출처 · {source} · 실제 기업명을 사용한 가상 공고예요. 실제 서비스에서는 채용 사이트의 공고 본문이 그대로 들어가요.</p>}
    </div>
  );
}

/* ① 직접 분석한 공고: 붙여넣은 글 그대로 */
export function PastedOriginal({ text, source }: { text: string; source?: { source: string; url: string } | null }) {
  const [open, setOpen] = React.useState(false);
  const long = text.split("\n").length > 16 || text.length > 800;
  return (
    <Card className="overflow-hidden">
      <div className="border-b border-border bg-surface-2/50 px-6 py-3 text-[12px] text-muted">{source ? <>출처 · {source.source} <a href={source.url} target="_blank" rel="noreferrer" className="ml-1 text-primary hover:underline">원래 공고 열기</a></> : "직접 붙여넣은 공고 원문이에요."}</div>
      <pre className={cn("px-6 py-5 font-sans text-[14px] leading-relaxed whitespace-pre-wrap", long && !open && "max-h-[380px] overflow-hidden")}>{text.trim() || "원문이 없어요."}</pre>
      {long && <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="flex w-full items-center justify-center gap-1 border-t border-border py-3 text-[13px] font-medium text-primary hover:bg-surface-2">{open ? <><ChevronUp className="size-4" />접기</> : <><ChevronDown className="size-4" />원문 전체 보기</>}</button>}
    </Card>
  );
}

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return <div className="grid grid-cols-[88px_1fr] gap-3 py-2 text-[14px]"><dt className="text-muted">{k}</dt><dd>{v}</dd></div>;
}

/* ② 한눈에 보기: 왜 뽑을까 · 회사 특성 · 필수·우대 요건 · 요구 역량 */
export function JobGlance({ why, roleKey, companyName, companyId, job, counts, competencies, required, preferred }: { /** AI가 쓴 채용 이유. 없으면 직무별로 준비한 글 */ why?: string; roleKey: RoleKey; companyName: string; companyId?: string; job?: JobPosting; counts: { req: number; pref: number; met: number; total: number }; competencies: { label: string; weight: number }[]; required: string[]; preferred: string[] }) {
  const pr = ROLE_PROFILE[roleKey];
  const co = companyId ? COMPANIES.find((c) => c.id === companyId) : undefined;
  // 회사 채용 배경 중 이 직무와 이어지는 것만 (엉뚱한 배경을 보여 주지 않게)
  const words = [...ROLES[roleKey].name.split(/[\s·]/), ...ROLES[roleKey].keywords].filter((w) => w.length >= 2);
  const theme = co?.hiringThemes?.find((t) => words.some((w) => t.need.includes(w) || t.change.includes(w)));
  return (
    <div className="space-y-4">
      <Card className="border-primary/30 bg-primary-surface/40 p-5 sm:p-6">
        <div className="flex items-center gap-2 text-[14px] font-semibold text-primary"><Lightbulb className="size-4" aria-hidden />왜 이런 사람을 뽑으려 할까?</div>
        <p className="mt-2 text-[16px] leading-relaxed">{why ?? fillCo(pr.why, companyName)}</p>
        {theme && <p className="mt-3 text-[13px] text-fg-2">회사 상황 · {theme.change} → 필요한 역량: <b className="font-semibold text-fg">{theme.need}</b> <span className="text-muted">· 출처: {theme.source}</span></p>}
      </Card>
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="p-5">
          <div className="flex items-center gap-2 text-[14px] font-semibold"><Building2 className="size-4 text-muted" aria-hidden />회사 특성</div>
          {co ? (
            <dl className="mt-2 divide-y divide-border">
              <Row k="산업 분야" v={co.industry} />
              <Row k="조직 형태" v={`${orgType(co.market, co.employees)} · 직원 ${co.employees.toLocaleString()}명`} />
              <Row k="주요 서비스" v={co.products.slice(0, 4).join(", ")} />
              <Row k="고객 유형" v={co.customers.join(", ")} />
            </dl>
          ) : <p className="mt-3 text-[13px] leading-relaxed text-muted">직접 입력한 공고라 회사 정보가 없어요. 회사 이름으로 기업 분석에서 찾아보세요.</p>}
        </Card>
        <Card className="p-5">
          <div className="flex items-center gap-2 text-[14px] font-semibold"><ListChecks className="size-4 text-muted" aria-hidden />필수·우대 요건</div>
          <div className="mt-3 text-[12px] font-semibold text-fg">필수 <span className="num font-normal text-muted">{required.length}</span></div>
          <ul className="mt-1.5 space-y-1.5">{required.map((t, i) => <li key={`r${i}`} className="flex gap-2 text-[13px] leading-relaxed"><span className="mt-[8px] size-1.5 shrink-0 rounded-full bg-fg" aria-hidden />{t}</li>)}</ul>
          {preferred.length > 0 && <>
            <div className="mt-4 text-[12px] font-semibold text-fg">우대 <span className="num font-normal text-muted">{preferred.length}</span></div>
            <ul className="mt-1.5 space-y-1.5">{preferred.map((t, i) => <li key={`p${i}`} className="flex gap-2 text-[13px] leading-relaxed text-fg-2"><span className="mt-[8px] size-1.5 shrink-0 rounded-full border border-fg-2" aria-hidden />{t}</li>)}</ul>
          </>}
          {job && <p className="mt-4 border-t border-border pt-3 text-[12px] text-muted">{job.careerMin ? `경력 ${job.careerMin}년 이상` : "신입"} · {job.remote} · {job.location}</p>}
        </Card>
        <Card className="p-5">
          <div className="text-[14px] font-semibold">요구 역량</div>
          <ul className="mt-3 space-y-2.5">{competencies.slice(0, 6).map((c) => <li key={c.label} className="grid grid-cols-[104px_1fr_28px] items-center gap-2 text-[13px]"><span className="truncate">{c.label}</span><span className="h-1.5 overflow-hidden rounded-full bg-surface-3"><span className="block h-full rounded-full bg-primary" style={{ width: `${c.weight}%` }} /></span><span className="num text-right text-muted">{c.weight}</span></li>)}</ul>
          <p className="mt-3 text-[11px] text-muted">{why ? "AI가 공고를 읽고 본 상대 중요도예요. 가장 중요한 역량이 100에 가까워요." : "필수 요건(가중치 2)·우대 사항(1)·직무 특성에서 계산한 상대 중요도예요."}</p>
          <div className="mt-3 grid grid-cols-3 gap-2 text-center">
            {[["필수", counts.req], ["우대", counts.pref], ["내 근거", `${counts.met}/${counts.total}`]].map(([k, v]) => <div key={k} className="rounded-[10px] bg-surface-2 py-2"><div className="num text-[16px] font-bold">{v}</div><div className="text-[11px] text-muted">{k}</div></div>)}
          </div>
        </Card>
      </div>
    </div>
  );
}

/* ③ 주요 업무 */
const TASK_EXAMPLES: Record<string, Record<string, string>> = {
  "lg-tvod": {
    [JD_DETAIL["lg-tvod"].tasks[0].text]: "p-data",
    [JD_DETAIL["lg-tvod"].tasks[1].text]: "p-ott",
    [ROLES["partner-mkt"].responsibilities[1].text]: "p-data",
  },
  "samsung-gbs": {
    [JD_DETAIL["samsung-gbs"].tasks[0].text]: "p-kaist",
    [ROLES["new-biz"].responsibilities[0].text]: "p-sea",
    [ROLES["new-biz"].responsibilities[1].text]: "p-bundle",
  },
};

export function Tasks({ a, jobId, projects = [], examplesOnly = false, meaning = "guide" }: { /** 업무 풀이를 누가 썼는지 */ meaning?: "ai" | "wait" | "guide"; a: JobAnalysis; jobId?: string; projects?: Project[]; examplesOnly?: boolean }) {
  const examples = jobId ? TASK_EXAMPLES[jobId] : undefined;
  const tasks = examplesOnly ? a.responsibilities.filter((task) => examples?.[task.text]) : a.responsibilities;
  return (
    <ol className="grid gap-3 md:grid-cols-2">{tasks.map((r, i) => {
      const project = projects.find((item) => !item.archived && item.id === examples?.[r.text]);
      return (
      <li key={r.text}><Card className="h-full p-5"><div className="num text-[12px] font-semibold text-primary">업무 {i + 1}</div><div className="mt-1 text-[15px] font-semibold">{r.text}</div>
        {meaning === "wait" ? <Skeleton className="mt-2 h-10" /> : <p className="mt-2 flex gap-1.5 text-[13px] leading-relaxed text-fg-2">{meaning === "ai" && <Sparkles className="mt-0.5 size-3.5 shrink-0 text-primary" aria-label="AI 풀이" />}{r.meaning}</p>}
        {project && <div className="mt-3 border-t border-border pt-3 text-sm">
          <p className="text-xs text-muted">연결해 볼 내 경험</p>
          <Link href={`/career/experience?open=${encodeURIComponent(project.id)}#project-archive`} className="font-medium text-primary hover:underline">{project.name}</Link>
          <p className="mt-1 text-fg-2">{project.role} · {project.outcome}</p>
        </div>}
      </Card></li>
    ); })}</ol>
  );
}

/* ⑥ 필요한 기술과 도구 */
export function ToolsNeeded({ ai, roleKey, text }: { ai?: { skills: string[]; tools: string[] } | null; roleKey: RoleKey; text: string }) {
  const low = text.toLowerCase();
  const inJd = (t: string) => t.replace(/\(.*\)/, "").split(/[·,]/).some((part) => { const k = part.trim().toLowerCase(); return k.length >= 2 && low.includes(k); });
  const groups: [string, string[]][] = [["기술·지식", [...new Set(ai?.skills ?? ROLE_TECH[roleKey])]], ["도구", [...new Set(ai?.tools ?? ROLE_PROFILE[roleKey].tools)]]];
  return (
    <Card className="p-6">
      <div className="space-y-4">
        {groups.map(([k, list]) => (
          <div key={k} className="grid gap-2 sm:grid-cols-[96px_1fr] sm:items-start">
            <div className="pt-1 text-[13px] font-semibold text-muted">{k}</div>
            <div className="flex flex-wrap gap-1.5">{list.map((t) => <Badge key={t} tone={inJd(t) ? "primary" : "outline"}>{t}</Badge>)}</div>
          </div>
        ))}
      </div>
      <p className="mt-4 border-t border-border pt-3 text-[12px] text-muted">파란색은 공고에 직접 적힌 것, 나머지는 이 직무에서 실제로 많이 쓰는 것이에요.</p>
    </Card>
  );
}
