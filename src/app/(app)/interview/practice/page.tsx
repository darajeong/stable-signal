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
import { tailoredQuestions, type TailoredQuestion } from "@/features/job-journey";
import { toast } from "sonner";

type Phase = "setup" | "live" | "report";
type SR = { start: () => void; stop: () => void; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onend: (() => void) | null; lang: string; continuous: boolean; interimResults: boolean };

export default function PracticePage() {
  return <React.Suspense><Inner /></React.Suspense>;
}
function Inner() {
  const sp = useSearchParams();
  const { d } = useUserData();
  const update = useData((s) => s.update);
  const [cfg, setCfg] = React.useState({ company: sp.get("company") ?? "", type: "직무" as InterviewType | "혼합", interviewer: "20년 차 팀장" as Interviewer, difficulty: "보통" as "쉬움" | "보통" | "어려움", count: 4 });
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
  const tailored = React.useMemo(() => (j ? tailoredQuestions(j) : []), [j]);
  const [custom, setCustom] = React.useState(false);
  const startTailored = () => {
    if (!j) return;
    setCfg((c) => ({ ...c, company: j.company.id, type: "혼합" }));
    setQs(tailored); setI(0); setItems([]); setAnswer(""); setSecs(0); setFollow(null); setPhase("live");
  };
  const speechOk = typeof window !== "undefined" && !!((window as unknown as { SpeechRecognition?: unknown }).SpeechRecognition || (window as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition);
  React.useEffect(() => { if (phase !== "live" || paused) return; const t = setInterval(() => setSecs((s) => s + 1), 1000); return () => clearInterval(t); }, [phase, paused, i]);

  const start = () => {
    const pool = QUESTIONS.filter((q) => (cfg.type === "혼합" || q.type === cfg.type) && (!cfg.company || !q.companyId || q.companyId === cfg.company) && (cfg.difficulty === "쉬움" ? q.difficulty <= 2 : cfg.difficulty === "어려움" ? q.difficulty >= 2 : true));
    const rnd = seeded(hashString(JSON.stringify(cfg)) + Date.now() % 1000);
    const pick = [...pool].sort(() => rnd() - 0.5).slice(0, cfg.count);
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
  const submit = () => {
    if (!answer.trim()) { toast("답변을 입력해 주세요."); return; }
    const q = qs[i];
    const s = scoreAnswer(answer, q, secs);
    if (!follow && cfg.difficulty !== "쉬움") { setItems((x) => [...x, { q: q.question, a: answer, secs, score: s.score, feedback: s.feedback, followUp: q.followUps[0] }]); setFollow(q.followUps[secs % q.followUps.length]); setAnswer(""); setSecs(0); return; }
    setItems((x) => (follow ? x.map((it, k) => (k === x.length - 1 ? { ...it, a: `${it.a}\n\n[꼬리 질문] ${follow}\n${answer}`, score: Math.round((it.score + s.score) / 2) } : it)) : [...x, { q: q.question, a: answer, secs, score: s.score, feedback: s.feedback }]));
    setFollow(null); setAnswer(""); setSecs(0);
    if (i + 1 >= qs.length) finish(); else setI(i + 1);
  };
  const finish = () => {
    setPhase("report");
    setTimeout(() => setItems((cur) => { const sess: PracticeSession = { id: uid("prac"), at: new Date().toISOString(), companyId: cfg.company || undefined, type: cfg.type, interviewer: cfg.interviewer, difficulty: cfg.difficulty, items: cur, total: cur.length ? Math.round(cur.reduce((a, b) => a + b.score, 0) / cur.length) : 0 }; update((dd) => ({ practice: [sess, ...dd.practice].slice(0, 30) })); return cur; }), 0);
  };
  const total = items.length ? Math.round(items.reduce((a, b) => a + b.score, 0) / items.length) : 0;
  const mm = `${String(Math.floor(secs / 60)).padStart(2, "0")}:${String(secs % 60).padStart(2, "0")}`;

  return (
    <div>
      <PageHeader title="AI 모의 면접" desc="면접관과 난이도를 고르고 실전처럼 답해 보세요. 꼬리 질문과 결과 리포트를 드려요." eyebrow={<SimBadge label={speechOk ? "음성 인식: 브라우저 내장 기능 사용 가능" : "텍스트 기반 시뮬레이션"} />} />
      {j && <JourneyBar j={j} current="interview" />}
      {phase === "setup" && j && (
        <Card className="mb-6 overflow-hidden">
          <div className="flex flex-col gap-1 border-b border-border px-6 py-5">
            <div className="text-[19px] font-bold tracking-[-0.02em]">{j.company.name} {j.version.title} 모의 면접</div>
            <p className="text-[13px] text-fg-2">채용공고, 기업 분석 결과, 작성한 지원서를 바탕으로 면접을 준비했어요.{!j.hasDocs && " 아직 작성한 지원서가 없어서 자기소개서 질문은 지원 동기 질문으로 대신했어요."}</p>
          </div>
          <ol className="divide-y divide-border">
            {tailored.map((q, k) => (
              <li key={q.id} className="flex items-start gap-3 px-6 py-3.5">
                <span className="num mt-0.5 text-[12px] font-semibold text-muted">Q{k + 1}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5"><Badge size="sm" tone={q.source === "경력기술서 꼬리 질문" ? "warning" : "primary"}>{q.source}</Badge><span className="text-[11.5px] text-muted">근거 · {q.basis.map((b) => b.text).join(" / ")}</span></div>
                  <div className="mt-1 text-[14px] leading-snug font-medium">{q.question}</div>
                </div>
              </li>
            ))}
          </ol>
          <div className="flex flex-col gap-3 border-t border-border bg-surface-2/40 px-6 py-4 sm:flex-row sm:items-center">
            <p className="flex-1 text-[12.5px] text-fg-2">답변하면 근거·구조·수치 사용을 바로 피드백하고, 꼬리 질문을 이어서 해요.</p>
            <Button variant="ghost" size="sm" onClick={() => setCustom((v) => !v)} aria-expanded={custom}>다른 조건으로 연습</Button>
            <Button onClick={startTailored}><Play />AI 모의 면접 시작하기</Button>
          </div>
        </Card>
      )}
      {phase === "setup" && (!j || custom) && (
        <div className="grid gap-5 lg:grid-cols-[1fr_380px]">
          <Card className="grid gap-4 p-6 sm:grid-cols-2">
            <div><Label>기업</Label><NativeSelect value={cfg.company} onChange={(e) => setCfg({ ...cfg, company: e.target.value })}><option value="">공통 질문</option>{COMPANIES.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</NativeSelect></div>
            <div><Label>면접 유형</Label><NativeSelect value={cfg.type} onChange={(e) => setCfg({ ...cfg, type: e.target.value as InterviewType })}>{["혼합", "인성", "직무", "경력", "기업 분석", "압박", "상황", "임원", "영어"].map((t) => <option key={t}>{t}</option>)}</NativeSelect></div>
            <div><Label>면접관</Label><NativeSelect value={cfg.interviewer} onChange={(e) => setCfg({ ...cfg, interviewer: e.target.value as Interviewer })}>{["인사팀 담당자", "실무 담당자", "20년 차 팀장", "사업부장", "임원", "CEO"].map((t) => <option key={t}>{t}</option>)}</NativeSelect></div>
            <div><Label>난이도</Label><NativeSelect value={cfg.difficulty} onChange={(e) => setCfg({ ...cfg, difficulty: e.target.value as typeof cfg.difficulty })}><option>쉬움</option><option>보통</option><option>어려움</option></NativeSelect></div>
            <div><Label>질문 개수</Label><NativeSelect value={cfg.count} onChange={(e) => setCfg({ ...cfg, count: Number(e.target.value) })}>{[3, 4, 5, 7, 10].map((n) => <option key={n} value={n}>{n}개</option>)}</NativeSelect></div>
            <div className="flex items-end"><Button className="w-full" onClick={start}><Play />면접 시작</Button></div>
          </Card>
          <Card className="p-5"><div className="text-[14px] font-semibold">최근 연습</div><ul className="mt-2 divide-y divide-border">{d.practice.slice(0, 5).map((p) => <li key={p.id} className="flex items-center justify-between py-2 text-[13px]"><span>{p.type} · {p.interviewer}</span><span className="num font-semibold">{p.total}점</span></li>)}{!d.practice.length && <li className="py-2 text-[13px] text-muted">아직 기록이 없어요.</li>}</ul></Card>
        </div>
      )}
      {phase === "live" && qs[i] && (
        <div className="mx-auto max-w-[820px]">
          <div className="mb-3 flex items-center gap-3 text-[13px] text-muted"><span className="num">질문 {i + 1} / {qs.length}</span><Progress value={((i + (follow ? 0.5 : 0)) / qs.length) * 100} className="flex-1" /><span className={cn("num inline-flex items-center gap-1 font-semibold", secs > 120 ? "text-error" : "text-fg")}><Timer className="size-4" />{mm}</span></div>
          <Card className="p-6">
            <div className="flex items-start gap-4"><Sig size={52} mood={follow ? "thinking" : "calm"} /><div className="flex-1"><div className="flex items-center gap-2 text-[12px] text-muted"><Badge size="sm">{qs[i].type}</Badge>{(qs[i] as Partial<TailoredQuestion>).source && <Badge size="sm" tone="primary">{(qs[i] as TailoredQuestion).source}</Badge>}{cfg.interviewer}{follow && <Badge tone="warning" size="sm">꼬리 질문</Badge>}</div><div className="mt-2 text-[19px] leading-snug font-semibold">{follow ?? qs[i].question}</div></div></div>
            <Textarea rows={7} value={answer} onChange={(e) => setAnswer(e.target.value)} className="mt-5 text-[15px]" placeholder="답변을 입력하세요. 결론 → 근거(수치) → 배운 점 순서를 추천해요." aria-label="답변" />
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Button variant="secondary" size="sm" onClick={toggleMic} disabled={!speechOk} title={speechOk ? "" : "이 브라우저에서는 음성 인식을 지원하지 않아요"}>{rec ? <><MicOff />녹음 중지</> : <><Mic />마이크 입력{!speechOk && " (미지원)"}</>}</Button>
              <Button variant="ghost" size="sm" onClick={() => setPaused(!paused)}>{paused ? <><Play />재개</> : <><Pause />일시정지</>}</Button>
              <div className="ml-auto flex gap-2"><Button variant="secondary" size="sm" onClick={finish}><Square />답변 종료</Button><Button size="sm" onClick={submit}><Send />{i + 1 >= qs.length && (follow || cfg.difficulty === "쉬움") ? "제출하고 결과 보기" : "답변 제출"}</Button></div>
            </div>
            {rec && <div className="mt-2 flex items-center gap-2 text-[12px] text-error"><span className="size-2 animate-pulse rounded-full bg-error" />음성을 인식하고 있어요 (브라우저 내 처리)</div>}
          </Card>
        </div>
      )}
      {phase === "report" && (
        <div className="mx-auto max-w-[900px] space-y-4">
          <Card className="flex flex-col items-center gap-5 p-8 text-center md:flex-row md:text-left"><Sig size={72} mood={total >= 70 ? "cheer" : "happy"} /><div className="flex-1"><div className="text-[13px] text-muted">면접 결과 리포트 · {fmtDateTime(new Date())}</div><div className="mt-1 text-[22px] font-bold">{total >= 75 ? "실전에 가까운 답변이에요!" : total >= 55 ? "구조는 좋아요. 근거를 더 단단히." : "결론부터 말하는 연습이 필요해요."}</div><p className="mt-1 text-[13px] text-fg-2">점수는 수치 근거·구조·질문 의도 키워드·분량을 기준으로 계산한 연습용 지표예요. 실제 합격 여부와 무관해요.</p></div><div className="num text-[48px] font-bold tracking-tight text-primary">{total}<span className="text-[18px] text-muted">점</span></div></Card>
          {items.map((it, k) => (
            <Card key={k} className="p-5"><div className="flex items-start justify-between gap-3"><div className="text-[15px] font-semibold">Q{k + 1}. {it.q}</div><Badge tone={it.score >= 70 ? "success" : it.score >= 50 ? "warning" : "error"}>{it.score}점</Badge></div><p className="mt-2 rounded-[10px] bg-surface-2 p-3 text-[13px] whitespace-pre-wrap text-fg-2">{it.a}</p><ul className="mt-3 space-y-1 text-[13px]">{it.feedback.map((f) => <li key={f}>• {f}</li>)}</ul><div className="mt-2 text-[11px] text-muted">답변 시간 {it.secs}초</div></Card>
          ))}
          {!items.length && <Callout tone="info">답변한 질문이 없어요.</Callout>}
          <div className="flex justify-center gap-2"><Button variant="secondary" onClick={() => setPhase("setup")}><RotateCcw />새 면접</Button><Button onClick={start}>같은 조건으로 다시</Button></div>
        </div>
      )}
    </div>
  );
}
