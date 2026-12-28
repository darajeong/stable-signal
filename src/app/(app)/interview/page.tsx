"use client";
import { seoulDay } from "@/lib/schedule";
import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, BookOpenCheck, Building2, CalendarClock, ListChecks, MessageCircleQuestion, Mic, Newspaper } from "lucide-react";
import { useData, useUserData } from "@/stores/data";
import { COMPANIES } from "@/mocks/companies";
import { dartSummary, pctText, ratios, shortWon } from "@/features/dart/data";
import { journeyFor, tailoredQuestions, withJob } from "@/features/job-journey";
import { scheduledInterviews } from "@/features/agent/preparation";
import { JOBS } from "@/mocks/jobs";
import { ROLES } from "@/mocks/roles";
import { DISCLOSURES } from "@/mocks/disclosures";
import { Badge, Card, CardHeader, CompanyMark, NativeSelect, PageHeader, Progress } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { Sig } from "@/components/brand/sig";
import { MyInterview } from "@/components/interview/my-interview";
import { cn, dday } from "@/lib/utils";

/** 세 줄이 같은 세로선을 쓴다. 오른쪽 칸은 역질문이 한 줄에 들어가도록 조금 넓다. */
const COLUMNS = "lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.2fr)]";

export default function InterviewHome() {
  return <React.Suspense><Home /></React.Suspense>;
}
function Home() {
  const { mine } = useUserData();
  return mine ? <MyInterview /> : <Inner />;
}
function Inner() {
  const sp = useSearchParams();
  const { d } = useUserData();
  const update = useData((s) => s.update);
  const router = useRouter();
  const selected = JOBS.find((item) => item.id === sp.get("job"));
  const company = selected?.companyId ?? COMPANIES.find((item) => item.id === sp.get("company"))?.id
    ?? d.applications.find((item) => ["서류 합격", "면접 진행"].includes(item.stage))?.companyId ?? "kakao";
  const companyApps = d.applications.filter((item) => item.companyId === company);
  const preferredApp = companyApps.find((item) => ["서류 합격", "면접 진행"].includes(item.stage)) ?? companyApps[0];
  const job = selected ?? JOBS.find((item) => item.id === preferredApp?.jobId) ?? JOBS.find((item) => item.companyId === company)!;
  const journey = journeyFor(d, job.id)!;
  const { company: c, version } = journey;
  const cid = c.id;
  const app = companyApps.find((item) => item.jobId === job.id);
  const upcoming = scheduledInterviews(d.calendar, d.applications, d.userId, job.id, seoulDay());
  const event = upcoming.find((item) => item.id === sp.get("event")) ?? upcoming[0];
  const qHref = withJob("/interview/questions", job.id);
  const practiceHref = withJob("/interview/practice", job.id);
  const briefHref = withJob(`/companies/${cid}/report?mode=brief${event ? `&event=${encodeURIComponent(event.id)}` : ""}`, job.id);
  const rt = ROLES[job.roleKey];
  const qs = tailoredQuestions(journey);
  const fs = dartSummary(cid)!; const y = fs.years.at(-1)!; const r = ratios(y, fs.years.at(-2));
  const dis = DISCLOSURES.filter((x) => x.companyId === cid).slice(0, 2);
  const checklist = ["회사 최근 공시 1건 요약", "대표 프로젝트 수치 3개 암기", "1분 자기소개 3회 연습", "역질문 2개 준비", "면접 장소·시간 재확인", "지원한 공고 버전의 JD 다시 읽기"];
  const done = (k: string) => d.interviewChecklist[`${job.id}:${k}`] ?? (JOBS.find((item) => item.companyId === cid)?.id === job.id && !!d.interviewChecklist[`${cid}:${k}`]);
  const pkgReady = d.approvals.some((a) => a.jobId === job.id && a.kind === "면접 준비 자료" && ["대기", "나중에", "승인"].includes(a.status));
  return (
    <div>
      <PageHeader title="면접 준비" desc="서류 합격이 등록되면 시뮬레이션으로 면접 준비 자료를 만들어요. 공고를 선택하면 예상 질문과 연습을 바로 열 수 있어요." actions={<><Link href={qHref}><Button variant="secondary" size="sm"><MessageCircleQuestion />예상 질문</Button></Link><Link href={practiceHref}><Button size="sm"><Mic />AI 모의 면접</Button></Link></>} />
      <div className={cn("mb-5 grid grid-cols-1 gap-4", COLUMNS)}>
        <Card className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center lg:col-span-2">
          <CompanyMark name={c.name} color={c.color} size={48} />
          <div className="flex-1"><div className="text-[12px] text-muted">면접 준비 · 시뮬레이션</div><div className="text-[18px] font-semibold">{c.name} · {version.title}</div><div className="mt-1 flex flex-wrap gap-1.5">{pkgReady ? <Badge tone="success" size="sm">면접 준비 자료 생성됨</Badge> : <Badge tone="outline" size="sm">즉시 생성 (시뮬레이션)</Badge>}{app && <Badge size="sm">{app.stage}</Badge>}</div></div>
          <NativeSelect value={job.id} onChange={(e) => router.push(withJob("/interview", e.target.value))} className="sm:max-w-[300px]" aria-label="지원 공고">{JOBS.map((item) => <option key={item.id} value={item.id}>{COMPANIES.find((x) => x.id === item.companyId)?.name} · {item.title}</option>)}</NativeSelect>
        </Card>
        <Card className="p-5"><div className="flex items-center gap-2 text-[14px] font-semibold"><CalendarClock className="size-4 text-primary" />다가오는 면접</div><ul className="mt-2 space-y-1.5 text-[13px]">{upcoming.slice(0, 3).map((u) => <li key={u.id} className="flex justify-between"><Link href={withJob(`/companies/${cid}/report?mode=brief&event=${encodeURIComponent(u.id)}`, job.id)} className="hover:text-primary">{u.title}</Link><span className="num text-muted">{u.date.slice(5)} {u.time} · {dday(u.date)}</span></li>)}{!upcoming.length && <li className="text-muted">이 공고에 연결된 예정 면접이 없어요.</li>}</ul></Card>
      </div>
      <div className={cn("grid gap-4", COLUMNS)}>
        <Card className="p-5"><div className="flex items-center gap-2 text-[14px] font-semibold"><Building2 className="size-4" />기업 요약 <span className="text-[12px] font-normal text-muted">DART {y.year}년</span></div><p className="mt-2 text-[13px] leading-relaxed text-fg-2">{fs.summary}</p><div className="mt-3 grid grid-cols-3 gap-2 text-center text-[12px]"><div className="rounded-[8px] bg-surface-2 py-2"><div className="num font-bold">{shortWon(y.revenue)}</div><div className="text-muted">매출</div></div><div className="rounded-[8px] bg-surface-2 py-2"><div className="num font-bold">{pctText(r.opMargin)}</div><div className="text-muted">영업이익률</div></div><div className="rounded-[8px] bg-surface-2 py-2"><div className="num font-bold">{pctText(r.growth, 1, true)}</div><div className="text-muted">성장률</div></div></div></Card>
        <Card className="p-5"><div className="text-[14px] font-semibold">직무 핵심 분석</div><ul className="mt-2 space-y-1.5 text-[13px]">{rt.kpis.slice(0, 4).map((k) => <li key={k.name}>• <b className="font-medium">{k.name}</b> <span className="text-muted">— {k.desc}</span></li>)}</ul><div className="mt-3 flex flex-wrap gap-1">{rt.keywords.map((k) => <Badge key={k} size="sm" tone="primary">{k}</Badge>)}</div></Card>
        <Card className="p-5"><div className="flex items-center gap-2 text-[14px] font-semibold"><Newspaper className="size-4" />산업 이슈 (가상 공시 기반)</div><ul className="mt-2 space-y-2 text-[13px]">{dis.map((x) => <li key={x.id}><div className="font-medium">{x.title}</div><div className="text-muted">{x.interviewPoints[0]}</div></li>)}<li className="text-muted">• {c.risks[0]}</li></ul></Card>
      </div>
      <div className={cn("mt-4 grid gap-4", COLUMNS)}>
        <Card className="flex flex-col lg:col-span-2"><CardHeader title={`예상 면접 질문 ${qs.length}개`} desc="질문마다 생성 근거와 20초~2분 답변, STAR, 꼬리 질문을 볼 수 있어요." action={<Link href={qHref} className="text-[13px] text-primary">답변 보기</Link>} />
          <ul className="flex flex-1 flex-col divide-y divide-border border-t border-border">{qs.slice(0, 7).map((q) => <li key={q.id} className="flex grow items-center gap-3 px-5 py-3"><Badge size="sm">{q.type}</Badge><span className="flex-1 text-[14px]">{q.question}</span><span className="text-[12px] text-muted">{q.interviewer}</span></li>)}</ul>
        </Card>
        <div className="space-y-4">
          <Card className="p-5"><div className="text-[14px] font-semibold">역질문</div><ul className="mt-2 space-y-1.5 text-[13px]"><li>• {c.strategy[0]}에서 이 팀이 맡는 핵심 KPI는 무엇인가요?</li><li>• 입사 후 3개월 안에 기대하시는 결과가 있다면요?</li><li>• {rt.concerns[0]?.concern} 관련해 최근 시도한 방법이 궁금합니다.</li></ul></Card>
          <Card className="p-5"><div className="flex items-center justify-between"><div className="flex items-center gap-2 text-[14px] font-semibold"><ListChecks className="size-4" />면접 준비 체크리스트</div><span className="num text-[12px] text-muted">{checklist.filter(done).length}/{checklist.length}</span></div><Progress value={(checklist.filter(done).length / checklist.length) * 100} className="mt-2" />
            <ul className="mt-3 space-y-1.5">{checklist.map((k) => <li key={k}><label className="flex cursor-pointer items-center gap-2 text-[13px]"><input type="checkbox" checked={done(k)} onChange={() => update((dd) => ({ interviewChecklist: { ...dd.interviewChecklist, [`${job.id}:${k}`]: !done(k) } }))} className="size-4 accent-[var(--primary)]" /><span className={cn(done(k) && "text-muted line-through")}>{k}</span></label></li>)}</ul></Card>
        </div>
      </div>
      <Card className="mt-4 flex flex-col gap-4 p-6 md:flex-row md:items-center"><Sig size={56} mood="cheer" /><div className="flex-1"><div className="flex items-center gap-2 text-[16px] font-semibold"><BookOpenCheck className="size-4" />면접 전날 브리핑</div><p className="mt-1 text-[13px] text-fg-2">선택한 공고의 면접 일정, 기업 자료, 경력 근거, 역질문을 한 페이지에서 확인하세요.</p></div><Link href={briefHref}><Button>1페이지 브리핑 열기<ArrowRight /></Button></Link></Card>
    </div>
  );
}
