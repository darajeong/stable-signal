"use client";
import Link from "next/link";
import * as React from "react";
import { ArrowLeft, ArrowRight, Check, Lock, SkipForward, Sparkles, X } from "lucide-react";
import { useData, useUserData } from "@/stores/data";
import { VALUE_QUESTIONS, VALUE_LEXICON, SENSITIVE_QIDS } from "@/mocks/personal";
import { Badge, Callout, Card, Chip, PageHeader, Progress, Segmented, Textarea } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/overlay";
import { Sig } from "@/components/brand/sig";
import { TagInput } from "@/components/ui/tag-input";
import { cn, differenceInDaysSafe } from "./util";
import { toast } from "sonner";

export default function ValuesPage() {
  const { d } = useUserData();
  return <ValueQuestions key={d.userId} />;
}

function ValueQuestions() {
  const { d } = useUserData();
  const update = useData((s) => s.update);
  const [mode, setMode] = React.useState<"one" | "daily" | "all">("one");
  const answered = new Map(d.valueAnswers.map((a) => [a.qid, a]));
  const firstOpen = VALUE_QUESTIONS.findIndex((_, i) => !answered.has(i + 1));
  const [idx, setIdx] = React.useState(firstOpen < 0 ? 0 : firstOpen);
  const dailyIdx = differenceInDaysSafe() % 30;
  const cur = mode === "daily" ? dailyIdx : idx;
  const qid = cur + 1;
  const [draft, setDraft] = React.useState(answered.get(qid)?.answer ?? "");
  React.useEffect(() => setDraft(answered.get(qid)?.answer ?? ""), [qid]); // eslint-disable-line react-hooks/exhaustive-deps
  const [analysis, setAnalysis] = React.useState<{ value: string; desc: string; evidence: number[] }[] | null>(null);
  const progress = d.valueAnswers.filter((a) => !a.skipped && a.answer).length;

  const save = (skip = false) => {
    const now = new Date().toISOString();
    update((dd) => ({ valueAnswers: [...dd.valueAnswers.filter((a) => a.qid !== qid), { qid, answer: skip ? "" : draft, updatedAt: now, skipped: skip, private: SENSITIVE_QIDS.includes(qid) }] }));
    toast(skip ? "건너뛰었어요." : "답변을 저장했어요.");
    if (mode === "one" && cur < 29) setIdx(cur + 1);
  };
  const analyze = () => {
    const res = VALUE_LEXICON.map((v) => ({ value: v.value, desc: v.desc, evidence: d.valueAnswers.filter((a) => !a.private && !SENSITIVE_QIDS.includes(a.qid) && a.answer && v.patterns.some((p) => p.test(a.answer))).map((a) => a.qid) })).filter((r) => r.evidence.length).sort((a, b) => b.evidence.length - a.evidence.length).slice(0, 5);
    setAnalysis(res);
    update(() => ({ valueKeywords: res.map((r) => r.value) }));
    toast.success("가치관 후보를 추출했어요.", { description: "키워드를 직접 수정할 수 있어요." });
  };
  return (
    <div>
      <PageHeader title="가치관 탐색" desc="바쁜 일상과 알고리즘에 끌려다니다 보면 나만의 생각을 정리할 틈이 없어요. 시간이 있을 때 30가지 질문에 하나씩 답하며 내 생각과 가치관을 차곡차곡 쌓아 두세요. 정답은 없어요." actions={<Segmented value={mode} onChange={setMode} options={[{ value: "one", label: "한 질문씩" }, { value: "daily", label: "하루 한 질문" }, { value: "all", label: "전체 질문 보기" }]} />} />
      <Callout tone="primary" title="왜 미리 정리해 둬야 할까요?" className="mb-5">
        면접은 생각보다 길어요. 가치관을 얄팍하게 정리해 두면 준비한 답을 금방 다 쓰고, 그 뒤로는 질문에 끌려다니며 답하게 돼요. 그러면 나를 제대로 보여 주지 못한 채 면접이 끝나요. 평소 고민한 내용을 여기에 하나씩 쌓아 두면, 어떤 질문이 와도 내 기준으로 답할 수 있어요.
      </Callout>
      <div className="mb-3 flex flex-wrap gap-3 text-sm text-primary"><Link href="/my/company-fit" className="hover:underline">기업 궁합 비교</Link><Link href="/my/fortune" className="hover:underline">오늘의 면접 운세</Link></div>
      <div className="mb-5 flex items-center gap-3"><span className="num text-[13px] text-muted">{progress} / 30 답변</span><Progress value={(progress / 30) * 100} className="flex-1" /></div>
      <div className="grid gap-5 lg:grid-cols-[1fr_380px]">
        {mode !== "all" ? (
          <Card className="p-7 md:p-10">
            <div className="flex items-center gap-2 text-[13px] text-muted"><span className="num font-semibold text-primary">Q{qid}</span>{mode === "daily" && <Badge tone="primary" size="sm">오늘의 질문</Badge>}{SENSITIVE_QIDS.includes(qid) && <Badge size="sm" tone="outline"><Lock />민감 답변 · 기본 비공개</Badge>}{answered.get(qid)?.skipped && <Badge size="sm">건너뜀</Badge>}</div>
            <h2 className="mt-3 text-[22px] leading-snug font-bold tracking-tight md:text-[26px]">{VALUE_QUESTIONS[cur]}</h2>
            <Textarea rows={7} value={draft} onChange={(e) => setDraft(e.target.value)} className="mt-6 text-[15px]" placeholder="떠오르는 대로 적어 보세요." aria-label="답변" />
            <div className="mt-4 flex flex-wrap items-center gap-2">
              {mode === "one" && <Button variant="ghost" size="sm" disabled={cur === 0} onClick={() => setIdx(cur - 1)}><ArrowLeft />이전</Button>}
              <Button variant="secondary" size="sm" onClick={() => save(true)}><SkipForward />건너뛰기</Button>
              <Button size="sm" className="ml-auto" disabled={!draft.trim()} onClick={() => save()}><Check />{answered.has(qid) ? "답변 수정" : "저장"}{mode === "one" && cur < 29 && <ArrowRight />}</Button>
            </div>
            <div className="mt-6 flex flex-wrap gap-1">{VALUE_QUESTIONS.map((_, i) => { const a = answered.get(i + 1); return <button key={i} onClick={() => { setMode("one"); setIdx(i); }} className={cn("num size-7 rounded-[6px] text-[11px]", i === cur ? "bg-fg text-bg" : a?.answer ? "bg-primary-surface text-primary" : a?.skipped ? "bg-surface-3 text-muted" : "bg-surface-2 text-muted")} aria-label={`질문 ${i + 1}`}>{i + 1}</button>; })}</div>
          </Card>
        ) : (
          <Card className="divide-y divide-border">{VALUE_QUESTIONS.map((q, i) => { const a = answered.get(i + 1); return <button key={i} onClick={() => { setMode("one"); setIdx(i); }} className="flex w-full gap-3 px-5 py-3.5 text-left hover:bg-surface-2/50"><span className="num w-8 text-[13px] font-semibold text-muted">Q{i + 1}</span><div className="min-w-0 flex-1"><div className="text-[14px] font-medium">{q}</div>{a?.answer && <div className="mt-0.5 truncate text-[13px] text-fg-2">{a.answer}</div>}</div>{a?.answer ? <Check className="size-4 text-success" /> : a?.skipped ? <X className="size-4 text-muted" /> : null}</button>; })}</Card>
        )}
        <div className="space-y-4">
          <Card className="p-5">
            <div className="flex items-center gap-3"><Sig size={44} mood="thinking" /><div><div className="text-[15px] font-semibold">AI 가치관 분석</div><div className="text-[12px] text-muted">답변 {progress}개 기준 · 3개 이상 권장</div></div></div>
            <Button className="mt-4 w-full" onClick={analyze} disabled={progress < 1}><Sparkles />가치관 후보 추출</Button>
            {analysis && <ul className="mt-4 space-y-2">{analysis.map((a) => <li key={a.value} className="rounded-[10px] border border-border p-3"><div className="flex items-center justify-between"><span className="text-[14px] font-semibold">{a.value}</span><span className="text-[11px] text-muted">근거 Q{a.evidence.join(", Q")}</span></div><p className="mt-0.5 text-[12px] text-fg-2">{a.desc}</p></li>)}{!analysis.length && <li className="text-[13px] text-muted">아직 뚜렷한 가치관 신호가 없어요. 답변을 더 남겨 주세요.</li>}</ul>}
          </Card>
          <Card className="p-5">
            <div className="text-[14px] font-semibold">나의 가치관 키워드</div>
            <TagInput className="mt-2" value={d.valueKeywords} onChange={(v) => update(() => ({ valueKeywords: v }))} suggestions={VALUE_LEXICON.map((v) => v.value)} />
            <div className="mt-4 flex items-center justify-between gap-3"><div><div className="text-[13px] font-medium">지원서 작성에 활용</div><div className="text-[12px] text-muted">민감 답변(가족·용서 등)은 제외돼요</div></div><Switch checked={d.valuesUseInApplications} onCheckedChange={(v) => { update(() => ({ valuesUseInApplications: v })); toast(v ? "자기소개서에 키워드를 선택할 수 있게 표시해요." : "지원서 활용을 껐어요."); }} label="지원서 활용" /></div>
          </Card>
          <Callout tone="info" icon={<Lock className="size-4" />}>민감한 답변은 동의 없이 다른 지원서에 활용하지 않아요. 답변은 이 브라우저에만 저장돼요.</Callout>
        </div>
      </div>
    </div>
  );
}
