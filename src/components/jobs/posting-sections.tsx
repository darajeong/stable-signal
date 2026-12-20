"use client";
/**
 * 공고 분석 탭의 항목들
 * ① 공고 원문 ② 한눈에 보기 ③ 주요 업무 ④ 자격 요건 ⑤ 요구 역량·기술·도구 ⑥ 산업 용어 ⑦ 적합한 과거 경험·예상 KPI
 */
import * as React from "react";
import { Building2, ChevronDown, ChevronUp, Lightbulb, Sparkles, UserRound } from "lucide-react";
import type { CompetencyKey, JobAnalysis, JobPosting, RoleKey } from "@/types";
import { Badge, Card } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";
import { compLabel } from "@/mocks/competencies";
import { COMPANIES } from "@/mocks/companies";
import { ROLES } from "@/mocks/roles";
import { jobPostingSections } from "@/mocks/jd-text";
import { COMP_GUIDE, fillCo, orgType, ROLE_INSIGHT, ROLE_PROFILE, yearsGuide } from "@/mocks/role-insight";

/* ① 공고 원문: 공고 검색 공고는 채용 사이트에서 가져온 JD, 직접 분석은 붙여넣은 글 그대로 */
export function JdOriginal({ job, text, source }: { job?: JobPosting; text?: string; source?: { source: string; url: string } | null }) {
  const [open, setOpen] = React.useState(false);
  const jd = job ? jobPostingSections(job) : null;
  // 짧은 원문은 접지 않고 다 보여 준다
  const long = !!jd || (text?.split("\n").length ?? 0) > 14 || (text?.length ?? 0) > 700;
  return (
    <Card className="relative overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-surface-2/50 px-5 py-3 text-[12px] text-muted">
        <span>{job ? <>출처 · {job.source} <span className="ml-1 text-warning">예시 공고예요. 실제 서비스에서는 채용 사이트의 공고 본문이 그대로 들어가요.</span></> : source ? <>출처 · {source.source} <a href={source.url} target="_blank" rel="noreferrer" className="ml-1 text-primary hover:underline">원래 공고 열기</a></> : "직접 붙여넣은 공고 원문이에요."}</span>
      </div>
      <div className={cn("relative px-6 py-5", long && !open && "max-h-[420px] overflow-hidden")}>
        {jd ? (
          <article className="text-[14px] leading-relaxed">
            <h3 className="text-[18px] font-semibold tracking-tight">{jd.head}</h3>
            <p className="mt-1 text-[13px] text-muted">{jd.sub}</p>
            {jd.sections.map((s) => (
              <section key={s.title} className="mt-5">
                <h4 className="text-[14px] font-semibold">{s.title}</h4>
                {s.kind === "list" ? <ul className="mt-1.5 space-y-1">{s.lines.map((l) => <li key={l} className="flex gap-2"><span className="text-muted">-</span>{l}</li>)}</ul>
                  : s.kind === "steps" ? <p className="mt-1.5">{s.lines.join("  →  ")}</p>
                  : s.lines.map((l) => <p key={l} className="mt-1.5 text-fg-2">{l}</p>)}
              </section>
            ))}
          </article>
        ) : (
          <pre className="font-sans text-[14px] leading-relaxed whitespace-pre-wrap text-fg">{text?.trim() || "원문이 없어요."}</pre>
        )}
        {long && !open && <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-surface to-transparent" />}
      </div>
      {long && (
        <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="flex w-full items-center justify-center gap-1 border-t border-border py-3 text-[13px] font-medium text-primary hover:bg-surface-2">
          {open ? <><ChevronUp className="size-4" />접기</> : <><ChevronDown className="size-4" />원문 전체 보기</>}
        </button>
      )}
    </Card>
  );
}

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return <div className="grid grid-cols-[88px_1fr] gap-3 py-2 text-[14px]"><dt className="text-muted">{k}</dt><dd>{v}</dd></div>;
}

/* ② 한눈에 보기: 회사 특성 · 포지션 특성 · 예상 업무 환경 · 왜 뽑을까 */
export function JobGlance({ roleKey, companyName, companyId, job, counts }: { roleKey: RoleKey; companyName: string; companyId?: string; job?: JobPosting; counts: { req: number; pref: number; met: number; total: number } }) {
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
          <div className="text-[14px] font-semibold">예상 업무 환경</div>
          <div className="mt-3 flex flex-wrap gap-1.5">{pr.env.map((e) => <Badge key={e} tone="outline">{e}</Badge>)}</div>
          <div className="mt-5 grid grid-cols-3 gap-2 text-center">
            {[["필수", counts.req], ["우대", counts.pref], ["내 근거", `${counts.met}/${counts.total}`]].map(([k, v]) => <div key={k} className="rounded-[10px] bg-surface-2 py-2.5"><div className="num text-[18px] font-bold">{v}</div><div className="text-[11px] text-muted">{k}</div></div>)}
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

/* ④ 자격 요건: 필수 + 우대를 한 목록에 */
export function Qualifications({ a }: { a: JobAnalysis }) {
  const rows = [...a.required.map((r) => ({ r, kind: "필수" as const })), ...a.preferred.map((r) => ({ r, kind: "우대" as const }))];
  return (
    <ul className="space-y-3">
      {rows.map(({ r, kind }, i) => {
        const g = yearsGuide(r.text) ?? COMP_GUIDE[r.competencies[0] as CompetencyKey];
        const n = kind === "필수" ? i + 1 : i - a.required.length + 1;
        return (
          <li key={r.id} className={cn("rounded-[14px] border bg-surface p-5", kind === "필수" ? "border-border-strong" : "border-border")}>
            <div className="flex flex-wrap items-center gap-2.5">
              <Badge tone={kind === "필수" ? "dark" : "outline"} size="sm">{kind} {n}</Badge>
              <span className="flex-1 text-[15px] font-semibold">{r.text}</span>
              <span className="flex flex-wrap gap-1">{r.competencies.map((c) => <Badge key={c} size="sm" tone="primary">{compLabel(c)}</Badge>)}</span>
            </div>
            {g && (
              <dl className="mt-3 grid gap-3 border-t border-border pt-3 text-[13px] leading-relaxed sm:grid-cols-2">
                <div><dt className="flex items-center gap-1 font-medium text-muted"><Sparkles className="size-3 text-primary" aria-hidden />이 문장으로 확인하려는 것</dt><dd className="mt-1">{g.look}</dd></div>
                <div><dt className="font-medium text-muted">{kind === "필수" ? "이렇게 보여 주세요" : "없다면 이렇게 대신 보여 주세요"}</dt><dd className="mt-1">{g.prove}</dd></div>
              </dl>
            )}
          </li>
        );
      })}
      {!rows.length && <li className="text-[13px] text-muted">공고에서 자격 요건을 찾지 못했어요.</li>}
    </ul>
  );
}

/* ⑤ 요구 역량 · 기술 · 도구 */
export function SkillsTools({ a, roleKey, text, careerMin }: { a: JobAnalysis; roleKey: RoleKey; text: string; careerMin?: number }) {
  const tools = ROLE_PROFILE[roleKey].tools;
  // 도구 이름(괄호 앞 전체)이 공고 글에 그대로 있을 때만 '공고에 있음'
  const inJd = (t: string) => t.replace(/\(.*\)/, "").split("·").some((part) => { const k = part.trim().toLowerCase(); return k.length >= 2 && text.toLowerCase().includes(k); });
  const expLines = [...a.required, ...a.preferred].map((r) => r.text).filter((t) => /경력|경험|년 이상|프로젝트/.test(t));
  return (
    <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
      <Card className="p-6">
        <div className="text-[14px] font-semibold">요구 역량과 상대 중요도</div>
        <ul className="mt-4 space-y-3">{a.competencies.map((c) => <li key={c.key} className="grid grid-cols-[130px_1fr_40px] items-center gap-3 text-[14px]"><span>{c.label}</span><span className="h-2 overflow-hidden rounded-full bg-surface-3"><span className="block h-full rounded-full bg-primary" style={{ width: `${c.weight}%` }} /></span><span className="num text-right text-muted">{c.weight}</span></li>)}</ul>
        <p className="mt-4 text-[12px] text-muted">필수 요건(가중치 2)·우대 사항(1)·직무 특성에서 계산한 상대 중요도예요.</p>
      </Card>
      <div className="space-y-4">
        <Card className="p-5">
          <div className="text-[14px] font-semibold">사용하는 기술·도구</div>
          <div className="mt-3 flex flex-wrap gap-1.5">{tools.map((t) => <Badge key={t} tone={inJd(t) ? "primary" : "outline"}>{t}{inJd(t) ? " · 공고에 있음" : ""}</Badge>)}</div>
          <p className="mt-3 text-[12px] text-muted">파란색은 공고에 직접 적힌 도구, 나머지는 이 직무에서 자주 쓰는 도구예요.</p>
        </Card>
        <Card className="p-5">
          <div className="text-[14px] font-semibold">요구 경력·프로젝트 경험</div>
          <ul className="mt-2 space-y-1.5 text-[14px]">
            <li className="flex gap-2"><span className="text-muted">·</span>{careerMin ? `경력 ${careerMin}년 이상` : careerMin === 0 ? "신입 지원 가능" : "공고 원문에서 경력 조건을 확인해 주세요"}</li>
            {expLines.map((l) => <li key={l} className="flex gap-2"><span className="text-muted">·</span>{l}</li>)}
          </ul>
        </Card>
      </div>
    </div>
  );
}

/* ⑥ 산업 용어 */
export function Terms({ roleKey }: { roleKey: RoleKey }) {
  return <div className="grid gap-3 md:grid-cols-2">{ROLE_INSIGHT[roleKey].terms.map((t) => <Card key={t.term} className="p-5"><div className="text-[16px] font-semibold">{t.term}</div><p className="mt-1.5 text-[14px] leading-relaxed text-fg-2">{t.desc}</p><p className="mt-3 rounded-[10px] bg-surface-2 px-3 py-2 text-[13px] leading-relaxed"><span className="mr-1.5 text-[12px] font-semibold text-muted">실무에서는</span>{t.inWork}</p></Card>)}</div>;
}

/* ⑦ 적합한 과거 경험 · 예상 KPI */
export function PeopleKpi({ roleKey }: { roleKey: RoleKey }) {
  const ins = ROLE_INSIGHT[roleKey];
  return (
    <div className="space-y-6">
      <div>
        <div className="mb-2 text-[15px] font-semibold">적합한 과거 경험</div>
        <Card className="overflow-x-auto"><table className="w-full min-w-[640px] text-[14px]"><thead><tr className="border-b border-border bg-surface-2/60 text-left text-[12px] text-muted"><th className="px-5 py-2.5 font-medium">기업</th><th className="px-5 py-2.5 font-medium">유리한 직무</th><th className="px-5 py-2.5 font-medium">관련 업무 경험</th></tr></thead><tbody>{ins.careers.map((h) => <tr key={h.companies} className="border-b border-border last:border-0"><td className="px-5 py-3.5 font-medium">{h.companies}</td><td className="px-5 py-3.5">{h.role}</td><td className="px-5 py-3.5 text-fg-2">{h.exp}</td></tr>)}</tbody></table></Card>
        <p className="mt-2 text-[12px] text-muted">이런 회사에서 이런 일을 해 봤다면 지원서에서 강점으로 보여 줄 수 있어요. 회사 이름은 예시예요.</p>
      </div>
      <div>
        <div className="mb-2 text-[15px] font-semibold">예상 KPI</div>
        <Card className="overflow-x-auto"><table className="w-full min-w-[640px] text-[14px]"><thead><tr className="border-b border-border bg-surface-2/60 text-left text-[12px] text-muted"><th className="px-5 py-2.5 font-medium">지표</th><th className="px-5 py-2.5 font-medium">무엇을 보나요</th><th className="px-5 py-2.5 font-medium">이렇게 재요</th></tr></thead><tbody>{ins.kpis.map((k) => <tr key={k.name} className="border-b border-border last:border-0"><td className="px-5 py-3.5 font-semibold">{k.name}</td><td className="px-5 py-3.5">{k.what}</td><td className="px-5 py-3.5 text-fg-2">{k.how}</td></tr>)}</tbody></table></Card>
        <p className="mt-2 text-[12px] text-muted">면접에서 &ldquo;입사하면 어떤 숫자를 책임지게 되나요?&rdquo;라고 물어보면 실제 KPI를 확인할 수 있어요.</p>
      </div>
    </div>
  );
}
