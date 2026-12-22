"use client";
import { seoulDay } from "@/lib/schedule";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { JOBS } from "@/mocks/jobs";
import { useJourney } from "@/components/journey/journey";
import { withJob } from "@/features/job-journey";
import { QuestionBasis } from "@/components/interview/question-basis";
import * as React from "react";
import { Plus, Trash2 } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis, Line, LineChart } from "recharts";
import type { InterviewRecord } from "@/types";
import { useData, useUserData } from "@/stores/data";
import { COMPANIES } from "@/mocks/companies";
import { Badge, Card, CardHeader, CompanyMark, Empty, Input, Label, NativeSelect, PageHeader, Textarea } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/overlay";
import { ChartCard, ChartTooltip, SERIES, axisProps, gridProps } from "@/components/charts/chart-kit";
import { Sig } from "@/components/brand/sig";
import { co } from "@/lib/lookup";
import { fmtDate, fmtDateTime, uid } from "@/lib/utils";
import { toast } from "sonner";

const blank = (userId: string): InterviewRecord => ({ id: uid("ir"), userId, companyId: "lg", role: "", stage: "1차 실무", date: seoulDay(), items: [{ question: "", answer: "", regret: "", tag: "구조화" }], result: "대기", improve: "", practice: [] });

export default function HistoryPage() {
  return <React.Suspense><HistoryInner /></React.Suspense>;
}

function HistoryInner() {
  const sp = useSearchParams();
  const journey = useJourney();
  const { d } = useUserData();
  const update = useData((s) => s.update);
  const [edit, setEdit] = React.useState<InterviewRecord | null>(null);
  const sessions = d.practice.filter((item) => !journey || item.jobId === journey.job.id);
  const recs = d.interviewRecords.filter((item) => item.userId === d.userId && (!journey || item.jobId === journey.job.id || (!item.jobId && item.companyId === journey.company.id && item.role === journey.version.title))).sort((a, b) => b.date.localeCompare(a.date));
  const tagCount = recs.flatMap((r) => r.items.filter((i) => i.regret).map((i) => i.tag)).reduce((m, t) => ({ ...m, [t]: (m[t] ?? 0) + 1 }), {} as Record<string, number>);
  const tagData = Object.entries(tagCount).map(([k, v]) => ({ label: k, 횟수: v })).sort((a, b) => b.횟수 - a.횟수);
  const qWords = recs.flatMap((r) => r.items.map((i) => i.question.replace(/[?.]/g, ""))).filter(Boolean);
  const repeated = qWords.filter((q, i) => qWords.findIndex((x) => x.slice(0, 8) === q.slice(0, 8)) !== i);
  const practiceTrend = [...sessions].reverse().map((p, i) => ({ label: `${i + 1}회`, 점수: p.total }));
  const save = (r: InterviewRecord) => { update((dd) => ({ interviewRecords: dd.interviewRecords.some((x) => x.id === r.id) ? dd.interviewRecords.map((x) => (x.id === r.id ? r : x)) : [r, ...dd.interviewRecords] })); setEdit(null); toast.success("면접 복기를 저장했어요.", { description: "같은 공고의 연습 기록과 함께 다시 볼 수 있어요." }); };
  return (
    <div>
      <PageHeader title="면접 복기" desc={journey ? `${journey.company.name} · ${journey.version.title}의 연습 기록과 복기` : "모의 면접 답변과 실제 면접 복기를 확인하세요."} actions={<div className="flex flex-wrap items-center gap-3"><Link href={journey ? "/interview/history" : "/interview"} className="text-sm text-primary hover:underline">{journey ? "전체 기록" : "면접 준비"}</Link><Button size="sm" onClick={() => setEdit({ ...blank(d.userId), ...(journey && { jobId: journey.job.id, companyId: journey.company.id, role: journey.version.title }) })}><Plus />복기 추가</Button></div>} />
      <div className="mb-5 grid gap-4 lg:grid-cols-3">
        <ChartCard title="자주 부족했던 답변 유형" desc="아쉬웠던 점에 붙인 태그 기준" filename="interview_weak_tags" header={["유형", "횟수"]} rows={tagData.map((t) => [t.label, t.횟수])} height={200}>
          <ResponsiveContainer><BarChart data={tagData} layout="vertical"><CartesianGrid stroke="var(--chart-grid)" horizontal={false} /><XAxis type="number" {...axisProps} allowDecimals={false} /><YAxis type="category" dataKey="label" {...axisProps} width={80} /><Tooltip cursor={{ fill: "var(--surface-2)" }} content={<ChartTooltip unit="회" />} /><Bar dataKey="횟수" fill={SERIES[1]} radius={[0, 4, 4, 0]} barSize={14} /></BarChart></ResponsiveContainer>
        </ChartCard>
        <ChartCard title="모의 면접 점수 추이" desc="개선된 영역을 확인해요" filename="practice_trend" header={["회차", "점수"]} rows={practiceTrend.map((p) => [p.label, p.점수])} height={200}>
          {practiceTrend.length ? <ResponsiveContainer><LineChart data={practiceTrend}><CartesianGrid {...gridProps} /><XAxis dataKey="label" {...axisProps} /><YAxis {...axisProps} domain={[0, 100]} width={32} /><Tooltip content={<ChartTooltip unit="점" />} /><Line dataKey="점수" stroke={SERIES[0]} strokeWidth={2} dot={{ r: 4, fill: "var(--surface)", strokeWidth: 2 }} /></LineChart></ResponsiveContainer> : <div className="flex h-full items-center justify-center text-[13px] text-muted">모의 면접을 하면 추이가 쌓여요.</div>}
        </ChartCard>
        <Card className="p-5"><div className="text-[15px] font-semibold">반복 질문</div><ul className="mt-2 space-y-1.5 text-[13px]">{(repeated.length ? repeated : qWords.slice(0, 3)).map((q) => <li key={q}>• {q}</li>)}</ul><div className="mt-4 text-[15px] font-semibold">개선 방향</div><ul className="mt-2 space-y-1.5 text-[13px] text-fg-2">{recs.slice(0, 3).map((r) => <li key={r.id}>• {r.improve}</li>)}</ul></Card>
      </div>
      <Card className="mb-5">
        <CardHeader title="저장된 모의 면접" desc="질문과 답변, 규칙 기반 피드백을 다시 볼 수 있어요." />
        {sessions.length ? <div className="divide-y divide-border">{sessions.map((session) => {
          const posting = JOBS.find((item) => item.id === session.jobId);
          const company = session.companyId ? co(session.companyId) : undefined;
          return <details key={session.id} open={session.id === sp.get("session") || undefined} className="px-5 py-3">
            <summary className="cursor-pointer text-sm font-medium">{company?.name ?? "공통 연습"}{posting ? ` · ${posting.title}` : ""} · {fmtDateTime(session.at)} · {session.items.length}문답 · {session.total}점</summary>
            {session.jobVersion && <p className="mt-2 text-xs text-muted">예시 공고 v{session.jobVersion}</p>}
            <ol className="mt-3 space-y-3">{session.items.map((item, index) => <li className="rounded-lg bg-surface-2 p-3 text-sm" key={index}>
              <p className="font-semibold">{item.q}</p><p className="my-2 whitespace-pre-wrap">{item.a}</p>
              {item.basis && <QuestionBasis basis={item.basis} />}
              <ul className="mt-2 text-xs text-muted">{item.feedback.map((feedback) => <li key={feedback}>{feedback}</li>)}</ul>
            </li>)}</ol>
          </details>;
        })}</div> : <p className="px-5 pb-5 text-sm text-muted">저장된 연습이 없어요. <Link href={withJob("/interview/practice", journey?.job.id)} className="text-primary hover:underline">모의 면접으로 연습하기</Link></p>}
      </Card>
      {recs.length === 0 ? <Card><Empty icon={<Sig mood="calm" size={56} />} title="복기 기록이 없어요." /></Card> : (
        <div className="space-y-3">{recs.map((r) => { const c = co(r.companyId); return (
          <Card key={r.id}>
            <CardHeader title={<span className="flex items-center gap-2"><CompanyMark name={c.name} color={c.color} size={24} className="rounded-[6px]" />{c.name} · {r.role}</span>} desc={`${fmtDate(r.date)} · ${r.stage}`} action={<><Badge tone={r.result === "합격" ? "success" : r.result === "불합격" ? "error" : "neutral"}>{r.result}</Badge><Button size="xs" variant="secondary" onClick={() => setEdit(r)}>수정</Button><Button size="icon-sm" variant="ghost" aria-label="삭제" onClick={() => update((dd) => ({ interviewRecords: dd.interviewRecords.filter((x) => x.id !== r.id) }))}><Trash2 /></Button></>} />
            <div className="divide-y divide-border border-t border-border">{r.items.map((it, k) => <div key={k} className="grid gap-2 px-5 py-3 text-[13px] md:grid-cols-[1.2fr_1.4fr_1fr]"><div className="font-medium">Q. {it.question}</div><div className="text-fg-2">{it.answer}</div><div>{it.regret && <span className="text-warning">아쉬움: {it.regret}</span>} <Badge size="sm" tone="outline">{it.tag}</Badge></div></div>)}</div>
            <div className="border-t border-border px-5 py-3 text-[13px]"><b className="font-medium">추가 연습 질문</b> · {r.practice.join(" / ") || "-"}</div>
          </Card>
        ); })}</div>
      )}
      <Dialog open={!!edit} onOpenChange={(o) => !o && setEdit(null)}>
        {edit && <DialogContent title="면접 복기" size="lg" footer={<Button size="sm" onClick={() => save(edit)}>저장</Button>}>
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-4"><div><Label>기업</Label><NativeSelect value={edit.companyId} onChange={(e) => setEdit({ ...edit, companyId: e.target.value, jobId: undefined })}>{COMPANIES.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</NativeSelect></div><div><Label>직무</Label><Input value={edit.role} onChange={(e) => setEdit({ ...edit, role: e.target.value, jobId: undefined })} /></div><div><Label>면접 단계</Label><NativeSelect value={edit.stage} onChange={(e) => setEdit({ ...edit, stage: e.target.value as InterviewRecord["stage"] })}>{["1차 실무", "2차 임원", "PT 면접", "인성 면접", "화상 면접"].map((s) => <option key={s}>{s}</option>)}</NativeSelect></div><div><Label>날짜</Label><Input type="date" value={edit.date} onChange={(e) => setEdit({ ...edit, date: e.target.value })} /></div></div>
            {edit.items.map((it, k) => <Card key={k} className="space-y-2 p-4"><div className="flex items-center justify-between"><span className="text-[12px] font-semibold text-muted">질문 {k + 1}</span>{edit.items.length > 1 && <button className="text-[12px] text-error" onClick={() => setEdit({ ...edit, items: edit.items.filter((_, j) => j !== k) })}>삭제</button>}</div><Input value={it.question} placeholder="실제 질문" onChange={(e) => setEdit({ ...edit, items: edit.items.map((x, j) => (j === k ? { ...x, question: e.target.value } : x)) })} /><Textarea rows={2} value={it.answer} placeholder="나의 답변" onChange={(e) => setEdit({ ...edit, items: edit.items.map((x, j) => (j === k ? { ...x, answer: e.target.value } : x)) })} /><div className="grid gap-2 sm:grid-cols-[1fr_160px]"><Input value={it.regret} placeholder="아쉬웠던 점" onChange={(e) => setEdit({ ...edit, items: edit.items.map((x, j) => (j === k ? { ...x, regret: e.target.value } : x)) })} /><NativeSelect value={it.tag} onChange={(e) => setEdit({ ...edit, items: edit.items.map((x, j) => (j === k ? { ...x, tag: e.target.value } : x)) })}>{["구조화", "근거 설명", "기술 깊이", "산업 지식", "기업 이해", "태도"].map((t) => <option key={t}>{t}</option>)}</NativeSelect></div></Card>)}
            <Button size="xs" variant="secondary" onClick={() => setEdit({ ...edit, items: [...edit.items, { question: "", answer: "", regret: "", tag: "구조화" }] })}><Plus />질문 추가</Button>
            <div className="grid gap-3 sm:grid-cols-2"><div><Label>결과</Label><NativeSelect value={edit.result} onChange={(e) => setEdit({ ...edit, result: e.target.value as InterviewRecord["result"] })}><option>대기</option><option>합격</option><option>불합격</option></NativeSelect></div><div><Label>개선 방향</Label><Input value={edit.improve} onChange={(e) => setEdit({ ...edit, improve: e.target.value })} /></div></div>
            <div><Label>추가 연습 질문 (쉼표로 구분)</Label><Input value={edit.practice.join(", ")} onChange={(e) => setEdit({ ...edit, practice: e.target.value.split(",").map((s) => s.trim()).filter(Boolean) })} /></div>
          </div>
        </DialogContent>}
      </Dialog>
    </div>
  );
}
