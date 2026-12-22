"use client";
import * as React from "react";
import Link from "next/link";
import { ArrowRight, Compass, GraduationCap } from "lucide-react";
import { useUserData } from "@/stores/data";
import { Badge, Card, CompanyMark, InferBadge, Progress } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { compLabel } from "@/mocks/competencies";
import { ROLES } from "@/mocks/roles";
import { recommendRoles } from "@/features/job-recommend";
import type { CompetencyKey } from "@/types";
import { co } from "@/lib/lookup";

/** 내 경험 › 추천 직무 탭: 적용한 프로젝트로 어울리는 직무와 그 직무의 공고 */
export function RecommendPanel() {
  const { d } = useUserData();
  const applied = d.projects.filter((p) => !p.archived);
  const goal = d.profile.desiredRoles[0];
  const recs = recommendRoles(applied, goal).filter(item => item.fit > 0);
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="flex min-w-0 flex-1 items-center gap-2 text-[13px] text-fg-2"><InferBadge /><span>적용한 프로젝트 {applied.length}개를 비교했어요. {goal && `첫 번째 희망 직무는 ‘${goal}’이에요. 해당 직무에 연결되는 경험이 있으면 먼저 보여줘요.`}</span></div>
        <Link href="/jobs?reco=1"><Button size="sm">추천 직무 공고 모두 보기<ArrowRight /></Button></Link>
      </div>
      <Link href="/my/strengths#posting-comparison" className="mb-4 inline-block text-sm font-medium text-primary hover:underline">LG전자·삼성전자 공고별 근거 비교</Link>
      {!recs.length && <Card className="mb-4 p-5 text-sm text-fg-2">추천에 연결할 경험이 아직 없어요. 프로젝트를 등록하고 적용해 주세요.</Card>}
      <div className="grid gap-4 lg:grid-cols-2">
        {recs.map((r, i) => (
          <Card key={r.title} className="flex flex-col p-6">
            <div className="flex items-start gap-3"><span className="num flex size-9 items-center justify-center rounded-[10px] bg-primary-surface text-[15px] font-bold text-primary">{i + 1}</span><div className="flex-1"><div className="text-[17px] font-semibold">{r.title}</div><div className="mt-1 flex flex-wrap items-center gap-1 text-xs text-muted">{ROLES[r.role].name}{r.goalAligned && <Badge size="sm" tone="primary">희망 직무</Badge>}</div></div><div className="text-right"><div className="num text-[20px] font-bold">{r.fit}</div><div className="text-[11px] text-muted">경험 커버리지</div></div></div>
            <Progress value={r.fit} className="mt-3" />
            <div className="mt-4 text-[13px]"><span className="font-medium">추천 이유 · </span><span className="text-fg-2">{r.projects.length ? `${r.projects.map((p) => p.name).slice(0, 2).join(", ")} 경험이 이 직무의 핵심 역량(${Object.keys(ROLES[r.role].weights).slice(0, 3).map((k) => compLabel(k as CompetencyKey)).join("·")})과 겹쳐요.` : "관련 경험이 적어 장기 후보로 제안해요."}</span></div>
            <div className="mt-3 grid gap-3 text-[13px] sm:grid-cols-2">
              <div><div className="text-[12px] font-semibold text-muted">관련 프로젝트</div><ul className="mt-1 space-y-0.5">{r.projects.map(p => <li key={p.id}><Link href={`/career/experience?open=${encodeURIComponent(p.id)}#project-archive`} className="text-primary hover:underline">{p.name}</Link></li>)}</ul></div>
              <div><div className="text-[12px] font-semibold text-muted">부족한 역량</div><div className="mt-1 flex flex-wrap gap-1">{r.gaps.length ? r.gaps.map((g) => <Badge key={g} tone="warning" size="sm">{compLabel(g)}</Badge>) : <span className="text-muted">없음</span>}</div></div>
            </div>
            <div className="mt-3"><div className="flex items-center gap-1 text-[12px] font-semibold text-muted"><GraduationCap className="size-3.5" />준비 방법</div><ul className="mt-1 space-y-0.5 text-[13px]">{r.prep.map((p) => <li key={p}>• {p}</li>)}</ul></div>
            <div className="mt-auto pt-4"><div className="mb-2 flex items-center justify-between gap-2 text-[12px] font-semibold text-muted"><span>추천 공고 (가상)</span><Link href={`/jobs?reco=1&role=${r.role}`} className="inline-flex items-center gap-0.5 font-medium text-primary hover:underline">이 직무 공고 보기<ArrowRight className="size-3" /></Link></div><div className="flex flex-wrap gap-2">{r.jobs.map((j) => { const c = co(j.companyId); return <Link key={j.id} href={`/jobs/${j.id}?tab=match`} className="flex items-center gap-1.5 rounded-[9px] border border-border px-2.5 py-1.5 text-[12px] hover:border-primary"><CompanyMark name={c.name} color={c.color} size={18} className="rounded-[5px]" />{c.name} · {j.title}</Link>; })}</div></div>
          </Card>
        ))}
      </div>
      <div className="mt-6 flex justify-center"><Link href="/jobs"><Button variant="secondary"><Compass />전체 공고에서 찾아보기<ArrowRight /></Button></Link></div>
    </div>
  );
}
