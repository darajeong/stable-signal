"use client";
/**
 * 나와의 적합도
 * ① 역량별 비교 ② 요구사항별 비교 ③ 부족한 요건, 이렇게 준비하세요 ④ 지원서에 포함할 프로젝트 TOP 5
 */
import * as React from "react";
import Link from "next/link";
import { ArrowRight, Building2, PenLine } from "lucide-react";
import type { CompetencyKey, MatchResult } from "@/types";
import { Badge, Card } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { useUserData } from "@/stores/data";
import { compareRows, type CompareRow } from "@/features/fit";
import { COMP_PREP } from "@/mocks/role-insight";
import { JumpBar, Sec, type SecDef } from "@/components/jobs/sections";
import { FitOverview } from "@/components/jobs/analysis";
import { RequirementCompare } from "@/components/jobs/posting-sections";

export const FIT_SECTIONS: SecDef[] = [
  { id: "fit-radar", label: "역량별 비교", kind: "mine", desc: "직무가 요구하는 역량과 내 프로젝트 근거를 겹쳐 봤어요" },
  { id: "fit-compare", label: "요구사항별 비교", kind: "mine", desc: "필수·우대 요건마다 내 근거 → 부족한 점 → 준비할 것" },
  { id: "fit-prep", label: "부족한 요건, 이렇게 준비하세요", kind: "mine", desc: "충족하지 못한 요건을 우선순위대로 모았어요" },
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
  const short = rows.filter((r) => r.status !== "충족");

  return (
    <div>
      <JumpBar items={FIT_SECTIONS} />
      <div className="space-y-12 pt-6">
        {/* ① 역량별 비교 */}
        <Sec s={FIT_SECTIONS[0]}><FitOverview m={m} /></Sec>

        {/* ② 요구사항별 비교 */}
        <Sec s={FIT_SECTIONS[1]}><RequirementCompare m={m} /></Sec>

        {/* ③ 부족한 요건, 이렇게 준비하세요 */}
        <Sec s={FIT_SECTIONS[2]}>
          {short.length ? (
            <ol className="space-y-2.5">
              {short.map((r, i) => { const go = PREP_HREF(r, jobId); return (
                <li key={r.kind + r.text} className="flex flex-wrap items-start gap-4 rounded-[14px] border border-border bg-surface p-5">
                  <span className="num flex size-8 shrink-0 items-center justify-center rounded-full bg-fg text-[14px] font-bold text-bg">{i + 1}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5"><Badge tone={r.kind === "필수" ? "dark" : "outline"} size="sm">{r.kind}</Badge><span className="text-[15px] font-semibold">{r.text}</span></div>
                    <p className="mt-1.5 text-[13px] text-muted">왜 부족한가요 · {r.lack}</p>
                    <p className="mt-2 text-[14px]"><span className="text-[12px] font-semibold text-muted">준비할 것 </span><span className="font-medium">{r.prep}</span></p>
                  </div>
                  <Link href={go.href}><Button size="sm" variant="secondary">{go.label}<ArrowRight /></Button></Link>
                </li>
              ); })}
            </ol>
          ) : <Card className="p-6 text-center text-[14px] text-muted">모든 요건을 내 경험으로 채우고 있어요. 지원서에서 근거를 잘 보여 주는 데 집중해 보세요.</Card>}
        </Sec>

        {/* ④ 지원서에 포함할 프로젝트 TOP 5 */}
        <Sec s={FIT_SECTIONS[3]}>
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
