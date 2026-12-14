"use client";
import * as React from "react";
import Link from "next/link";
import { ArrowRight, Compass, GraduationCap } from "lucide-react";
import { useUserData } from "@/stores/data";
import type { CompetencyKey, RoleKey } from "@/types";
import { Badge, Card, CompanyMark, InferBadge, PageHeader, Progress } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { compLabel } from "@/mocks/competencies";
import { ROLES } from "@/mocks/roles";
import { JOBS } from "@/mocks/jobs";
import { co } from "@/lib/lookup";

const CANDIDATES: { title: string; role: RoleKey; extra: Partial<Record<CompetencyKey, number>>; prep: string[] }[] = [
  { title: "AI 전략 컨설턴트", role: "ai-strategy", extra: { consulting: 0.6 }, prep: ["LLM·에이전트 아키텍처 기초 학습", "AI 도입 ROI 산정 사례 정리", "컨설팅 프레임워크(가설→검증) 연습"] },
  { title: "AX 기획자", role: "ax-consulting", extra: {}, prep: ["사내 업무 진단 사례 1건 작성", "PoC 결과 보고서 템플릿 익히기"] },
  { title: "Business Intelligence Analyst", role: "data-analyst", extra: { visualization: 1 }, prep: ["SQL 고급(윈도 함수) 연습", "대시보드 포트폴리오 공개"] },
  { title: "Customer Insight Analyst", role: "customer-insight", extra: {}, prep: ["VOC 텍스트 분석 프로젝트 확장", "리서치 설계 방법론 학습"] },
  { title: "AI Product Manager", role: "pm", extra: { ai: 0.8 }, prep: ["AI 에이전트 프로젝트의 지표 정의 보완", "PRD 작성 샘플 1건"] },
  { title: "플랫폼 사업개발", role: "platform-bd", extra: {}, prep: ["딜 구조·Term Sheet 사례 정리", "파트너 손익 시뮬레이션 시트 작성"] },
  { title: "데이터 기반 마케팅", role: "digital-mkt", extra: { data: 0.6 }, prep: ["GA4 어트리뷰션 실습", "퍼포먼스 캠페인 A/B 결과 정리"] },
];

export default function RecommendationsPage() {
  const { d } = useUserData();
  const recs = CANDIDATES.map((c) => {
    const w = { ...ROLES[c.role].weights, ...c.extra };
    const entries = Object.entries(w) as [CompetencyKey, number][];
    const total = entries.reduce((a, [, v]) => a + v, 0);
    let have = 0;
    const gaps: CompetencyKey[] = [];
    const related = new Map<string, number>();
    for (const [k, v] of entries) {
      const ps = d.projects.filter((p) => !p.archived && p.competencies.includes(k));
      if (ps.length) { const proof = ps.filter((p) => p.evidence.length && p.quantitative.length).length; have += v * Math.min(1, (proof + ps.length * 0.3) / 4); ps.forEach((p) => related.set(p.id, (related.get(p.id) ?? 0) + v)); } else gaps.push(k);
    }
    const projects = [...related.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([id]) => d.projects.find((p) => p.id === id)!);
    const jobs = JOBS.filter((j) => j.roleKey === c.role).slice(0, 3);
    return { ...c, fit: Math.round((have / total) * 100), gaps, projects, jobs };
  }).sort((a, b) => b.fit - a.fit);
  return (
    <div>
      <PageHeader title="추천 직무" desc="직접 고르지 않아도, 지금까지의 경험에서 새로운 직무 후보를 찾아드려요." eyebrow={<><InferBadge /><span>프로젝트 {d.projects.filter((p) => !p.archived).length}건 기반</span></>} />
      <div className="grid gap-4 lg:grid-cols-2">
        {recs.map((r, i) => (
          <Card key={r.title} className="flex flex-col p-6">
            <div className="flex items-start gap-3"><span className="num flex size-9 items-center justify-center rounded-[10px] bg-primary-surface text-[15px] font-bold text-primary">{i + 1}</span><div className="flex-1"><div className="text-[17px] font-semibold">{r.title}</div><div className="text-[12px] text-muted">직무 분류 · {ROLES[r.role].name}</div></div><div className="text-right"><div className="num text-[20px] font-bold">{r.fit}</div><div className="text-[11px] text-muted">경험 커버리지</div></div></div>
            <Progress value={r.fit} className="mt-3" />
            <div className="mt-4 text-[13px]"><span className="font-medium">추천 이유 · </span><span className="text-fg-2">{r.projects.length ? `${r.projects.map((p) => p.name).slice(0, 2).join(", ")} 경험이 이 직무의 핵심 역량(${Object.keys(ROLES[r.role].weights).slice(0, 3).map((k) => compLabel(k as CompetencyKey)).join("·")})과 겹쳐요.` : "관련 경험이 적어 장기 후보로 제안해요."}</span></div>
            <div className="mt-3 grid gap-3 text-[13px] sm:grid-cols-2">
              <div><div className="text-[12px] font-semibold text-muted">관련 프로젝트</div><ul className="mt-1 space-y-0.5">{r.projects.map((p) => <li key={p.id}>• {p.name}</li>)}</ul></div>
              <div><div className="text-[12px] font-semibold text-muted">부족한 역량</div><div className="mt-1 flex flex-wrap gap-1">{r.gaps.length ? r.gaps.map((g) => <Badge key={g} tone="warning" size="sm">{compLabel(g)}</Badge>) : <span className="text-muted">없음</span>}</div></div>
            </div>
            <div className="mt-3"><div className="flex items-center gap-1 text-[12px] font-semibold text-muted"><GraduationCap className="size-3.5" />준비 방법</div><ul className="mt-1 space-y-0.5 text-[13px]">{r.prep.map((p) => <li key={p}>• {p}</li>)}</ul></div>
            <div className="mt-auto pt-4"><div className="mb-2 text-[12px] font-semibold text-muted">추천 공고 (가상)</div><div className="flex flex-wrap gap-2">{r.jobs.map((j) => { const c = co(j.companyId); return <Link key={j.id} href={`/jobs/${j.id}/match`} className="flex items-center gap-1.5 rounded-[9px] border border-border px-2.5 py-1.5 text-[12px] hover:border-primary"><CompanyMark name={c.name} color={c.color} size={18} className="rounded-[5px]" />{c.name} · {j.title}</Link>; })}</div></div>
          </Card>
        ))}
      </div>
      <div className="mt-6 flex justify-center"><Link href="/jobs"><Button variant="secondary"><Compass />전체 공고에서 찾아보기<ArrowRight /></Button></Link></div>
    </div>
  );
}
