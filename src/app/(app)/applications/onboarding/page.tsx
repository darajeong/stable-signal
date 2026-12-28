"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { applicationForOffer, canCompareOffers } from "@/features/application-status";
import { Empty } from "@/components/ui/primitives";
import { latestVersion } from "@/features/agent/engine";
import * as React from "react";
import { BookOpen, Flag, MessageSquareQuote, Target } from "lucide-react";
import { useData, useUserData } from "@/stores/data";
import { Badge, Card, NativeSelect, PageHeader, Progress, InferBadge } from "@/components/ui/primitives";
import { recordFor } from "@/features/my-application";
import { judgeText } from "@/features/real-jobs/record";
import { appInfo } from "@/lib/lookup";
import { JOBS } from "@/mocks/jobs";
import { ROLES } from "@/mocks/roles";
import { cn } from "@/lib/utils";

export default function OnboardingPrep() {
  return <React.Suspense><OnboardingInner /></React.Suspense>;
}

function OnboardingInner() {
  const sp = useSearchParams();
  const router = useRouter();
  const { d } = useUserData();
  const update = useData((s) => s.update);
  const candidates = d.applications.filter((a) => canCompareOffers(a.stage));
  const requested = sp.get("app");
  const app = requested ? candidates.find((a) => a.id === requested) : candidates[0];
  if (!app) return <Empty title="입사 준비를 시작할 지원 건이 없어요." desc="최종 합격 이후 이 지원 건의 입사 준비를 열 수 있어요." action={<Link href="/applications?view=list" className="text-primary hover:underline">지원 현황 보기</Link>} />;
  const appId = app.id;
  const currentTitle = app.posting?.title ?? latestVersion(d, app.jobId)?.title ?? appInfo(app).title;
  const calendarStart = d.calendar.find((item) => item.applicationId === appId && item.kind === "입사");
  const offerStart = d.offers.find((item) => applicationForOffer(item, candidates)?.id === appId && /^\d{4}-\d{2}-\d{2}$/.test(item.startDate));
  const c = appInfo(app); const rt = ROLES[JOBS.find((x) => x.id === app.jobId)?.roleKey ?? recordFor(d.jobHistory, app)?.roleKey ?? judgeText(d, { company: c.name, title: c.title, text: c.title }).roleKey];
  const phases = [
    { k: "pre", t: "입사 전 준비", items: ["회사 최근 공시·IR 자료 다시 읽기", `${rt.terms.slice(0, 2).map((x) => x.term).join("·")} 용어 정리`, "첫 주 일정·장비 수령 확인", "이전 회사 인수인계 마무리"] },
    { k: "d30", t: "1~30일 · 조직과 업무 이해", items: ["팀 KPI와 보고 체계 파악", "주요 이해관계자 1:1 미팅 8회", rt.longTerm[1].tasks[0], "기존 문서·대시보드 접근 권한 확보"] },
    { k: "d60", t: "31~60일 · 실무 참여", items: [rt.longTerm[2].tasks[0], "주간 리포트 직접 작성", "개선 아이디어 3개 정리"] },
    { k: "d90", t: "61~90일 · 독립 업무 수행", items: [rt.longTerm[3].tasks[0], "첫 성과 지표 공유", "다음 분기 계획 초안"] },
  ];
  const all = phases.flatMap((p) => p.items.map((i) => `${app.id}:${p.k}:${i}`));
  const done = all.filter((k) => d.checklist90[k]).length;
  return (
    <div>
      <PageHeader title="입사 준비" desc="First 90 Days 계획을 직무와 기업에 맞춰 만들어 드려요." actions={<NativeSelect value={appId} onChange={(e) => router.push(`/applications/onboarding?app=${e.target.value}`)} aria-label="입사 준비 지원 건" className="w-[280px]">{candidates.map((a) => <option key={a.id} value={a.id}>{appInfo(a).label}</option>)}</NativeSelect>} eyebrow={<InferBadge />} />
      <Card className="mb-5 flex flex-col gap-3 p-5 md:flex-row md:items-center"><div className="flex-1"><div className="text-[16px] font-semibold">{c.name} · {currentTitle}</div><Badge size="sm">{app.stage}</Badge><Link href={`/applications/${app.id}`} className="ml-2 text-sm text-primary hover:underline">지원 상세</Link><div className="text-[13px] text-muted">진행률 {done}/{all.length}</div></div><Progress value={(done / all.length) * 100} className="md:w-[320px]" /></Card>
      <div className="grid gap-4 lg:grid-cols-4">
        {phases.map((p, idx) => (
          <Card key={p.k} className="p-5">
            <div className="flex items-center gap-2"><span className="num flex size-7 items-center justify-center rounded-full bg-primary-surface text-[12px] font-bold text-primary">{idx + 1}</span><div className="text-[14px] font-semibold">{p.t}</div></div>
            <ul className="mt-3 space-y-2">{p.items.map((i) => { const k = `${app.id}:${p.k}:${i}`; return <li key={i}><label className="flex cursor-pointer items-start gap-2 text-[13px]"><input type="checkbox" checked={!!d.checklist90[k]} onChange={() => update((dd) => ({ checklist90: { ...dd.checklist90, [k]: !dd.checklist90[k] } }))} className="mt-0.5 size-4 accent-[var(--primary)]" /><span className={cn(d.checklist90[k] && "text-muted line-through")}>{i}</span></label></li>; })}</ul>
          </Card>
        ))}
      </div>
      <div className="mt-4 grid gap-4 md:grid-cols-3">
        <Card className="p-5"><div className="flex items-center gap-2 text-[14px] font-semibold"><BookOpen className="size-4" />개인별 학습 계획</div><ul className="mt-2 space-y-1.5 text-[13px]">{d.projects.length ? rt.required.filter((r) => !d.projects.some((p) => p.competencies.some((cc) => r.c.includes(cc)))).map((r) => <li key={r.text}>• {r.text}</li>) : null}<li>• {rt.terms[0].term} 실무 사례 3개 학습</li><li>• 사내 BI 도구 사용법</li></ul></Card>
        <Card className="p-5"><div className="flex items-center gap-2 text-[14px] font-semibold"><MessageSquareQuote className="size-4" />상사에게 확인할 질문</div><ul className="mt-2 space-y-1.5 text-[13px]"><li>• 첫 90일에 기대하는 가장 중요한 결과는?</li><li>• 팀의 {rt.kpis[0].name} 목표와 현재 수준은?</li><li>• 보고 주기와 선호하는 보고 형식은?</li><li>• 함께 일하게 될 핵심 파트너·유관부서는?</li></ul></Card>
        <Card className="p-5"><div className="flex items-center gap-2 text-[14px] font-semibold"><Target className="size-4" />초기 업무 목표</div><ul className="mt-2 space-y-1.5 text-[13px]"><li className="flex gap-2"><Flag className="mt-0.5 size-3.5 text-primary" />30일: {rt.kpis[0].name} 현황 리포트 작성</li><li className="flex gap-2"><Flag className="mt-0.5 size-3.5 text-primary" />60일: 소규모 {rt.name} 과제 1건 실행</li><li className="flex gap-2"><Flag className="mt-0.5 size-3.5 text-primary" />90일: 개선 지표 1개 공유</li></ul><Badge tone="outline" size="sm" className="mt-3">{calendarStart ? `캘린더 입사 일정 · ${calendarStart.date}` : offerStart ? `오퍼의 제안 입사일 · ${offerStart.startDate}` : "등록된 입사 일정 없음"}</Badge></Card>
      </div>
    </div>
  );
}
