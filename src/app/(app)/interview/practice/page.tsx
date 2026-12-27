"use client";
import * as React from "react";
import { useSearchParams } from "next/navigation";
import { Mic, MicOff, Pause, Play, RotateCcw, Send, Square, Timer } from "lucide-react";
import { QUESTIONS } from "@/mocks/interview";
import { COMPANIES } from "@/mocks/companies";
import type { InterviewQuestion, InterviewType, Interviewer } from "@/types";
import { useData, useUserData, type PracticeSession } from "@/stores/data";
import { scoreAnswer } from "@/features/interview";
import { Badge, Callout, Card, Label, NativeSelect, PageHeader, Progress, SimBadge, Textarea } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { Sig } from "@/components/brand/sig";
import { cn, fmtDateTime, hashString, seeded, uid } from "@/lib/utils";
import { JourneyBar, useJourney } from "@/components/journey/journey";
import { MyPostingBar, useMyPosting } from "@/components/journey/my-posting";
import { QuestionBasis } from "@/components/interview/question-basis";
import { tailoredQuestions, withJob, type TailoredQuestion } from "@/features/job-journey";
import { buildProjectQuestions, defaultProjectPicks, moveReasonQuestion, type MoveReasonQuestion, type ProjectQuestion } from "@/features/project-interview";
import { DRAFT_TAG, SOURCE_LABEL, missingFields, projectSource } from "@/features/projects-from-docs";
import Link from "next/link";
import { AiStatus } from "@/components/ai/ai-status";
import { AiBadge } from "@/components/jobs/sections";
import { Skeleton } from "@/components/ui/primitives";
import { projectDoc } from "@/features/rag/docs";
import { siteAi, toQuestions, type AiQuestion, type FeedbackAi, type QuestionsAi } from "@/features/site-ai/client";
import { companyPosting, interviewDocs, journeyPosting, questionsBody, TAILORED_COUNT } from "@/features/site-ai/interview";
import { useSiteAi } from "@/features/site-ai/use-site-ai";
import { Segmented } from "@/components/ui/primitives";
import { BookOpen, Check, FolderKanban, UploadCloud } from "lucide-react";
import { toast } from "sonner";

type Phase = "setup" | "live" | "report";
type SR = { start: () => void; stop: () => void; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onend: (() => void) | null; lang: string; continuous: boolean; interimResults: boolean };

export default function PracticePage() {
  return <React.Suspense><PracticeRoute /></React.Suspense>;
}
function PracticeRoute() {
  const sp = useSearchParams();
  const { d } = useUserData();
  return <Inner key={`${d.userId}:${sp.toString()}`} />;
}

function Inner() {
  const sp = useSearchParams();
  const { d } = useUserData();
  const update = useData((s) => s.update);
  const [cfg, setCfg] = React.useState({ company: sp.get("company") ?? "", type: "직무" as InterviewType | "혼합", interviewer: "20년 차 팀장" as Interviewer, difficulty: "보통" as "쉬움" | "보통" | "어려움", count: 4 });
  const [tailoredSession, setTailoredSession] = React.useState(false);
  const [sessionId, setSessionId] = React.useState("");
  const [phase, setPhase] = React.useState<Phase>("setup");
  const [qs, setQs] = React.useState<InterviewQuestion[]>([]);
  const [i, setI] = React.useState(0);
  const [answer, setAnswer] = React.useState("");
  const [secs, setSecs] = React.useState(0);
  const [paused, setPaused] = React.useState(false);
  const [follow, setFollow] = React.useState<string | null>(null);
  const [items, setItems] = React.useState<PracticeSession["items"]>([]);
  const [rec, setRec] = React.useState(false);
  const srRef = React.useRef<SR | null>(null);
  // 공고 하나로 이어져 왔으면(?job=): 공고·기업 전략·내 자소서·프로젝트·경력기술서로 만든 맞춤 질문
  const j = useJourney();
  const asked = useMyPosting(); // 직접 넣은 공고로 이어 왔을 때(?record=)
  const my = j ? undefined : asked;
  const documents = interviewDocs(d, j ?? my);
  // 예상 질문 화면과 같은 글을 보내서 같은 질문이 나온다. AI를 못 쓰면 규칙으로 만든 질문
  const tailoredAi = useSiteAi<QuestionsAi>("questions", j ? questionsBody({ documents, posting: journeyPosting(j), count: TAILORED_COUNT, profile: d.profile }) : null, 300);
  const tailored: (TailoredQuestion | AiQuestion)[] = tailoredAi.data ? toQuestions(tailoredAi.data, { companyId: j?.company.id, projects: d.projects }) : j && !tailoredAi.loading ? tailoredQuestions(j) : [];
  const [custom, setCustom] = React.useState(false);
  // 질문 재료: 질문 은행 또는 내 프로젝트 (프로젝트 보관함에서 '적용'한 것만)
  const [source, setSource] = React.useState<"bank" | "projects">(sp.get("mode") === "projects" ? "projects" : "bank");
  const applied = React.useMemo(() => d.projects.filter((p) => !p.archived), [d.projects]);
  const [picks, setPicks] = React.useState<string[]>(() => {
    const fromUrl = (sp.get("projects") ?? "").split(",").filter((id) => d.projects.some((p) => p.id === id && !p.archived));
    return fromUrl.length ? fromUrl : defaultProjectPicks(d.projects);
  });
  const [busy, setBusy] = React.useState<"questions" | "feedback" | null>(null);
  const projectAi = useSiteAi<QuestionsAi>("questions", source === "projects" && phase === "setup" && picks.length ? questionsBody({
    documents: picks.flatMap((id) => { const p = applied.find((x) => x.id === id); return p ? [projectDoc(p)] : []; }), count: cfg.count, interviewer: cfg.interviewer, difficulty: cfg.difficulty, profile: d.profile, projectsOnly: true,
  }) : null, 1200);
  const ruleQs = React.useMemo<ProjectQuestion[]>(() => buildProjectQuestions(
    picks.map((id) => applied.find((p) => p.id === id)).filter(Boolean) as typeof applied,
    { count: cfg.count, difficulty: cfg.difficulty, targetRole: d.profile.desiredRoles[0], docs: d.documents },
  ), [picks, applied, cfg.count, cfg.difficulty, d.profile.desiredRoles, d.documents]);
  const projectQs: (ProjectQuestion | AiQuestion)[] = projectAi.data ? toQuestions(projectAi.data, { projects: applied }) : projectAi.loading ? [] : ruleQs;
  const togglePick = (id: string) => setPicks((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : cur.length >= 5 ? (toast("프로젝트는 5개까지 고를 수 있어요."), cur) : [...cur, id]));
  const stopMic = () => { srRef.current?.stop(); srRef.current = null; setRec(false); };
  React.useEffect(() => () => { srRef.current?.stop(); }, []);
  const startTailored = () => {
    if (!j) return;
    setTailoredSession(true);
    setPaused(false);
    setCfg((c) => ({ ...c, company: j.company.id, type: "혼합" }));
    setQs(tailored); setI(0); setItems([]); setAnswer(""); setSecs(0); setFollow(null); setPhase("live");
  };
  const speechOk = typeof window !== "undefined" && !!((window as unknown as { SpeechRecognition?: unknown }).SpeechRecognition || (window as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition);
  React.useEffect(() => { if (phase !== "live" || paused || busy) return; const t = setInterval(() => setSecs((s) => s + 1), 1000); return () => clearInterval(t); }, [phase, paused, i, busy]);

  const start = async () => {
    setTailoredSession(false);
    setPaused(false);
    if (source === "projects") {
      if (!projectQs.length) { toast.error("면접에 쓸 프로젝트를 골라 주세요."); return; }
      setQs(projectQs); setI(0); setItems([]); setAnswer(""); setSecs(0); setFollow(null); setPhase("live");
      return;
    }
    // 경력자가 내 프로필에 이직 이유를 적었으면 '왜 이직하세요?'를 첫 질문으로 넣는다 (인성·경력·혼합 면접)
    const moveQ = ["혼합", "인성", "경력"].includes(cfg.type) ? moveReasonQuestion(d.profile) : null;
    setBusy("questions");
    let made: AiQuestion[] = [];
    try {
      const ai = await siteAi<QuestionsAi>("questions", questionsBody({
        documents, posting: my ? my.posting : companyPosting(cfg.company, d.profile.desiredRoles[0] ?? ""), count: cfg.count, type: cfg.type, interviewer: cfg.interviewer, difficulty: cfg.difficulty,
        profile: d.profile, moveReason: moveQ ? d.profile.moveReason : "",
      }));
      if (ai) made = toQuestions(ai, { companyId: cfg.company || undefined, projects: applied });
    } catch { /* 아래에서 준비된 질문을 쓴다 */ }
    setBusy(null);
    if (made.length) { setQs(made); setI(0); setItems([]); setAnswer(""); setSecs(0); setFollow(null); setPhase("live"); return; }
    toast("지금은 AI가 질문을 만들지 못해 준비된 질문으로 시작해요.");
    const pool = QUESTIONS.filter((q) => (cfg.type === "혼합" || q.type === cfg.type) && (!cfg.company || !q.companyId || q.companyId === cfg.company) && (cfg.difficulty === "쉬움" ? q.difficulty <= 2 : cfg.difficulty === "어려움" ? q.difficulty >= 2 : true));
    const rnd = seeded(hashString(JSON.stringify(cfg)) + Date.now() % 1000);
    const pick = [...(moveQ ? [moveQ] : []), ...[...pool].sort(() => rnd() - 0.5)].slice(0, cfg.count);
    if (!pick.length) { toast.error("조건에 맞는 질문이 없어요."); return; }
    setQs(pick); setI(0); setItems([]); setAnswer(""); setSecs(0); setFollow(null); setPhase("live");
  };
  const toggleMic = () => {
    if (!speechOk) return;
    if (rec) { srRef.current?.stop(); setRec(false); return; }
    const C = ((window as unknown as { SpeechRecognition?: new () => SR }).SpeechRecognition || (window as unknown as { webkitSpeechRecognition: new () => SR }).webkitSpeechRecognition);
    const sr = new C(); sr.lang = "ko-KR"; sr.continuous = true; sr.interimResults = false;
    sr.onresult = (e) => { const t = Array.from(e.results).map((r) => r[0].transcript).join(" "); setAnswer((a) => (a ? a + " " : "") + t); };
    sr.onend = () => setRec(false);
    try { sr.start(); srRef.current = sr; setRec(true); } catch { toast.error("마이크를 시작하지 못했어요."); }
  };
  const submit = async () => {
    if (busy) return;
    if (!answer.trim()) { toast("답변을 입력해 주세요."); return; }
    const q = qs[i];
    stopMic();
    setBusy("feedback");
    let judged: FeedbackAi | null = null;
    try {
      judged = await siteAi<FeedbackAi>("feedback", {
        question: q.question, intent: q.intent, follow_up: follow ?? "", previous: follow ? (items[items.length - 1]?.a ?? "").slice(0, 4000) : "", answer: answer.trim().slice(0, 4000),
        seconds: Math.min(7200, secs), interviewer: cfg.interviewer, difficulty: cfg.difficulty, documents,
      });
    } catch { /* 아래에서 기본 규칙으로 채점한다 */ }
    setBusy(null);
    const s = { ...(judged ?? scoreAnswer(answer, q, secs)), ai: !!judged };
    const nextQ = judged?.followUp || q.followUps[secs % Math.max(1, q.followUps.length)];
    if (!follow && nextQ && cfg.difficulty !== "쉬움") { setItems((x) => [...x, { q: q.question, a: answer, secs, score: s.score, feedback: s.feedback, ai: s.ai, basis: q.basis, followUp: nextQ }]); setFollow(nextQ); setAnswer(""); setSecs(0); return; }
    setItems((x) => (follow ? x.map((it, k) => (k === x.length - 1 ? { ...it, a: `${it.a}\n\n[꼬리 질문] ${follow}\n${answer}`, score: Math.round((it.score + s.score) / 2), secs: it.secs + secs, feedback: [...new Set([...it.feedback, ...s.feedback])], ai: it.ai && s.ai } : it)) : [...x, { q: q.question, a: answer, secs, score: s.score, feedback: s.feedback, ai: s.ai, basis: q.basis }]));
    setFollow(null); setAnswer(""); setSecs(0);
    if (i + 1 >= qs.length) finish(); else setI(i + 1);
  };
  const finish = () => { stopMic(); setPhase("report"); };
  // 결과 화면으로 바뀐 뒤 한 번만 기록을 남긴다 (그리는 도중에 다른 화면의 상태를 바꾸지 않도록)
  const savedRef = React.useRef(false);
  React.useEffect(() => {
    if (phase === "live") { savedRef.current = false; return; }
    if (phase !== "report" || savedRef.current || !items.length) return;
    savedRef.current = true;
    const sess: PracticeSession = { id: uid("prac"), at: new Date().toISOString(), companyId: cfg.company || undefined, jobId: tailoredSession ? j?.job.id : undefined, jobVersion: tailoredSession ? j?.version.version : undefined, type: source === "projects" && !tailoredSession ? "내 프로젝트" : cfg.type, interviewer: cfg.interviewer, difficulty: cfg.difficulty, items, total: items.length ? Math.round(items.reduce((a, b) => a + b.score, 0) / items.length) : 0 };
    setSessionId(sess.id);
    update((dd) => ({ practice: [sess, ...dd.practice].slice(0, 30) }));
  }, [phase, items, cfg, source, tailoredSession, j, update]);
  const total = items.length ? Math.round(items.reduce((a, b) => a + b.score, 0) / items.length) : 0;
  const mm = `${String(Math.floor(secs / 60)).padStart(2, "0")}:${String(secs % 60).padStart(2, "0")}`;

  return (
    <div>
      <PageHeader title="AI 모의 면접" desc="면접관과 난이도를 고르고 실전처럼 답해 보세요. AI가 답변을 듣고 꼬리 질문과 피드백을 드려요." eyebrow={<SimBadge label={speechOk ? "음성 인식: 브라우저 내장 기능 사용 가능" : "텍스트로 답하는 연습"} />} />
      {j && <JourneyBar j={j} current="interview" />}
      {my && <MyPostingBar my={my} current="practice" />}
      {phase === "setup" && j && (
        <Card className="mb-6 overflow-hidden">
          <div className="flex flex-col gap-1 border-b border-border px-6 py-5">
            <div className="flex flex-wrap items-center gap-2 text-[19px] font-bold tracking-[-0.02em]">{j.company.name} {j.version.title} 모의 면접{tailoredAi.data && <AiBadge label="AI 맞춤 질문" />}</div>
            <p className="text-[13px] text-fg-2">채용공고, 기업 분석 결과, 작성한 지원서를 바탕으로 면접을 준비했어요.{!j.coverLetter && " 아직 작성한 자기소개서가 없어서 자기소개서 질문은 지원 동기 질문으로 대신했어요."}</p>
          </div>
          <AiStatus ai={tailoredAi} doing="AI가 공고와 내 지원서를 읽고 질문을 만들고 있어요." fallback="지금 보이는 건 규칙으로 만든 기본 질문이에요." className="mx-6 mt-4" />
          {tailoredAi.loading && <Skeleton className="m-6 h-56" />}
          <ol className="divide-y divide-border">
            {tailored.map((q, k) => (
              <li key={q.id} className="flex items-start gap-3 px-6 py-3.5">
                <span className="num mt-0.5 text-[12px] font-semibold text-muted">Q{k + 1}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5"><Badge size="sm" tone={q.source === "경력기술서 꼬리 질문" ? "warning" : "primary"}>{q.source}</Badge></div>
                  <div className="mt-1 text-[14px] leading-snug font-medium">{q.question}</div><div className="mt-1"><QuestionBasis basis={q.basis} /></div>
                </div>
              </li>
            ))}
          </ol>
          <div className="flex flex-col gap-3 border-t border-border bg-surface-2/40 px-6 py-4 sm:flex-row sm:items-center">
            <p className="flex-1 text-[12.5px] text-fg-2">답변하면 근거·구조·수치 사용을 바로 피드백하고, 꼬리 질문을 이어서 해요.</p>
            <Button variant="ghost" size="sm" onClick={() => setCustom((v) => !v)} aria-expanded={custom}>다른 조건으로 연습</Button>
            <Button onClick={startTailored} disabled={!tailored.length}><Play />AI 모의 면접 시작하기</Button>
          </div>
        </Card>
      )}
      {phase === "setup" && (!j || custom) && (
        <div className="grid gap-5 lg:grid-cols-[1fr_380px]">
          <div className="space-y-5">
          <Card className="space-y-4 p-6">
            <div>
              <Label>질문 재료</Label>
              <Segmented value={source} onChange={setSource} className="w-full [&>button]:flex-1 [&>button]:justify-center" options={[
                { value: "bank", label: <><BookOpen />기업·유형별</> },
                { value: "projects", label: <><FolderKanban />내 프로젝트 {applied.length}</> },
              ]} />
              <p className="mt-1.5 text-[12px] text-muted">{source === "projects" ? "MY 커리어 › 내 경험에서 AI가 만든 프로젝트로 질문을 만들어요. '적용'한 것만 써요." : "고른 기업·유형·면접관에 맞춰 AI가 내 경험을 읽고 질문을 만들어요."}</p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {source === "bank" && <>
                {my ? <div><Label>공고</Label><p className="flex h-11 items-center truncate text-[14px]">{my.record.companyName} · {my.record.title}</p></div> : <div><Label>기업</Label><NativeSelect value={cfg.company} onChange={(e) => setCfg({ ...cfg, company: e.target.value })}><option value="">공통 질문</option>{COMPANIES.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</NativeSelect></div>}
                <div><Label>면접 유형</Label><NativeSelect value={cfg.type} onChange={(e) => setCfg({ ...cfg, type: e.target.value as InterviewType })}>{["혼합", "인성", "직무", "경력", "기업 분석", "압박", "상황", "임원", "영어"].map((t) => <option key={t}>{t}</option>)}</NativeSelect></div>
              </>}
              <div><Label>면접관</Label><NativeSelect value={cfg.interviewer} onChange={(e) => setCfg({ ...cfg, interviewer: e.target.value as Interviewer })}>{["인사팀 담당자", "실무 담당자", "20년 차 팀장", "사업부장", "임원", "CEO"].map((t) => <option key={t}>{t}</option>)}</NativeSelect></div>
              <div><Label>난이도</Label><NativeSelect value={cfg.difficulty} onChange={(e) => setCfg({ ...cfg, difficulty: e.target.value as typeof cfg.difficulty })}><option>쉬움</option><option>보통</option><option>어려움</option></NativeSelect></div>
              <div><Label>질문 개수</Label><NativeSelect value={cfg.count} onChange={(e) => setCfg({ ...cfg, count: Number(e.target.value) })}>{[3, 4, 5, 7, 10].map((n) => <option key={n} value={n}>{n}개</option>)}</NativeSelect></div>
              <div className="flex items-end"><Button className="w-full" onClick={start} loading={busy === "questions"} disabled={!!busy || (source === "projects" && !projectQs.length)}><Play />{busy === "questions" ? "AI가 질문을 만드는 중" : "면접 시작"}</Button></div>
            </div>
          </Card>
          {source === "projects" && (applied.length === 0 ? (
            <Card className="p-6 text-center">
              <FolderKanban className="mx-auto size-8 text-muted" />
              <div className="mt-3 text-[15px] font-semibold">면접에 쓸 프로젝트가 없어요</div>
              <p className="mt-1 text-[13px] text-fg-2">내 경험에 이력서·경력기술서·포트폴리오를 올리면 AI가 프로젝트를 만들고, 그 프로젝트로 면접 질문을 만들어요.</p>
              <div className="mt-4 flex justify-center gap-2"><Link href="/career/experience"><Button size="sm"><UploadCloud />내 경험에 자료 올리기</Button></Link></div>
            </Card>
          ) : (
            <Card className="overflow-hidden">
              <div className="flex flex-wrap items-center gap-2 border-b border-border px-5 py-4">
                <div className="min-w-0 flex-1"><div className="text-[15px] font-semibold">어떤 프로젝트로 연습할까요?</div><p className="mt-0.5 text-[12.5px] text-muted">최대 5개 · 고른 순서대로 돌아가며 질문해요. 비어 있는 칸은 면접관이 먼저 묻는 곳이라 오히려 질문에 넣어요.</p></div>
                <Link href="/career/experience" className="text-[12.5px] text-primary hover:underline">내 경험 열기</Link>
              </div>
              <ul className="grid gap-2 p-4 sm:grid-cols-2">
                {applied.map((p) => {
                  const on = picks.includes(p.id);
                  const order = picks.indexOf(p.id) + 1;
                  const miss = p.aiTags.includes(DRAFT_TAG) ? missingFields(p) : [];
                  return (
                    <li key={p.id}>
                      <button type="button" onClick={() => togglePick(p.id)} aria-pressed={on} className={cn("flex w-full items-start gap-2.5 rounded-[12px] border px-3 py-2.5 text-left transition", on ? "border-primary/50 bg-primary-surface/50" : "border-border hover:border-border-strong")}>
                        <span className={cn("num mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold", on ? "bg-primary text-primary-fg" : "border border-border-strong text-transparent")}>{on ? order : <Check className="size-3" />}</span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[13.5px] font-semibold">{p.name}</span>
                          <span className="mt-0.5 flex flex-wrap items-center gap-1 text-[11.5px] text-muted">
                            <span>{SOURCE_LABEL[projectSource(p, d.documents)]}</span><span>·</span>
                            <span>{p.quantitative.length ? `숫자 성과 ${p.quantitative.length}개` : "숫자 성과 없음"}</span>
                            {!p.role && <Badge size="sm" tone="warning">역할 비어 있음</Badge>}
                            {miss.length > 0 && p.role && <Badge size="sm" tone="warning">확인 필요 {miss.length}</Badge>}
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              <div className="border-t border-border bg-surface-2/40 px-5 py-4">
                <AiStatus ai={projectAi} doing="AI가 고른 프로젝트를 읽고 질문을 만들고 있어요." fallback="지금 보이는 건 규칙으로 만든 기본 질문이에요." className="mb-3" />
                <div className="mb-2 flex items-center justify-between text-[12.5px]"><span className="flex items-center gap-2 font-semibold">{projectAi.data ? "만든" : "만들어질"} 질문 {projectQs.length}개{projectAi.data && <AiBadge label="AI 생성" />}</span>{!projectAi.data && !projectAi.loading && projectQs.length < cfg.count && picks.length > 0 && <span className="text-muted">프로젝트 내용이 적어 {cfg.count}개를 다 채우지 못했어요. 프로젝트를 더 고르거나 내용을 채워 주세요.</span>}</div>
                {projectQs.length ? (
                  <ol className="space-y-1.5">
                    {projectQs.map((q, k) => (
                      <li key={q.id} className="rounded-[10px] bg-surface px-3 py-2">
                        <div className="flex flex-wrap items-center gap-1.5 text-[11.5px]"><span className="num font-semibold text-muted">Q{k + 1}</span><Badge size="sm" tone={q.type === "압박" ? "warning" : "primary"}>{"angle" in q ? q.angle : q.intent}</Badge><span className="truncate text-muted">{q.projectName}</span></div>
                        <div className="mt-1 text-[13px] leading-snug font-medium">{q.question}</div>
                      </li>
                    ))}
                  </ol>
                ) : !projectAi.loading && <p className="text-[12.5px] text-muted">위에서 프로젝트를 골라 주세요.</p>}
              </div>
            </Card>
          ))}
          </div>
          <Card className="p-5"><div className="text-[14px] font-semibold">최근 연습</div><ul className="mt-2 divide-y divide-border">{d.practice.slice(0, 5).map((p) => <li key={p.id} className="flex items-center justify-between py-2 text-[13px]"><span>{p.type} · {p.interviewer}</span><span className="num font-semibold">{p.total}점</span></li>)}{!d.practice.length && <li className="py-2 text-[13px] text-muted">아직 기록이 없어요.</li>}</ul></Card>
        </div>
      )}
      {phase === "live" && qs[i] && (
        <div className="mx-auto max-w-[820px]">
          <div className="mb-3 flex items-center gap-3 text-[13px] text-muted"><span className="num">질문 {i + 1} / {qs.length}</span><Progress value={((i + (follow ? 0.5 : 0)) / qs.length) * 100} className="flex-1" /><span className={cn("num inline-flex items-center gap-1 font-semibold", secs > 120 ? "text-error" : "text-fg")}><Timer className="size-4" />{mm}</span></div>
          <Card className="p-6">
            <div className="flex items-start gap-4"><Sig size={52} mood={follow ? "thinking" : "calm"} /><div className="flex-1"><div className="flex items-center gap-2 text-[12px] text-muted"><Badge size="sm">{qs[i].type}</Badge>{(qs[i] as Partial<TailoredQuestion | MoveReasonQuestion>).source && <Badge size="sm" tone="primary">{(qs[i] as TailoredQuestion | MoveReasonQuestion).source}</Badge>}{(qs[i] as Partial<ProjectQuestion>).angle && <Badge size="sm" tone="outline">{(qs[i] as ProjectQuestion).angle} · {(qs[i] as ProjectQuestion).projectName}</Badge>}{cfg.interviewer}{follow && <Badge tone="warning" size="sm">꼬리 질문</Badge>}</div><div className="mt-2 text-[19px] leading-snug font-semibold">{follow ?? qs[i].question}</div>{!follow && (qs[i] as Partial<MoveReasonQuestion>).hint && <p className="mt-2 rounded-[10px] bg-surface-2 px-3 py-2 text-[12.5px] text-fg-2">{(qs[i] as MoveReasonQuestion).hint} <Link href="/career/profile#prefs" className="text-muted underline-offset-2 hover:underline">이유 고치기</Link></p>}</div></div>
            <Textarea rows={7} readOnly={!!busy} value={answer} onChange={(e) => setAnswer(e.target.value)} className="mt-5 text-[15px]" placeholder="답변을 입력하세요. 결론 → 근거(수치) → 배운 점 순서를 추천해요." aria-label="답변" />
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Button variant="secondary" size="sm" onClick={toggleMic} disabled={!speechOk || !!busy} title={speechOk ? "" : "이 브라우저에서는 음성 인식을 지원하지 않아요"}>{rec ? <><MicOff />녹음 중지</> : <><Mic />마이크 입력{!speechOk && " (미지원)"}</>}</Button>
              <Button variant="ghost" size="sm" onClick={() => setPaused(!paused)}>{paused ? <><Play />재개</> : <><Pause />일시정지</>}</Button>
              <div className="ml-auto flex gap-2"><Button variant="secondary" size="sm" onClick={finish} disabled={!!busy}><Square />답변 종료</Button><Button size="sm" onClick={submit} loading={busy === "feedback"} disabled={!!busy}><Send />{busy === "feedback" ? "AI가 듣고 있어요" : i + 1 >= qs.length && (follow || cfg.difficulty === "쉬움") ? "제출하고 결과 보기" : "답변 제출"}</Button></div>
            </div>
            {rec && <div className="mt-2 flex items-center gap-2 text-[12px] text-error"><span className="size-2 animate-pulse rounded-full bg-error" />음성을 인식하고 있어요 (브라우저 내 처리)</div>}
          </Card>
        </div>
      )}
      {phase === "report" && (
        <div className="mx-auto max-w-[900px] space-y-4">
          <Card className="flex flex-col items-center gap-5 p-8 text-center md:flex-row md:text-left"><Sig size={72} mood={total >= 70 ? "cheer" : "happy"} /><div className="flex-1"><div className="text-[13px] text-muted">면접 결과 리포트 · {fmtDateTime(new Date())}</div><div className="mt-1 text-[22px] font-bold">{total >= 75 ? "실전에 가까운 답변이에요!" : total >= 55 ? "구조는 좋아요. 근거를 더 단단히." : "결론부터 말하는 연습이 필요해요."}</div><p className="mt-1 text-[13px] text-fg-2">{items.length > 0 && items.every((x) => x.ai) ? "점수는 AI가 질문에 맞는지·구조·근거·분명함을 25점씩 본 연습용 지표예요." : "점수는 수치 근거·구조·질문 의도 키워드·분량을 기준으로 계산한 연습용 지표예요."} 실제 합격 여부와 무관해요.</p></div><div className="num text-[48px] font-bold tracking-tight text-primary">{total}<span className="text-[18px] text-muted">점</span></div></Card>
          {items.map((it, k) => (
            <Card key={k} className="p-5"><div className="flex items-start justify-between gap-3"><div className="text-[15px] font-semibold">Q{k + 1}. {it.q}</div><Badge tone={it.score >= 70 ? "success" : it.score >= 50 ? "warning" : "error"}>{it.score}점</Badge></div><p className="mt-2 rounded-[10px] bg-surface-2 p-3 text-[13px] whitespace-pre-wrap text-fg-2">{it.a}</p><div className="mt-3">{it.ai ? <AiBadge label="AI 피드백" /> : <Badge size="sm" tone="outline">AI 없이 기본 규칙으로 채점</Badge>}</div><ul className="mt-2 space-y-1 text-[13px]">{it.feedback.map((f) => <li key={f}>• {f}</li>)}</ul><div className="mt-2 text-[11px] text-muted">답변 시간 {it.secs}초</div>{it.basis && <QuestionBasis basis={it.basis} />}{(() => {
                const pq = qs[k] as Partial<ProjectQuestion> | undefined;
                const proj = pq?.projectId ? d.projects.find((p) => p.id === pq.projectId) : undefined;
                if (!proj) return null;
                const noNumber = !proj.quantitative.length;
                const noRole = !proj.role;
                return (
                  <div className="mt-3 flex flex-wrap items-center gap-2 rounded-[10px] border border-border px-3 py-2 text-[12.5px]">
                    <FolderKanban className="size-3.5 text-primary" /><span className="text-fg-2">질문 근거 · <b className="font-medium text-fg">{proj.name}</b>{pq?.angle ? ` · ${pq.angle}` : ""}</span>
                    {(noNumber || noRole) && <span className="text-warning">{noRole ? "역할" : ""}{noRole && noNumber ? "·" : ""}{noNumber ? "숫자 성과" : ""}가 프로젝트에 비어 있어요. 답한 내용을 채워 두면 다음 면접과 지원서에 써요.</span>}
                    <Link href={`/career/experience?open=${proj.id}`} className="ml-auto font-medium text-primary hover:underline">내 경험에서 보기</Link>
                  </div>
                );
              })()}</Card>
          ))}
          {!items.length && <Callout tone="info">제출한 답변이 없어 연습 기록을 저장하지 않았어요.</Callout>}
          <div className="flex justify-center gap-2"><Button variant="secondary" onClick={() => setPhase("setup")}><RotateCcw />새 면접</Button><Button loading={busy === "questions"} onClick={tailoredSession ? startTailored : start}>같은 조건으로 다시</Button>{sessionId && items.length > 0 && <Link className="self-center text-sm font-medium text-primary hover:underline" href={withJob(`/interview/history?session=${sessionId}`, tailoredSession ? j?.job.id : undefined)}>연습 기록 보기</Link>}</div>
        </div>
      )}
    </div>
  );
}
