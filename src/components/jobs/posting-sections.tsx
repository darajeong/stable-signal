"use client";
/**
 * 공고 분석 탭
 * ① 채용공고 원문 ② 어떤 일을 하나요 ③ 주요 업무 ④ 필수 요건 ⑤ 우대 사항 ⑥ 필요한 기술과 도구
 */
import * as React from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import type { JobAnalysis, JobPosting, JobVersion, RoleKey } from "@/types";
import { Badge, Card } from "@/components/ui/primitives";
import { cn, fmtDateTime } from "@/lib/utils";
import { jobPostingSections } from "@/mocks/jd-text";
import { JD_DETAIL } from "@/mocks/jd-detail";
import { ROLES } from "@/mocks/roles";
import { ROLE_INSIGHT, ROLE_PROFILE, ROLE_TECH } from "@/mocks/role-insight";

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

/* ② 어떤 일을 하나요: 한두 문장 소개 + 쉬운 말로 풀어 쓴 핵심 업무 */
export function WhatYouDo({ a, roleKey, jobId }: { a: JobAnalysis; roleKey: RoleKey; jobId?: string }) {
  const intro = (jobId && JD_DETAIL[jobId]?.intro) || ROLE_INSIGHT[roleKey].essence;
  const generic = /역량이 직접 쓰이는 업무|AI가 해석한 업무/;
  const fromJd = a.responsibilities.map((r) => r.meaning).filter((m) => !generic.test(m));
  const bullets = (fromJd.length >= 3 ? fromJd : [...fromJd, ...ROLES[roleKey].responsibilities.map((r) => r.meaning)]).filter((x, i, arr) => arr.indexOf(x) === i).slice(0, 4);
  return (
    <Card className="p-6">
      <p className="text-[16px] leading-relaxed">{intro}</p>
      <ul className="mt-4 space-y-2 border-t border-border pt-4">{bullets.map((b) => <li key={b} className="flex gap-2.5 text-[15px] leading-relaxed"><span className="mt-[10px] size-1.5 shrink-0 rounded-full bg-primary" aria-hidden />{b}</li>)}</ul>
    </Card>
  );
}

/* ③④⑤ 공고에서 뽑은 목록 */
export function Bullets({ items, empty, tone }: { items: string[]; empty: string; tone?: "required" }) {
  return (
    <Card className="p-6">
      {items.length ? <ul className="space-y-2.5">{items.map((t, i) => <li key={`${i}-${t}`} className="flex gap-2.5 text-[15px] leading-relaxed"><span className={cn("mt-[10px] size-1.5 shrink-0 rounded-full", tone === "required" ? "bg-fg" : "bg-fg-2")} aria-hidden />{t}</li>)}</ul> : <p className="text-[14px] text-muted">{empty}</p>}
    </Card>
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
