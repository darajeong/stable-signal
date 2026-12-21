"use client";
import * as React from "react";
import { useSearchParams } from "next/navigation";
import { AlertTriangle, Check, ClipboardCopy, Heading, Ruler, Save, Search, Sparkles, Wand2 } from "lucide-react";
import { useData, useUserData } from "@/stores/data";
import { Badge, Callout, Card, Input, Label, NativeSelect, PageHeader, Textarea, Segmented } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { COMPANIES } from "@/mocks/companies";
import { JOBS } from "@/mocks/jobs";
import { ROLES } from "@/mocks/roles";
import { matchJob } from "@/features/analysis";
import { latestVersion } from "@/features/agent/engine";
import { changeTone, draftCoverLetter, fitLength, removeSentences, reviewCoverLetter, type Tone } from "@/features/cover-letter";
import { charCount, cn, uid } from "@/lib/utils";
import { toast } from "sonner";
import { HeadlinePanel } from "@/components/studio/headline-panel";
import { applyHeadline, applyHeadlineAt, splitParagraphs } from "@/features/headlines";
import { JourneyBar, useJourney } from "@/components/journey/journey";

function JourneyTop() {
  const j = useJourney();
  return j ? <JourneyBar j={j} current="docs" /> : null;
}

export default function CoverLetterPage() {
  return <React.Suspense><Inner /></React.Suspense>;
}
function Inner() {
  const sp = useSearchParams();
  const { d } = useUserData();
  const update = useData((s) => s.update);
  const existing = d.coverLetters.find((c) => c.id === sp.get("id"));
  const [companyId, setCompanyId] = React.useState(existing?.companyId ?? sp.get("company") ?? "lg");
  const jobsOf = JOBS.filter((j) => j.companyId === companyId);
  const [jobId, setJobId] = React.useState(sp.get("job") ?? jobsOf[0].id);
  const [question, setQuestion] = React.useState(existing?.question ?? "지원 동기와 입사 후 포부를 작성해 주세요.");
  const [limit, setLimit] = React.useState(existing?.limit ?? 800);
  const [basis, setBasis] = React.useState<"withSpace" | "withoutSpace">("withSpace");
  const [emphasis, setEmphasis] = React.useState("데이터로 설득하는 제휴 실행력");
  const [projectId, setProjectId] = React.useState("");
  const [tone, setTone] = React.useState<Tone>("진정성 있는");
  const [text, setText] = React.useState(existing?.text ?? "");
  const [review, setReview] = React.useState<ReturnType<typeof reviewCoverLetter> | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [id] = React.useState(existing?.id ?? uid("cl"));
  // 예전 소제목 생성 주소(/studio/headlines)로 오면 패널이 열린 상태로 시작
  const [headlineOpen, setHeadlineOpen] = React.useState(sp.get("headlines") === "1");
  const headline = splitParagraphs(text).some((p) => p.headline);
  React.useEffect(() => { if (!jobsOf.some((j) => j.id === jobId)) setJobId(jobsOf[0].id); }, [companyId]); // eslint-disable-line react-hooks/exhaustive-deps
  const job = JOBS.find((j) => j.id === jobId) ?? jobsOf[0];
  const company = COMPANIES.find((c) => c.id === companyId)!;
  const m = React.useMemo(() => matchJob({ jobId: job.id, userId: d.userId, roleKey: job.roleKey, version: latestVersion(d, job.id), projects: d.projects, profile: d.profile }), [job, d]);
  const recommended = m.topProjects.slice(0, 3);
  const cc = charCount(text);
  const count = basis === "withSpace" ? cc.withSpace : cc.withoutSpace;
  const over = count > limit;
  const keywords = ROLES[job.roleKey].keywords.slice(0, 5);

  const gen = () => { setBusy(true); setTimeout(() => { const p = d.projects.find((x) => x.id === (projectId || recommended[0]?.project.id)); setText(draftCoverLetter({ company, jobTitle: job.title, question, limit, emphasis, project: p, tone })); setBusy(false); setReview(null); toast.success("초안을 만들었어요.", { description: "등록된 프로젝트 사실만 사용했어요." }); }, 800); };
  const save = () => { update((dd) => ({ coverLetters: dd.coverLetters.some((c) => c.id === id) ? dd.coverLetters.map((c) => (c.id === id ? { ...c, companyId, question, limit, text, updatedAt: new Date().toISOString() } : c)) : [{ id, companyId, question, limit, text, updatedAt: new Date().toISOString() }, ...dd.coverLetters] })); toast.success("저장했어요."); };
  return (
    <div>
      <JourneyTop />
      <PageHeader title="자기소개서 작성" desc="문항과 글자 수를 정하면 실제 경험으로 초안을 만들고, 중복·논리 비약·과장 표현을 점검해요." actions={<Button size="sm" onClick={save}><Save />저장</Button>} />
      <div className="grid gap-5 xl:grid-cols-[400px_1fr]">
        <Card className="h-fit space-y-4 p-5">
          <div className="grid grid-cols-2 gap-3"><div><Label>기업명</Label><NativeSelect value={companyId} onChange={(e) => setCompanyId(e.target.value)}>{COMPANIES.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</NativeSelect></div><div><Label>직무</Label><NativeSelect value={job.id} onChange={(e) => setJobId(e.target.value)}>{jobsOf.map((j) => <option key={j.id} value={j.id}>{j.title}</option>)}</NativeSelect></div></div>
          <div><Label>문항</Label><Textarea rows={2} value={question} onChange={(e) => setQuestion(e.target.value)} /></div>
          <div className="grid grid-cols-2 gap-3"><div><Label>글자 수</Label><Input type="number" value={limit} onChange={(e) => setLimit(Number(e.target.value) || 0)} /></div><div><Label>기준</Label><Segmented value={basis} onChange={setBasis} options={[{ value: "withSpace", label: "공백 포함" }, { value: "withoutSpace", label: "공백 제외" }]} className="w-full [&>button]:flex-1 [&>button]:justify-center" /></div></div>
          <div><Label>강조 역량</Label><Input value={emphasis} onChange={(e) => setEmphasis(e.target.value)} /></div>
          <div><Label>활용할 경험</Label><NativeSelect value={projectId} onChange={(e) => setProjectId(e.target.value)}><option value="">AI 추천 경험 사용</option>{d.projects.filter((p) => !p.archived).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</NativeSelect>
            <div className="mt-2 space-y-1">{recommended.map((t) => <button key={t.project.id} onClick={() => setProjectId(t.project.id)} className={cn("flex w-full items-center gap-2 rounded-[8px] border px-2.5 py-1.5 text-left text-[12px]", projectId === t.project.id ? "border-primary bg-primary-surface" : "border-border hover:bg-surface-2")}><Sparkles className="size-3.5 text-primary" /><span className="flex-1 truncate">{t.project.name}</span><span className="text-muted">추천 {t.rank}</span></button>)}</div></div>
          <div><Label>문체</Label><NativeSelect value={tone} onChange={(e) => setTone(e.target.value as Tone)}>{["진정성 있는", "논리적인", "열정적인", "간결한"].map((t) => <option key={t}>{t}</option>)}</NativeSelect></div>
          <Button className="w-full" onClick={gen} loading={busy}><Wand2 />{text ? "처음부터 다시 작성" : "처음부터 작성"}</Button>
        </Card>
        <div className="space-y-4">
          <Card className="p-5">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2"><div className="text-[14px] font-semibold">{question}</div><span className={cn("num text-[13px] font-semibold", over ? "text-error" : "text-fg-2")}>{count.toLocaleString()} / {limit.toLocaleString()}자 <span className="font-normal text-muted">({basis === "withSpace" ? "공백 포함" : "공백 제외"} · 반대 기준 {(basis === "withSpace" ? cc.withoutSpace : cc.withSpace).toLocaleString()}자)</span></span></div>
            <Textarea rows={14} value={text} onChange={(e) => setText(e.target.value)} placeholder="기존 자기소개서를 붙여넣으면 수정·점검할 수 있어요." className="text-[15px] leading-[1.8]" aria-label="자기소개서 본문" />
            <div className="mt-3 flex flex-wrap gap-2">
              <Button size="xs" variant="secondary" onClick={() => { setText(changeTone(text, tone)); toast(`'${tone}' 문체로 바꿨어요.`); }}>문체 변경</Button>
              <Button size="xs" variant="secondary" onClick={() => { setText(fitLength(text, limit)); toast("글자 수에 맞게 문장 단위로 줄였어요."); }}><Ruler />글자 수 조정</Button>
              <Button size="xs" variant="secondary" onClick={() => { const r = reviewCoverLetter(text, keywords); if (!r.duplicates.length) { toast("중복 문장이 없어요."); return; } setText(removeSentences(text, r.duplicates)); toast(`중복 문장 ${r.duplicates.length}개를 제거했어요.`); }}>중복 문장 제거</Button>
              <Button size="xs" onClick={() => setReview(reviewCoverLetter(text, keywords))} disabled={!text}><Search />논리·직무 관련성·과장 점검</Button>
              <Button size="xs" variant={headlineOpen ? "soft" : "secondary"} onClick={() => setHeadlineOpen(true)} aria-haspopup="dialog"><Heading />{headline ? "소제목 바꾸기" : "소제목 만들기"}</Button>
              <Button size="xs" variant="ghost" className="ml-auto" onClick={async () => { try { await navigator.clipboard.writeText(text); toast.success("복사했어요."); } catch { toast.error("복사 권한이 없어요."); } }}><ClipboardCopy />복사</Button>
            </div>
            {over && <Callout tone="error" className="mt-3">글자 수를 {count - limit}자 초과했어요. &lsquo;글자 수 조정&rsquo;을 눌러 문장 단위로 줄일 수 있어요.</Callout>}
          </Card>
          {review && (
            <div className="grid gap-3 md:grid-cols-2">
              <Card className="p-5"><div className="text-[14px] font-semibold">직무 관련성 <span className="num ml-1 text-primary">{review.relevance.score}%</span></div><div className="mt-2 flex flex-wrap gap-1">{review.relevance.hits.map((k) => <Badge key={k} tone="success" size="sm"><Check />{k}</Badge>)}{review.relevance.missing.map((k) => <Badge key={k} tone="outline" size="sm">{k}</Badge>)}</div><p className="mt-2 text-[12px] text-muted">공고 핵심 키워드 포함 여부 기준이에요.</p></Card>
              <Card className="p-5"><div className="flex items-center gap-1.5 text-[14px] font-semibold"><AlertTriangle className="size-4 text-warning" />과장된 표현</div><p className="mt-2 text-[13px]">{review.hype.length ? review.hype.map((h) => `'${h}'`).join(", ") : "발견되지 않았어요."}</p></Card>
              <Card className="p-5"><div className="text-[14px] font-semibold">논리적 비약</div><ul className="mt-2 space-y-1 text-[13px]">{review.leaps.length ? review.leaps.map((l) => <li key={l}>• {l} <span className="text-muted">→ 근거(수치·원인)를 앞에 두세요</span></li>) : <li className="text-muted">발견되지 않았어요.</li>}</ul></Card>
              <Card className="p-5"><div className="text-[14px] font-semibold">중복 문장</div><ul className="mt-2 space-y-1 text-[13px]">{review.duplicates.length ? review.duplicates.map((l) => <li key={l}>• {l}</li>) : <li className="text-muted">발견되지 않았어요.</li>}</ul></Card>
            </div>
          )}
        </div>
      </div>
      <HeadlinePanel open={headlineOpen} onOpenChange={setHeadlineOpen} body={text} emphasis={emphasis} onApply={(h) => setText((t) => applyHeadline(t, h))} onApplyAt={(i, h) => setText((t) => applyHeadlineAt(t, i, h))} />
    </div>
  );
}
