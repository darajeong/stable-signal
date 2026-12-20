"use client";
/**
 * 공고 분석 탭
 * ① 채용공고 원문 ② 한눈에 보기(요구 역량 포함) ③ 주요 업무 ④ 필요한 기술과 도구
 * (요구사항별 비교는 나와의 적합도에서 쓴다)
 */
import * as React from "react";
import { Building2, Check, ChevronDown, ChevronUp, CircleHelp, Lightbulb, Minus, Sparkles, UserRound, X } from "lucide-react";
import type { JobAnalysis, JobPosting, JobVersion, MatchResult, RoleKey } from "@/types";
import { useUserData } from "@/stores/data";
import { compareRows } from "@/features/fit";
import { COMPANIES } from "@/mocks/companies";
import { Badge, Card } from "@/components/ui/primitives";
import { cn, fmtDateTime } from "@/lib/utils";
import { jobPostingSections } from "@/mocks/jd-text";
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

/* ② 한눈에 보기: 왜 뽑을까 · 회사 특성 · 포지션 특성 · 요구 역량 */
export function JobGlance({ roleKey, companyName, companyId, job, counts, competencies }: { roleKey: RoleKey; companyName: string; companyId?: string; job?: JobPosting; counts: { req: number; pref: number; met: number; total: number }; competencies: JobAnalysis["competencies"] }) {
  const pr = ROLE_PROFILE[roleKey];
  const co = companyId ? COMPANIES.find((c) => c.id === companyId) : undefined;
  // 회사 채용 배경 중 이 직무와 이어지는 것만 (엉뚱한 배경을 보여 주지 않게)
  const words = [...ROLES[roleKey].name.split(/[\s·]/), ...ROLES[roleKey].keywords].filter((w) => w.length >= 2);
  const theme = co?.hiringThemes?.find((t) => words.some((w) => t.need.includes(w) || t.change.includes(w)));
  return (
    <div className="space-y-4">
      <Card className="border-primary/30 bg-primary-surface/40 p-5 sm:p-6">
        <div className="flex items-center gap-2 text-[14px] font-semibold text-primary"><Lightbulb className="size-4" aria-hidden />왜 이런 사람을 뽑으려 할까?</div>
        <p className="mt-2 text-[16px] leading-relaxed">{fillCo(pr.why, companyName)}</p>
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
          <div className="flex items-center gap-2 text-[14px] font-semibold"><UserRound className="size-4 text-muted" aria-hidden />포지션 특성</div>
          <dl className="mt-2 divide-y divide-border">
            <Row k="직무 유형" v={pr.kind} />
            <Row k="무게 중심" v={<>{pr.focus} <span className="text-[12px] text-muted">{pr.focus === "기술 중심" ? "· 도구를 다루는 실력이 핵심" : pr.focus === "도메인 중심" ? "· 업계 이해와 관계가 핵심" : "· 업계 이해와 도구 활용 둘 다"}</span></>} />
            <Row k="협업 비중" v={pr.collab} />
            {job && <Row k="근무 조건" v={`${job.careerMin ? `경력 ${job.careerMin}년+` : "신입"} · ${job.remote} · ${job.location}`} />}
          </dl>
        </Card>
        <Card className="p-5">
          <div className="text-[14px] font-semibold">요구 역량</div>
          <ul className="mt-3 space-y-2.5">{competencies.slice(0, 6).map((c) => <li key={c.key} className="grid grid-cols-[104px_1fr_28px] items-center gap-2 text-[13px]"><span className="truncate">{c.label}</span><span className="h-1.5 overflow-hidden rounded-full bg-surface-3"><span className="block h-full rounded-full bg-primary" style={{ width: `${c.weight}%` }} /></span><span className="num text-right text-muted">{c.weight}</span></li>)}</ul>
          <p className="mt-3 text-[11px] text-muted">필수 요건(가중치 2)·우대 사항(1)·직무 특성에서 계산한 상대 중요도예요.</p>
          <div className="mt-3 grid grid-cols-3 gap-2 text-center">
            {[["필수", counts.req], ["우대", counts.pref], ["내 근거", `${counts.met}/${counts.total}`]].map(([k, v]) => <div key={k} className="rounded-[10px] bg-surface-2 py-2"><div className="num text-[16px] font-bold">{v}</div><div className="text-[11px] text-muted">{k}</div></div>)}
          </div>
        </Card>
      </div>
    </div>
  );
}

/* ③ 주요 업무 */
export function Tasks({ a }: { a: JobAnalysis }) {
  return (
    <ol className="grid gap-3 md:grid-cols-2">{a.responsibilities.map((r, i) => (
      <li key={r.text}><Card className="h-full p-5"><div className="num text-[12px] font-semibold text-primary">업무 {i + 1}</div><div className="mt-1 text-[15px] font-semibold">{r.text}</div>
        <p className="mt-2 flex gap-1.5 text-[13px] leading-relaxed text-fg-2"><Sparkles className="mt-0.5 size-3.5 shrink-0 text-primary" aria-label="AI 풀이" />{r.meaning}</p></Card></li>
    ))}</ol>
  );
}

/* 요구사항별 비교 (나와의 적합도): 필수·우대 요건마다 내 근거 → 부족한 점 → 준비할 것 */
const ST = {
  충족: { tone: "success" as const, icon: Check, bar: "before:bg-success", label: "충족" },
  "부분 충족": { tone: "info" as const, icon: Minus, bar: "before:bg-info", label: "부분 충족" },
  미충족: { tone: "error" as const, icon: X, bar: "before:bg-error", label: "근거 없음" },
  "확인 필요": { tone: "warning" as const, icon: CircleHelp, bar: "before:bg-warning", label: "확인 필요" },
};

function Evidence({ text }: { text: string }) {
  const [name, ...rest] = text.split(" — ");
  const metric = rest.join(" — ");
  return (
    <li className="flex min-w-0 items-baseline gap-2 rounded-[8px] bg-surface-2 px-2.5 py-1.5 text-[13px]">
      <span className="truncate font-medium">{name}</span>
      {metric && <span className="num shrink-0 text-[12px] text-primary">{metric}</span>}
    </li>
  );
}

export function RequirementCompare({ m }: { m: MatchResult }) {
  const { d } = useUserData();
  const rows = compareRows(m, d.projects.filter((p) => !p.archived), d.profile);
  const groups = (["필수", "우대"] as const).map((k) => ({ k, list: rows.filter((r) => r.kind === k) })).filter((g) => g.list.length);
  return (
    <div className="space-y-8">
      {groups.map(({ k, list }) => {
        const ok = list.filter((r) => r.status === "충족").length;
        return (
          <section key={k}>
            <div className="mb-3 flex items-center gap-2">
              <Badge tone={k === "필수" ? "dark" : "outline"}>{k} 요건</Badge>
              <span className="text-[13px] text-muted"><b className="num font-semibold text-fg">{list.length}개</b> 중 <b className="num font-semibold text-success">{ok}개</b> 충족</span>
              <span className="ml-auto hidden h-1.5 w-40 overflow-hidden rounded-full bg-surface-3 sm:block" aria-hidden><span className="block h-full rounded-full bg-success" style={{ width: `${(ok / list.length) * 100}%` }} /></span>
            </div>
            <ul className="space-y-3">
              {list.map((r) => {
                const st = ST[r.status];
                const done = r.status === "충족";
                const none = r.have[0] === "관련 경력·프로젝트가 아직 없어요";
                return (
                  <li key={r.kind + r.text} className={cn("relative overflow-hidden rounded-[14px] border border-border bg-surface before:absolute before:inset-y-0 before:left-0 before:w-1", st.bar)}>
                    <div className="flex flex-wrap items-center gap-2 px-5 pt-4 pl-6">
                      <span className="flex-1 text-[15px] font-semibold">{r.text}</span>
                      <Badge tone={st.tone} size="sm"><st.icon />{st.label}</Badge>
                    </div>
                    <div className={cn("grid gap-4 px-5 pt-3 pb-4 pl-6", !done && "lg:grid-cols-[1.4fr_1fr_1fr]")}>
                      <div>
                        <div className="mb-1.5 text-[11px] font-semibold tracking-wide text-muted">내 근거</div>
                        {none ? <p className="text-[13px] text-muted">아직 연결된 경력·프로젝트가 없어요</p> : <ul className="flex flex-wrap gap-1.5">{r.have.slice(0, 3).map((h) => <Evidence key={h} text={h} />)}</ul>}
                      </div>
                      {!done && (
                        <>
                          <div className="lg:border-l lg:border-border lg:pl-4">
                            <div className="mb-1.5 text-[11px] font-semibold tracking-wide text-muted">부족한 점</div>
                            <p className="text-[13px] leading-relaxed">{r.lack}</p>
                          </div>
                          <div className="self-start rounded-[10px] bg-primary-surface/50 p-3">
                            <div className="mb-1 text-[11px] font-semibold tracking-wide text-primary">준비할 것</div>
                            <p className="text-[13px] leading-relaxed font-medium">{r.prep}</p>
                          </div>
                        </>
                      )}
                    </div>
                    {done && <div className="border-t border-border bg-success-surface/30 px-5 py-2 pl-6 text-[12px] text-success">근거가 충분해요 · 지원서에서 이 프로젝트를 앞쪽에 배치하세요</div>}
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
      {!rows.length && <p className="rounded-[14px] border border-border p-5 text-[13px] text-muted">공고에서 요구사항을 찾지 못했어요.</p>}
    </div>
  );
}

/* ⑥ 필요한 기술과 도구 */
export function ToolsNeeded({ roleKey, text }: { roleKey: RoleKey; text: string }) {
  const low = text.toLowerCase();
  const inJd = (t: string) => t.replace(/\(.*\)/, "").split(/[·,]/).some((part) => { const k = part.trim().toLowerCase(); return k.length >= 2 && low.includes(k); });
  const groups: [string, string[]][] = [["기술·지식", ROLE_TECH[roleKey]], ["도구", ROLE_PROFILE[roleKey].tools]];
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
