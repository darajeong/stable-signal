"use client";
/** 면접 준비 (로그인한 사람): 내 지원 건과 준비 중인 공고 가운데 하나를 골라 일정, 회사, 요건, 예상 질문을 한눈에 본다. 게스트는 예시 화면(interview/page.tsx)을 본다 */
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Building2, CalendarClock, Check, CircleHelp, ListChecks, MessageCircleQuestion, Mic, Plus, Search } from "lucide-react";
import { Sig } from "@/components/brand/sig";
import { buttonVariants } from "@/components/ui/button";
import { Badge, Card, CardHeader, CompanyMark, Empty, NativeSelect, PageHeader, Progress } from "@/components/ui/primitives";
import { dartSummary, isSaved, loadDart, pctText, ratios, shortWon } from "@/features/dart/data";
import { companyIdOf, companyPage, recordFor } from "@/features/my-application";
import { myPostingFor, startedPostings, withRecord } from "@/features/my-posting";
import { judgeText } from "@/features/real-jobs/record";
import { toQuestions, type QuestionsAi } from "@/features/site-ai/client";
import { interviewDocs, questionsBody, TAILORED_COUNT } from "@/features/site-ai/interview";
import { hasSavedAi, useSiteAi } from "@/features/site-ai/use-site-ai";
import { appInfo } from "@/lib/lookup";
import { seoulDay } from "@/lib/schedule";
import { cn, dday } from "@/lib/utils";
import { useData, useUserData } from "@/stores/data";

const COLUMNS = "lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.2fr)]";
const ENDED = ["불합격", "지원 철회", "입사 확정"];
const CHECKS = ["회사 최근 공시 1건 요약", "대표 프로젝트 성과 3개 정리", "1분 자기소개 3회 연습", "역질문 2개 준비", "면접 장소·시간 재확인", "지원한 공고 다시 읽기"];

export function MyInterview() {
  const sp = useSearchParams(), router = useRouter(), { d } = useUserData(), update = useData((s) => s.update);
  const today = seoulDay();
  const apps = d.applications.filter((a) => a.posting && !ENDED.includes(a.stage));
  const linked = new Set(d.applications.map((a) => recordFor(d.jobHistory, a)?.id));
  const items = [
    ...apps.map((app) => ({ key: `app=${app.id}`, app, record: recordFor(d.jobHistory, app), ...appInfo(app), companyId: app.companyId })),
    ...startedPostings(d).filter((r) => !linked.has(r.id)).map((record) => ({ key: `record=${record.id}`, app: undefined, record, name: record.companyName, title: record.title, color: "#71717a", label: [record.companyName, record.title].filter(Boolean).join(" · "), companyId: companyIdOf(d, record.companyName) })),
  ];
  const coming = d.calendar.filter((c) => c.kind === "면접" && c.date >= today && !d.applications.some((a) => a.id === c.applicationId && ENDED.includes(a.stage))).sort((a, b) => `${a.date} ${a.time ?? "99:99"}`.localeCompare(`${b.date} ${b.time ?? "99:99"}`));
  const asked = sp.get("app") ? `app=${sp.get("app")}` : sp.get("record") ? `record=${sp.get("record")}` : "";
  const now = items.find((x) => x.key === asked) ?? items.find((x) => x.app && x.app.id === coming.find((c) => c.applicationId)?.applicationId) ?? items.find((x) => x.app && ["서류 합격", "면접 진행"].includes(x.app.stage)) ?? items[0];
  const my = now?.record && !now.record.brief ? myPostingFor(d, now.record.id) : undefined;
  const link = (path: string) => (my ? withRecord(path, my.record.id) : path);

  // 예상 질문 화면에서 만든 것이 있으면 보여 준다. 여기서 새로 만들지는 않는다
  const body = my ? questionsBody({ documents: interviewDocs(d, my), posting: my.posting, count: TAILORED_COUNT, type: "", interviewer: "", profile: d.profile }) : null;
  const ai = useSiteAi<QuestionsAi>("questions", body && hasSavedAi("questions", body) ? body : null);
  const questions = ai.data ? toQuestions(ai.data, { projects: d.projects }) : [];
  const cid = now?.companyId ?? "";
  const note = useQuery({ queryKey: ["dart", cid], queryFn: () => loadDart(cid), enabled: isSaved(cid), staleTime: Infinity });

  const actions = <><Link href={link("/interview/questions")} className={buttonVariants({ size: "sm", variant: "secondary" })}><MessageCircleQuestion />예상 질문</Link><Link href={link("/interview/practice")} className={buttonVariants({ size: "sm" })}><Mic />AI 모의 면접</Link></>;
  const header = <PageHeader title="면접 준비" desc="지원한 공고를 고르면 일정, 회사, 요건, 예상 질문을 한곳에서 볼 수 있어요." actions={actions} />;
  if (!now) return (
    <div>{header}
      <Card><Empty icon={<Sig mood="cheer" size={60} />} title="아직 준비할 공고가 없어요." desc="지원 건을 넣거나 공고를 분석하면 그 공고에 맞춰 면접을 준비할 수 있어요. 예상 질문과 모의 면접은 내 경험만으로도 바로 해 볼 수 있어요."
        action={<div className="flex flex-wrap justify-center gap-2"><Link href="/applications" className={buttonVariants({ size: "sm" })}><Plus />지원 건 추가</Link><Link href="/jobs" className={buttonVariants({ size: "sm", variant: "secondary" })}><Search />공고 찾기</Link></div>} /></Card>
    </div>
  );

  const fs = dartSummary(cid) ?? d.foundCompanies?.[cid]?.dart, y = fs?.years.at(-1), r = y && ratios(y, fs!.years.at(-2)), page = companyPage(cid);
  const required = my ? judgeText(d, { company: my.record.companyName, title: my.record.title, text: my.record.text! }).match.required : [];
  const ready = required.filter((x) => x.status === "충족"), prepare = required.filter((x) => x.status !== "충족");
  const mine = now.app ? coming.filter((c) => c.applicationId === now.app!.id) : [];
  const done = (k: string) => !!d.interviewChecklist[`${now.key}:${k}`];
  const count = CHECKS.filter(done).length;
  return (
    <div>{header}
      <div className={cn("mb-4 grid grid-cols-1 gap-4", COLUMNS)}>
        <Card className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center lg:col-span-2">
          <CompanyMark name={now.name} color={now.color} size={48} />
          <div className="min-w-0 flex-1"><div className="text-[18px] font-semibold [overflow-wrap:anywhere]">{now.label}</div><div className="mt-1 flex flex-wrap items-center gap-2 text-[12px]"><Badge size="sm">{now.app?.stage ?? "준비 중"}</Badge>{now.app && <Link href={`/applications/${now.app.id}`} className="text-primary hover:underline">지원 상세</Link>}</div></div>
          {items.length > 1 && <NativeSelect value={now.key} onChange={(e) => router.push(`/interview?${e.target.value}`)} className="sm:max-w-[260px]" aria-label="준비할 공고">{items.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}</NativeSelect>}
        </Card>
        <Card className="p-5"><div className="flex items-center gap-2 text-[14px] font-semibold"><CalendarClock className="size-4 text-primary" />다가오는 면접</div>
          <ul className="mt-2 space-y-1.5 text-[13px]">{mine.slice(0, 3).map((u) => <li key={u.id} className="flex justify-between gap-3"><span>{u.title}</span><span className="num shrink-0 text-muted">{u.date.slice(5)} {u.time} · {dday(u.date)}</span></li>)}{!mine.length && <li className="text-muted">이 공고에 넣은 면접 일정이 없어요.</li>}</ul>
          {now.app && <Link href={`/applications/${now.app.id}?tab=interview`} className="mt-3 inline-block text-[13px] text-primary hover:underline">일정 넣기</Link>}
        </Card>
      </div>
      <div className={cn("grid gap-4", COLUMNS)}>
        <Card className="p-5"><div className="flex items-center gap-2 text-[14px] font-semibold"><Building2 className="size-4" />기업 요약 {y && <span className="text-[12px] font-normal text-muted">DART {y.year}년</span>}</div>
          {fs && y && r ? <>{fs.summary && <p className="mt-2 text-[13px] leading-relaxed text-fg-2">{fs.summary}</p>}<div className="mt-3 grid grid-cols-3 gap-2 text-center text-[12px]">{[["매출", shortWon(y.revenue)], ["영업이익률", pctText(r.opMargin)], ["성장률", pctText(r.growth, 1, true)]].map(([label, value]) => <div key={label} className="rounded-[8px] bg-surface-2 py-2"><div className="num font-bold">{value}</div><div className="text-muted">{label}</div></div>)}</div></>
            : <p className="mt-2 text-[13px] text-muted">{page ? "기업 분석을 열면 재무와 최근 공시를 볼 수 있어요." : "기업 검색에서 이 회사를 찾아 열면 재무와 공시를 볼 수 있어요."}</p>}
          <Link href={page ?? "/companies"} className="mt-3 inline-block text-[13px] text-primary hover:underline">{page ? "기업 분석 보기" : "기업 검색"}</Link>
        </Card>
        <Card className="p-5"><div className="text-[14px] font-semibold">이 자리에서 하는 일</div>
          {my?.posting.responsibilities.length ? <ul className="mt-2 space-y-1.5 text-[13px]">{my.posting.responsibilities.slice(0, 6).map((t) => <li key={t}>• {t}</li>)}</ul> : <p className="mt-2 text-[13px] text-muted">{my ? "공고에서 하는 일을 찾지 못했어요." : <>공고 글을 넣으면 하는 일과 요건을 정리해 드려요. {now.app && <Link href={`/applications/${now.app.id}`} className="text-primary hover:underline">공고 글 넣기</Link>}</>}</p>}
        </Card>
        <Card className="p-5"><div className="text-[14px] font-semibold">요건별 준비</div>
          <ul className="mt-2 space-y-1.5 text-[13px]">{prepare.slice(0, 5).map(({ req }) => <li key={req.text} className="flex gap-2"><CircleHelp className="mt-0.5 size-4 shrink-0 text-warning" /><span>{req.text} <span className="text-muted">· 답을 준비해 두세요</span></span></li>)}{ready.slice(0, 4).map(({ req }) => <li key={req.text} className="flex gap-2 text-fg-2"><Check className="mt-0.5 size-4 shrink-0 text-success" /><span>{req.text}</span></li>)}{!required.length && <li className="text-muted">공고 글을 넣으면 요건마다 내 경험을 맞춰 봐요.</li>}</ul>
        </Card>
      </div>
      <div className={cn("mt-4 grid items-start gap-4", COLUMNS)}>
        <Card className="lg:col-span-2"><CardHeader title="예상 면접 질문" desc={questions.length ? "이 공고와 내 경험으로 만든 질문이에요." : undefined} action={questions.length ? <Link href={link("/interview/questions")} className="text-[13px] text-primary hover:underline">답변 보기</Link> : undefined} />
          {questions.length ? <ul className="divide-y divide-border border-t border-border">{questions.map((q) => <li key={q.id} className="flex items-center gap-3 px-5 py-3"><Badge size="sm">{q.type}</Badge><span className="min-w-0 flex-1 text-[14px]">{q.question}</span><span className="hidden shrink-0 text-[12px] text-muted sm:block">{q.interviewer}</span></li>)}</ul>
            : <div className="px-5 pb-5 text-[13px] text-fg-2"><p>{my ? "아직 이 공고로 만든 질문이 없어요. 만들면 여기에도 보여요." : "내 경험을 바탕으로 질문을 만들어 볼 수 있어요."}</p><Link href={link("/interview/questions")} className={cn(buttonVariants({ size: "sm" }), "mt-3")}><MessageCircleQuestion />예상 질문 만들기</Link></div>}
        </Card>
        <div className="space-y-4">
          <Card className="p-5"><div className="text-[14px] font-semibold">역질문</div><ul className="mt-2 space-y-1.5 text-[13px]">{note.data?.note.questions.slice(0, 2).map((q) => <li key={q}>• {q}</li>)}<li>• 입사 후 3개월 안에 기대하시는 결과가 있다면요?</li><li>• 함께 일하게 될 팀은 어떻게 구성되어 있나요?</li></ul></Card>
          <Card className="p-5"><div className="flex items-center justify-between"><div className="flex items-center gap-2 text-[14px] font-semibold"><ListChecks className="size-4" />면접 준비 체크리스트</div><span className="num text-[12px] text-muted">{count}/{CHECKS.length}</span></div><Progress value={(count / CHECKS.length) * 100} className="mt-2" />
            <ul className="mt-3 space-y-1.5">{CHECKS.map((k) => <li key={k}><label className="flex cursor-pointer items-center gap-2 text-[13px]"><input type="checkbox" checked={done(k)} onChange={() => update((dd) => ({ interviewChecklist: { ...dd.interviewChecklist, [`${now.key}:${k}`]: !done(k) } }))} className="size-4 accent-[var(--primary)]" /><span className={cn(done(k) && "text-muted line-through")}>{k}</span></label></li>)}</ul></Card>
        </div>
      </div>
    </div>
  );
}
