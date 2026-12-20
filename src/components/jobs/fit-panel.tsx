"use client";
/**
 * 나와의 적합도
 * ① 역량별 비교 ② 요건별 충족 여부(부족하면 준비 방법) ③ 지원서에 포함할 프로젝트 TOP 5
 */
import * as React from "react";
import Link from "next/link";
import { ArrowRight, Building2, Check, CircleHelp, Lightbulb, Minus, PenLine, X } from "lucide-react";
import { cn } from "@/lib/utils";
import type { CompetencyKey, MatchResult } from "@/types";
import { Badge, Card } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { useUserData } from "@/stores/data";
import { compareRows, type CompareRow } from "@/features/fit";
import { COMP_PREP } from "@/mocks/role-insight";
import { JumpBar, Sec, type SecDef } from "@/components/jobs/sections";
import { FitOverview } from "@/components/jobs/analysis";

export const FIT_SECTIONS: SecDef[] = [
  { id: "fit-radar", label: "역량별 비교", kind: "mine", desc: "직무가 요구하는 역량과 내 프로젝트 근거를 겹쳐 봤어요" },
  { id: "fit-status", label: "요건별 충족 여부", kind: "mine", desc: "필수·우대 요건마다 내 근거를 확인하고, 부족하면 어떻게 준비할지 적었어요" },
  { id: "fit-projects", label: "지원서에 포함할 프로젝트 TOP 5", kind: "mine", desc: "공고와 가장 잘 이어지는 내 프로젝트" },
];

const PREP_HREF = (r: CompareRow, jobId?: string) => {
  if (r.status === "확인 필요" || r.status === "부분 충족") return { href: "/career/experience", label: "내 경험에서 채우기" };
  const w = r.comp ? COMP_PREP[r.comp as CompetencyKey].where : "experience";
  if (w === "resume") return { href: `/studio/resume${jobId ? `?job=${jobId}&mode=compare` : ""}`, label: "지원서에 반영하기" };
  if (w === "interview") return { href: "/interview", label: "면접 준비하기" };
  return { href: "/career/experience", label: "경험 추가하기" };
};

export function FitPanel({ m, jobId, companyId }: { m: MatchResult; jobId?: string; companyId?: string }) {
  const { d } = useUserData();
  const rows = compareRows(m, d.projects.filter((p) => !p.archived), d.profile);

  return (
    <div>
      <JumpBar items={FIT_SECTIONS} />
      <div className="space-y-12 pt-6">
        {/* ① 역량별 비교 */}
        <Sec s={FIT_SECTIONS[0]}><FitOverview m={m} /></Sec>

        {/* ② 요건별 충족 여부 (부족하면 바로 밑에 준비 방법) */}
        <Sec s={FIT_SECTIONS[1]}>
          <div className="grid items-start gap-5 lg:grid-cols-2">
            <StatusList title="필수요건별 충족 여부" rows={rows.filter((r) => r.kind === "필수")} jobId={jobId} />
            <StatusList title="우대사항별 충족 여부" rows={rows.filter((r) => r.kind === "우대")} jobId={jobId} />
          </div>
        </Sec>

        {/* ③ 지원서에 포함할 프로젝트 TOP 5 */}
        <Sec s={FIT_SECTIONS[2]}>
          <Card className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-[13px]">
              <thead><tr className="border-b border-border bg-surface-2/60 text-left text-[12px] text-muted"><th className="w-12 px-5 py-2.5 font-medium">순위</th><th className="px-3 py-2.5 font-medium">프로젝트</th><th className="px-3 py-2.5 font-medium">왜 넣나요</th><th className="px-3 py-2.5 font-medium">이어지는 공고 문장</th><th className="px-3 py-2.5 font-medium">강조할 성과</th><th className="px-5 py-2.5 font-medium">보완할 점</th></tr></thead>
              <tbody>
                {m.topProjects.map((t) => (
                  <tr key={t.project.id} className="border-b border-border align-top last:border-0">
                    <td className="num px-5 py-3.5 text-[18px] font-bold text-primary">{t.rank}</td>
                    <td className="px-3 py-3.5"><div className="font-semibold">{t.project.name}</div><div className="text-[12px] text-muted">{t.project.period.start} – {t.project.period.end}</div></td>
                    <td className="px-3 py-3.5 text-fg-2">{t.reason}</td>
                    <td className="px-3 py-3.5"><span className="rounded bg-primary-surface px-1 text-primary">&ldquo;{t.jdQuote}&rdquo;</span></td>
                    <td className="px-3 py-3.5 font-medium">{t.outcome}</td>
                    <td className="px-5 py-3.5 text-fg-2">{t.supplement}</td>
                  </tr>
                ))}
                {!m.topProjects.length && <tr><td colSpan={6} className="px-5 py-6 text-center text-muted">공고와 이어지는 프로젝트가 아직 없어요. <Link href="/career/experience" className="text-primary hover:underline">내 경험에 자료 올리기</Link></td></tr>}
              </tbody>
            </table>
          </Card>
          {m.topProjects.length > 0 && m.topProjects.length < 5 && <p className="mt-2 text-[12px] text-muted">공고와 이어지는 프로젝트가 {m.topProjects.length}개라 있는 만큼만 보여 드려요.</p>}
          <div className="mt-6 flex flex-col items-start justify-between gap-4 rounded-[16px] bg-fg p-6 text-bg md:flex-row md:items-center">
            <div><div className="text-[17px] font-semibold">이 결과로 지원서를 바로 만들어 볼까요?</div><div className="mt-1 text-[14px] opacity-70">TOP 5 프로젝트와 부족한 요건 보완 방향이 지원서에 그대로 반영돼요.</div></div>
            <div className="flex flex-wrap gap-2">
              <Link href={`/studio/resume${jobId ? `?job=${jobId}&mode=compare` : ""}`}><Button className="bg-bg text-fg hover:bg-bg/90" size="sm"><PenLine />이 공고용 경력기술서 만들기</Button></Link>
              {companyId && <Link href={`/companies/${companyId}${jobId ? `?job=${jobId}` : ""}`}><Button variant="secondary" size="sm" className="border-white/20 bg-transparent text-bg hover:bg-white/10"><Building2 />기업 분석 보기</Button></Link>}
            </div>
          </div>
        </Sec>
      </div>
    </div>
  );
}

const ST = {
  충족: { tone: "success" as const, icon: Check, c: "text-success" },
  "부분 충족": { tone: "info" as const, icon: Minus, c: "text-info" },
  미충족: { tone: "error" as const, icon: X, c: "text-error" },
  "확인 필요": { tone: "warning" as const, icon: CircleHelp, c: "text-warning" },
};

/** 요건 목록: ✓ 아이콘 · 요건 · 상태, 아래에 ↳ 근거. 충족하지 못했으면 그 밑에 준비 방법 */
function StatusList({ title, rows, jobId }: { title: string; rows: CompareRow[]; jobId?: string }) {
  const ok = rows.filter((r) => r.status === "충족").length;
  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between gap-2"><div className="text-[15px] font-semibold">{title}</div>{rows.length > 0 && <span className="num text-[12px] text-muted">{rows.length}개 중 <b className="font-semibold text-success">{ok}개</b> 충족</span>}</div>
      <Card className="overflow-hidden">
        <ul className="divide-y divide-border">
          {rows.map((r) => {
            const st = ST[r.status];
            const done = r.status === "충족";
            const none = r.have[0] === "관련 경력·프로젝트가 아직 없어요";
            const go = PREP_HREF(r, jobId);
            return (
              <li key={r.text} className="px-5 py-4">
                <div className="flex items-start gap-3">
                  <st.icon className={cn("mt-0.5 size-[18px] shrink-0", st.c)} aria-hidden />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-3">
                      <span className="text-[15px] font-semibold leading-snug">{r.text}</span>
                      <Badge tone={st.tone} size="sm" className="shrink-0">{r.status === "미충족" ? "근거 없음" : r.status}</Badge>
                    </div>
                    {none ? <p className="mt-1.5 text-[13px] text-muted">↳ 아직 연결된 경력·프로젝트가 없어요</p> : (
                      <ul className="mt-1.5 space-y-0.5">{r.have.slice(0, 2).map((h) => { const [n, ...m] = h.split(" — "); return <li key={h} className="text-[13px] text-fg-2">↳ {n}{m.length > 0 && <> — <span className="num text-fg">{m.join(" — ")}</span></>}</li>; })}</ul>
                    )}
                    {!done && (
                      <div className="mt-3 rounded-[10px] bg-primary-surface/50 px-3.5 py-3">
                        <div className="flex items-center gap-1.5 text-[12px] font-semibold text-primary"><Lightbulb className="size-3.5" aria-hidden />이렇게 준비하세요</div>
                        <p className="mt-1 text-[13px] leading-relaxed font-medium">{r.prep}</p>
                        <p className="mt-1 text-[12px] leading-relaxed text-muted">{r.lack}</p>
                        <Link href={go.href} className="mt-2 inline-flex items-center gap-1 text-[12px] font-medium text-primary hover:underline">{go.label}<ArrowRight className="size-3" /></Link>
                      </div>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
          {!rows.length && <li className="px-5 py-4 text-[13px] text-muted">해당 요건이 없어요.</li>}
        </ul>
      </Card>
    </div>
  );
}

