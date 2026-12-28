"use client";
/**
 * 자기소개서 작성: 공고(회사) 하나에 자기소개서 하나, 그 안에 문항 여러 개.
 * - 왼쪽: 공고·공통 설정(회사, 직무, 문체) + 문항 목록
 * - 오른쪽: 고른 문항의 답변. 문항을 읽고 알맞은 구조로 초안을 쓰고(소제목은 문항마다 켜고 끔), 데이터에 없는 내용은 짧게 물어본다
 * - 문항은 바로 저장된다(문항 하나 = coverLetters 한 줄, 같은 회사 문항끼리 한 자기소개서)
 */
import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AlertTriangle, Check, ClipboardCopy, FolderOpen, ListPlus, Plus, Search, Sparkles, Trash2, Wand2, X } from "lucide-react";
import { useData, useUserData, type UserData } from "@/stores/data";
import { Badge, Callout, Card, Input, Label, NativeSelect, PageHeader, Textarea, Segmented } from "@/components/ui/primitives";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/overlay";
import { COMPANIES } from "@/mocks/companies";
import { JOBS } from "@/mocks/jobs";
import { ROLES } from "@/mocks/roles";
import { matchJob, parseJD } from "@/features/analysis";
import { compLabel } from "@/mocks/competencies";
import { latestVersion } from "@/features/agent/engine";
import { changeTone, draftAnswer, fitLength, lengthOf, reviewCoverLetter, setParagraphHeadlines, type Basis, type DraftCompany, type Tone } from "@/features/cover-letter";
import { QUESTION_KINDS, blanksIn, classifyQuestion, crossOverlaps, guessRoleKey, projectIdsOf, type QuestionKind } from "@/features/cover-letter-questions";
import { ComboInput, type ComboOption } from "@/components/studio/combo-input";
import { CoverPostingBar } from "@/components/studio/cover-posting-bar";
import { NO_TARGET, sheetTargets } from "@/features/career-sheet";
import type { Company, Project, RoleKey } from "@/types";
import { charCount, cn, uid } from "@/lib/utils";
import { toast } from "sonner";
import { ProjectPicker } from "@/components/studio/project-picker";
import { QuestionPaste, type NewQuestion } from "@/components/studio/question-paste";
import { postingOf, siteAi, siteAiError, type CoverAi, type PicksAi } from "@/features/site-ai/client";
import { useSiteAi } from "@/features/site-ai/use-site-ai";
import { AiStatus } from "@/components/ai/ai-status";
import { careerDocs, projectDocs } from "@/features/rag/docs";
import { splitParagraphs } from "@/features/headlines";
import { JourneyBar, useJourney } from "@/components/journey/journey";
import { MyPostingBar, useMyPosting } from "@/components/journey/my-posting";

type Item = UserData["coverLetters"][number];

function JourneyTop() {
  const j = useJourney();
  const my = useMyPosting();
  return j ? <JourneyBar j={j} current="docs" /> : my ? <MyPostingBar my={my} current="cover" /> : null;
}

export default function CoverLetterPage() {
  return <React.Suspense><CoverLetterRoute /></React.Suspense>;
}

/** 다른 문서·공고 주소로 들어오거나 데모 사용자를 바꾸면 앞 화면의 입력이 남지 않게 새로 연다 */
function CoverLetterRoute() {
  const sp = useSearchParams();
  const { d } = useUserData();
  const id = sp.get("id");
  if (id && !d.coverLetters.some((c) => c.id === id)) return (
    <PageHeader title="문서를 찾을 수 없어요" desc="지웠거나 다른 사용자의 문서예요." actions={<Link href="/studio/documents" className={buttonVariants({ size: "sm" })}>문서 보관함</Link>} />
  );
  return <Inner key={`${d.userId}:${sp.toString()}`} />;
}

/** 공고 버전이 없는 직무(직접 입력)는 직무 유형의 기본 자격요건으로 경험을 맞춰 본다 */
const roleVersion = (k: RoleKey) => ({
  required: ROLES[k].required.map((r, i) => ({ id: `${k}-r${i}`, text: r.text, competencies: r.c })),
  preferred: ROLES[k].preferred.map((r, i) => ({ id: `${k}-p${i}`, text: r.text, competencies: r.c })),
});

/** 문항 칸에 회색으로 보이는 예시. 저장하지 않는다 */
const EXAMPLE_QUESTION = "지원하게 된 동기에 대하여 서술해 주십시오.";
/** 아직 아무것도 적지 않은 첫 문항. 무언가 적는 순간 진짜 문항이 된다 */
const BLANK = "new";
const kindOf = (it: Item): QuestionKind => (it.kind as QuestionKind) || classifyQuestion(it.question.trim() || EXAMPLE_QUESTION);
/** 소제목은 문항마다 켜고 끈다. 따로 정하지 않았으면 지금 답변에 소제목이 있는지로 본다 */
const headlinesOn = (it: Item) => it.headlines ?? splitParagraphs(it.text).some((p) => p.headline);
const newSeed = () => Date.now() % 1000;
const TONES: Tone[] = ["기본", "진정성 있는", "논리적인", "열정적인", "간결한"];

function Inner() {
  const sp = useSearchParams();
  const { d, mine } = useUserData();
  const update = useData((s) => s.update);
  const opened = d.coverLetters.find((c) => c.id === sp.get("id"));
  // 회사·직무: 목록에서 고르거나 직접 입력. 기업 분석 목록에 없는 회사는 companyId가 'custom:회사명'
  const askedJob = JOBS.find((j) => j.id === sp.get("job"));
  const my = useMyPosting(); // 직접 넣은 공고로 이어 왔을 때(?record=)
  /** 로그인한 사람이 그냥 열면 마지막으로 쓰던 회사부터. 처음이면 비워 두고 시작한다 */
  const latest = mine ? [...d.coverLetters].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0] : undefined;
  const startId = opened?.companyId ?? askedJob?.companyId ?? my?.companyId ?? sp.get("company") ?? (mine ? latest?.companyId ?? "" : "lg");
  const [companyName, setCompanyName] = React.useState(opened?.companyName ?? COMPANIES.find((c) => c.id === startId)?.name ?? (startId.startsWith("custom:") ? startId.slice(7) : mine ? "" : "LG전자"));
  const coName = companyName.trim();
  const company = COMPANIES.find((c) => c.name === coName);
  const companyId = company ? company.id : `custom:${coName}`;
  const jobsOf = company && !mine ? JOBS.filter((j) => j.companyId === company.id) : [];
  const history = (d.jobHistory ?? []).filter((r) => r.companyName === coName);
  const [jobTitle, setJobTitle] = React.useState(opened?.jobTitle ?? my?.record.title ?? JOBS.find((j) => j.id === (opened?.jobId ?? sp.get("job")))?.title ?? jobsOf[0]?.title ?? (latest?.companyId === startId ? latest.jobTitle : undefined) ?? "");
  const job = jobsOf.find((j) => j.title === jobTitle.trim());
  const rec = history.find((r) => r.title === jobTitle.trim());
  const [roleOverride, setRoleOverride] = React.useState<RoleKey | null>(opened?.roleKey ?? null);
  // 공고(JD)를 직접 붙여넣으면 그 공고의 자격요건으로 경험을 맞추고, 직무 유형도 공고에서 정한다
  const [jdText, setJdText] = React.useState(opened?.jdText ?? my?.record.text ?? d.coverLetters.find((c) => c.companyId === startId && c.jdText)?.jdText ?? "");
  const jd = jdText.trim() ? parseJD(jdText) : null;
  const roleKey: RoleKey = job?.roleKey ?? rec?.roleKey ?? roleOverride ?? jd?.roleKey ?? guessRoleKey(jobTitle);
  const [need, setNeed] = React.useState(opened?.need ?? "");
  const jdNeed = jd?.detected.length ? jd.detected.slice(0, 2).map((c) => compLabel(c.key)).join("·") : undefined;
  const draftCompany: Company | DraftCompany = company ?? { name: coName || "지원 회사", known: false, themes: [], products: [], need: need.trim() || jdNeed };
  const title = jobTitle.trim() || ROLES[roleKey].name;
  const companyOptions: ComboOption[] = [
    ...COMPANIES.map((c) => ({ value: c.id, label: c.name, hint: "기업 분석" })),
    ...[...new Set([...(d.jobHistory ?? []).map((r) => r.companyName), ...d.coverLetters.map((c) => c.companyName ?? "")])].filter((n) => n && !COMPANIES.some((c) => c.name === n)).map((n) => ({ value: `custom:${n}`, label: n, hint: "직접 입력" })),
  ];
  const jobOptions: ComboOption[] = [
    ...jobsOf.map((j) => ({ value: j.id, label: j.title, hint: "공고" })),
    ...history.filter((r) => !jobsOf.some((j) => j.title === r.title)).map((r) => ({ value: r.id, label: r.title, hint: "분석한 공고" })),
  ];
  const [tone, setTone] = React.useState<Tone>("기본");

  const items = d.coverLetters
    .filter((c) => c.companyId === companyId)
    .map((c, i) => ({ c, i }))
    .sort((a, b) => (a.c.order ?? a.i) - (b.c.order ?? b.i))
    .map((x) => x.c);
  const [selId, setSelId] = React.useState<string | null>(opened?.id ?? null);
  /** 빈 문항에 적기 시작해서 만든 문항. 적는 도중에 칸이 새로 그려지지 않게 기억한다 */
  const [born, setBorn] = React.useState<string | null>(null);
  const make = (q: NewQuestion, order: number, id = uid("cl")): Item => ({ id, companyId, companyName: coName, jobId: job?.id, jobTitle: title, roleKey, need: need.trim() || undefined, jdText: jdText.trim() || undefined, question: q.question, limit: q.limit, basis: "withSpace", text: "", order, updatedAt: "" });
  const cur = items.find((i) => i.id === selId) ?? items[0] ?? make({ question: "", limit: 800 }, 0, BLANK);
  const curIndex = Math.max(0, items.indexOf(cur));

  const [pasteOpen, setPasteOpen] = React.useState(false);
  const [busyId, setBusyId] = React.useState<string | null>(null);
  /** AI 초안에서 내 자료로 확인하지 못한 표현 */
  const [doubt, setDoubt] = React.useState<{ id: string; text: string; phrases: string[] } | null>(null);
  const [review, setReview] = React.useState<{ id: string; r: ReturnType<typeof reviewCoverLetter> } | null>(null);
  /** 회사를 적기 전에 쓴 문항은 회사를 정하면 따라간다. 이름을 한 글자씩 적는 동안에도 놓치지 않는다 */
  const nameless = React.useRef<string[]>([]);
  /** 이번에 적은 문항. 아직 답을 쓰지 않았으면 공고를 고를 때 따라간다 */
  const justAdded = React.useRef<string[]>([]);
  const changeCompany = (name: string) => {
    if (companyId === "custom:") nameless.current = items.map((x) => x.id);
    const ids = nameless.current, to = name.trim(), next = COMPANIES.find((c) => c.name === to)?.id ?? `custom:${to}`;
    if (ids.length) update((dd) => ({ coverLetters: dd.coverLetters.map((c) => (ids.includes(c.id) ? { ...c, companyId: next, companyName: to } : c)) }));
    setCompanyName(name);
    setSelId(ids[0] ?? null);
    setReview(null);
  };
  const pickCompany = (name: string) => {
    changeCompany(name);
    nameless.current = [];
    const known = COMPANIES.find((c) => c.name === name);
    const firstJob = known && !mine ? JOBS.find((j) => j.companyId === known.id)?.title : (d.jobHistory ?? []).find((r) => r.companyName === name)?.title;
    setJobTitle(firstJob ?? "");
    setRoleOverride(null);
  };

  /* ── 어느 공고에 낼지 (맨 위) ── */
  const targets = React.useMemo(() => sheetTargets(d).filter((t) => t.group === "내 공고"), [d]);
  const usedRecord = jd && (d.jobHistory ?? []).find((r) => r.text?.trim() === jdText.trim());
  const targetKey = usedRecord ? `record:${usedRecord.id}` : job ? `job:${job.id}` : NO_TARGET;
  const pickPosting = (key: string) => {
    if (key === NO_TARGET) { setJdText(""); setRoleOverride(null); if (job) setJobTitle(""); return; }
    const now = useData.getState(), record = now.byUser[now.currentUserId].jobHistory?.find((r) => key === `record:${r.id}`); // 방금 넣은 공고일 수 있어 지금 값을 읽는다
    const sample = JOBS.find((j) => key === `job:${j.id}`), name = record?.companyName ?? COMPANIES.find((c) => c.id === sample?.companyId)?.name;
    if (!record && !sample) return;
    nameless.current = items.filter((x) => justAdded.current.includes(x.id) && !x.text.trim()).map((x) => x.id);
    changeCompany(name || companyName);
    nameless.current = [];
    setJobTitle(record?.title ?? sample!.title);
    setRoleOverride(record?.roleKey ?? sample!.roleKey);
    setJdText(record?.text ?? "");
    toast.success("이 공고에 맞춰 쓸게요.", { description: "맞는 경험을 골라 추천해요." });
  };

  const m = matchJob({ jobId: job?.id ?? "custom", userId: d.userId, roleKey, version: jd ? { required: jd.required, preferred: jd.preferred } : (job && latestVersion(d, job.id)) || roleVersion(roleKey), projects: d.projects, profile: d.profile });
  const keywords = ROLES[roleKey].keywords.slice(0, 5);
  const projectName = (id: string) => d.projects.find((p) => p.id === id)?.name;

  /* ── 저장 ── */
  const now = () => new Date().toISOString();
  const patch = (id: string, p: Partial<Item>) => {
    if (id !== BLANK) { update((dd) => ({ coverLetters: dd.coverLetters.map((c) => (c.id === id ? { ...c, ...p, updatedAt: now() } : c)) })); return; }
    const first = { ...make({ question: "", limit: 800 }, 0), ...p, updatedAt: now() };
    update((dd) => ({ coverLetters: [...dd.coverLetters, first] }));
    justAdded.current.push(first.id);
    setBorn(first.id);
    setSelId(first.id);
  };
  const addItems = (qs: NewQuestion[]) => {
    const base = items.length, empty = items.filter((x) => !x.question.trim() && !x.text.trim()).map((x) => x.id); // 글자 수만 바꿔 둔 빈 문항은 치운다
    const fresh = qs.map((q, k) => ({ ...make(q, base + k), updatedAt: now() }));
    update((dd) => ({ coverLetters: [...dd.coverLetters.filter((x) => !empty.includes(x.id)), ...fresh] }));
    justAdded.current.push(...fresh.map((x) => x.id));
    setSelId(fresh[0].id);
    setPasteOpen(false);
    toast.success(`문항 ${qs.length}개를 추가했어요.`, { description: "문항을 하나씩 골라 초안을 만들어 보세요." });
  };
  const removeItem = (id: string) => {
    if (!window.confirm("이 문항과 답변을 지울까요?")) return;
    update((dd) => ({ coverLetters: dd.coverLetters.filter((c) => c.id !== id) }));
    setSelId(null);
    toast("문항을 지웠어요.");
  };

  /* ── 문항 하나의 초안 ── */
  const usedElsewhere = (it: Item) => items.filter((o) => o.id !== it.id).flatMap((o) => projectIdsOf(o));
  // 공고: 붙여 넣은 공고 → 고른 공고 → 직무 유형의 일반 요건 순서로 쓴다
  const jobVersion = job && latestVersion(d, job.id);
  const posting = postingOf({
    companyName: draftCompany.name, title, companyId: company?.id, text: jd ? jdText : need.trim() ? `공고에서 강조한 역량: ${need.trim()}` : undefined,
    version: jd ?? jobVersion ?? { ...roleVersion(roleKey), responsibilities: ROLES[roleKey].responsibilities.map((r) => r.text) },
  });
  const applied = d.projects.filter((p) => !p.archived);
  const asksProject = QUESTION_KINDS[kindOf(cur)].usesProject && cur.question.trim().length > 1 && applied.length > 0;
  // 문항에 맞는 프로젝트는 AI가 고른다. 문항이나 회사를 입력하는 동안에는 멈출 때까지 기다린다
  const picks = useSiteAi<PicksAi>("picks", asksProject ? { posting, question: cur.question.slice(0, 1000), documents: projectDocs(applied.slice(0, 35)), used: usedElsewhere(cur).slice(0, 40) } : null, 1200);
  const recommendFor = (it: Item): { project: Project; reason: string }[] => (it.id === cur.id && picks.data
    ? picks.data.picks.flatMap((x) => { const project = applied.find((p) => p.id === x.id); return project ? [{ project, reason: x.reason }] : []; })
    : m.topProjects.filter((t) => !usedElsewhere(it).includes(t.project.id)).slice(0, 3));
  /** 직접 고르지 않았을 때 AI가 쓸 프로젝트 2개: 다른 문항에 안 쓴 것 먼저, 모자라면 공고와 잘 맞는 순서로 */
  const autoFor = (it: Item) => [...new Set([...recommendFor(it), ...m.topProjects].map((t) => t.project.id))].slice(0, 2);
  const gen = async () => {
    if (!cur.question.trim()) return;
    const it = cur;
    const kind = kindOf(it);
    const usesProject = QUESTION_KINDS[kind].usesProject;
    // 고른 프로젝트 중 이 공고와 더 잘 맞는 것부터 쓰고(고른 순서와 상관없이), 모자라면 AI 추천으로 채운다
    const rank = (id: string) => { const r = m.topProjects.findIndex((t) => t.project.id === id); return r < 0 ? 99 : r; };
    const auto = it.autoPicked || !projectIdsOf(it).length;
    const chosen = auto ? autoFor(it) : [...projectIdsOf(it)].sort((a, b) => rank(a) - rank(b));
    const pid = usesProject ? chosen[0] : undefined;
    const p = d.projects.find((x) => x.id === pid);
    const p2id = usesProject ? chosen[1] : undefined;
    const p2 = d.projects.find((x) => x.id === p2id);
    const basis = it.basis ?? "withSpace";
    setBusyId(it.id);
    setDoubt(null);
    let written: CoverAi | null = null;
    let why = "지금은 AI가 꺼져 있어요.";
    try {
      written = await siteAi<CoverAi>("cover", {
        posting, question: it.question.slice(0, 1000), guide: QUESTION_KINDS[kind].hint, limit: Math.min(5000, Math.max(100, it.limit)), count_spaces: basis === "withSpace",
        tone, headlines: headlinesOn(it), emphasis: it.emphasis ?? "", documents: careerDocs([p, p2].filter((x): x is Project => !!x), d.profile),
        notes: QUESTION_KINDS[kind].asks.map((a) => ({ label: a.label, value: (it.notes?.[a.key] ?? "").slice(0, 1000) })),
      });
    } catch (error) { why = siteAiError(error); }
    // AI를 못 쓰면 규칙으로 만든 기본 초안
    const text = written ? fitLength(written.answer, it.limit, basis) : draftAnswer({ kind, company: draftCompany, jobTitle: title, question: it.question, limit: it.limit, basis, emphasis: it.emphasis ?? "", project: p, project2: p2, profile: d.profile, roleKey, tone, headlines: headlinesOn(it), seed: newSeed(), notes: it.notes });
    patch(it.id, { text, projectId: pid, ...(usesProject && auto ? { projectIds: written ? chosen : chosen.filter((id) => text.includes(projectName(id) ?? "\u0000")), autoPicked: true } : {}), jobId: job?.id, postingVersion: job && !jd ? jobVersion?.version : undefined, jobTitle: title, roleKey, companyName: coName, need: need.trim() || undefined, jdText: jdText.trim() || undefined });
    setBusyId(null);
    setReview(null);
    const phrases = written ? [...new Set([...written.unverified, ...written.unsupported])].filter((x) => text.includes(x)) : [];
    if (phrases.length) setDoubt({ id: it.id, text, phrases });
    const blanks = blanksIn(text).length;
    const pct = Math.round((lengthOf(text, it.basis) / it.limit) * 100);
    const desc = blanks ? `채울 빈칸이 ${blanks}개 있어요. 위 질문에 답하고 다시 만들면 채워져요.` : `${it.limit.toLocaleString()}자 중 ${pct}%를 채웠어요.`;
    if (written) toast.success("AI가 초안을 썼어요.", { description: desc });
    else toast.warning("기본 문장으로 초안을 만들었어요.", { description: `${why} 잠시 뒤 다시 작성해 보세요.` });
  };

  return (
    <div>
      <JourneyTop />
      <PageHeader title="자기소개서 작성" desc="문항을 적으면 종류에 맞는 구조로, 글자 수에 맞는 초안을 만들어요. 쓴 내용은 바로 저장돼요." />
      <CoverPostingBar label={jd || job ? [coName, title].filter(Boolean).join(" · ") : undefined} note={jd?.required.length ? `필수 요건 ${jd.required.length}개${jd.preferred.length ? ` · 우대 ${jd.preferred.length}개` : ""}를 읽었어요.` : undefined}
        targets={targets} target={targets.find((t) => t.key === targetKey)} total={items.filter((i) => i.question.trim()).length} written={items.filter((i) => i.question.trim() && i.text.trim()).length} disabled={!!busyId} onPick={pickPosting} onPaste={() => setPasteOpen(true)} />
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[360px_minmax(0,1fr)]">
        <div className="space-y-4">
          <Card className="space-y-4 p-5">
            <div onBlur={() => { nameless.current = []; }}><Label htmlFor="cl-company">기업명</Label><ComboInput id="cl-company" value={companyName} onChange={(t) => { changeCompany(t); if (JOBS.some((j) => j.title === jobTitle.trim() && COMPANIES.find((c) => c.id === j.companyId)?.name !== t.trim())) setJobTitle(""); }} onPick={(o) => pickCompany(o.label)} options={companyOptions} placeholder="회사 이름을 고르거나 입력" /></div>
            <div><Label htmlFor="cl-job">직무</Label><ComboInput id="cl-job" value={jobTitle} onChange={(t) => { setJobTitle(t); setRoleOverride(null); }} onPick={(o) => { setJobTitle(o.label); setRoleOverride(null); }} options={jobOptions} placeholder="직무 이름을 고르거나 입력" /></div>
            {coName && !company && !jd && (
              <div className="rounded-[10px] bg-surface-2 p-3">
                <p className="text-[12px] leading-relaxed text-muted">기업 분석에 없는 회사예요. 회사에 대한 사실은 지어내지 않고, 아래에 적은 내용만 반영해요.</p>
                <Label htmlFor="cl-need" className="mt-2">공고에서 강조한 역량 <span className="font-normal text-muted">(선택)</span></Label>
                <Input id="cl-need" value={need} onChange={(e) => setNeed(e.target.value)} placeholder="예: 파트너십 협상·데이터 분석" />
              </div>
            )}
            {jobTitle.trim() && !job && !rec && !jd && (
              <div><Label htmlFor="cl-role">직무 유형</Label><NativeSelect id="cl-role" value={roleKey} onChange={(e) => setRoleOverride(e.target.value as RoleKey)}>{Object.values(ROLES).map((r) => <option key={r.key} value={r.key}>{r.name}</option>)}</NativeSelect><p className="mt-1 text-[12px] text-muted">직무 이름으로 짐작했어요. 경험 추천과 점검 키워드에 써요.</p></div>
            )}
            <div><Label htmlFor="cl-tone">문체</Label><NativeSelect id="cl-tone" value={tone} onChange={(e) => { const t = e.target.value as Tone; setTone(t); if (cur?.text && t !== "기본") { patch(cur.id, { text: fitLength(changeTone(cur.text, t), cur.limit, cur.basis) }); toast(`'${t}' 문체로 바꿨어요.`); } }}>{TONES.map((t) => <option key={t}>{t}</option>)}</NativeSelect>
              {tone === "기본" && <p className="mt-1 text-[12px] text-muted">꾸밈 없이 사실 위주로 써요.</p>}
            </div>
          </Card>

          <Card className="p-0">
            <div className="flex items-center justify-between border-b border-border px-5 py-3">
              <div className="text-[14px] font-semibold">문항 {items.length}개 <span className="font-normal text-muted">· 작성 {items.filter((i) => i.text.trim()).length}개</span></div>
              {items.length > 0 && <Button size="xs" variant="ghost" onClick={() => setPasteOpen(true)}><ListPlus />문항 추가</Button>}
            </div>
            {items.length === 0 ? (
              <p className="px-5 py-4 text-[13px] text-muted">아직 문항이 없어요. 문항 칸에 적으면 여기에 모여요.</p>
            ) : (
              <ol className="divide-y divide-border">
                {items.map((it, n) => {
                  const kind = kindOf(it);
                  const len = lengthOf(it.text, it.basis);
                  const blanks = blanksIn(it.text).length;
                  const overlap = crossOverlaps(it, items, projectName).length > 0;
                  return (
                    <li key={it.id}>
                      <button type="button" onClick={() => { setSelId(it.id); setReview(null); }} aria-current={it.id === cur?.id} className={cn("flex w-full items-start gap-2.5 px-5 py-3 text-left transition", it.id === cur?.id ? "bg-primary-surface/60" : "hover:bg-surface-2/60")}>
                        <span className={cn("num mt-0.5 grid size-5 shrink-0 place-items-center rounded-full text-[11px] font-semibold", it.text.trim() ? "bg-primary text-primary-fg" : "bg-surface-2 text-muted")}>{it.text.trim() ? <Check className="size-3" /> : n + 1}</span>
                        <span className="min-w-0 flex-1">
                          <span className={cn("line-clamp-2 text-[13px] leading-snug font-medium", !it.question.trim() && "text-muted")}>{it.question.trim() || "아직 문항을 적지 않았어요"}</span>
                          <span className="mt-1 flex flex-wrap items-center gap-1">
                            <Badge size="sm" tone="outline">{QUESTION_KINDS[kind].label}</Badge>
                            {!it.text.trim() ? <span className="text-[11px] text-muted">작성 전 · {it.limit.toLocaleString()}자</span>
                              : <span className={cn("num text-[11px]", len > it.limit ? "font-semibold text-error" : "text-muted")}>{len.toLocaleString()}/{it.limit.toLocaleString()}자</span>}
                            {blanks > 0 && <Badge size="sm" tone="warning">빈칸 {blanks}</Badge>}
                            {overlap && <Badge size="sm" tone="info">겹침</Badge>}
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ol>
            )}
          </Card>
        </div>

        <Editor key={cur.id === born ? BLANK : cur.id} it={cur} n={curIndex + 1} items={items} busy={busyId === cur.id} onGen={gen} picks={picks} doubt={doubt?.id === cur.id && doubt.text === cur.text ? doubt.phrases : []} patch={(p) => patch(cur.id, p)} onRemove={cur.id === BLANK ? undefined : () => removeItem(cur.id)}
            recommended={recommendFor(cur)} autoIds={autoFor(cur)} projects={d.projects.filter((p) => !p.archived)} projectName={projectName}
            valueKeywords={d.valuesUseInApplications ? d.valueKeywords : []}
            review={review?.id === cur.id ? review.r : null} onReview={() => setReview({ id: cur.id, r: reviewCoverLetter(cur.text, keywords) })}
            onSelect={setSelId} />
      </div>

      <Dialog open={pasteOpen} onOpenChange={setPasteOpen}>
        <DialogContent title="문항 추가" desc="받은 문항을 붙여넣으면 나눠서 보여 드려요. 하나만 넣어도 돼요." size="lg">
          <div className="p-6"><QuestionPaste onAdd={addItems} autoFocus /></div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/* ── 오른쪽: 문항 하나 ── */
function Editor({ picks, doubt, valueKeywords, it, n, items, busy, onGen, patch, onRemove, recommended, autoIds, projects, projectName, review, onReview, onSelect }: {
  picks: ReturnType<typeof useSiteAi<PicksAi>>; doubt: string[];
  valueKeywords: string[]; it: Item; n: number; items: Item[]; busy: boolean; onGen: () => void; patch: (p: Partial<Item>) => void; onRemove?: () => void;
  recommended: { project: Project; reason: string }[]; autoIds: string[]; projects: UserData["projects"]; projectName: (id: string) => string | undefined;
  review: ReturnType<typeof reviewCoverLetter> | null; onReview: () => void; onSelect: (id: string) => void;
}) {
  const kind = kindOf(it);
  const meta = QUESTION_KINDS[kind];
  const basis: Basis = it.basis ?? "withSpace";
  const cc = charCount(it.text);
  const count = basis === "withSpace" ? cc.withSpace : cc.withoutSpace;
  const over = count > it.limit;
  const blanks = blanksIn(it.text);
  const overlaps = crossOverlaps(it, items, projectName);
  const numOf = (id: string) => items.findIndex((x) => x.id === id) + 1;
  const notes = it.notes ?? {};
  const unanswered = meta.asks.filter((a) => !(notes[a.key] ?? "").trim()).length;
  const [pickerOpen, setPickerOpen] = React.useState(false);
  const withHeadlines = headlinesOn(it);
  // 직접 고르지 않았으면 AI가 쓸 2개를 미리 보여 준다. 여기서 하나라도 바꾸면 직접 고른 것이 된다
  const auto = !!it.autoPicked || !projectIdsOf(it).length;
  const ids = auto ? autoIds : projectIdsOf(it);
  const chosen = ids.map((id) => projects.find((p) => p.id === id)).filter((p): p is UserData["projects"][number] => !!p);
  const setIds = (next: string[]) => patch({ projectIds: next, projectId: next[0], autoPicked: false });
  const usedIn = (pid: string) => items.filter((o) => o.id !== it.id && projectIdsOf(o).includes(pid)).map((o) => items.indexOf(o) + 1);

  return (
    <div className="space-y-4">
      <Card className="space-y-4 p-5">
        <div className="flex items-start gap-3">
          <span className="num mt-1.5 grid size-6 shrink-0 place-items-center rounded-full bg-primary text-[12px] font-semibold text-primary-fg">{n}</span>
          <div className="min-w-0 flex-1">
            <Textarea rows={2} value={it.question} onChange={(e) => patch({ question: e.target.value })} placeholder={EXAMPLE_QUESTION} className="resize-none text-[15px] font-semibold leading-snug placeholder:font-normal" aria-label="문항" />
          </div>
          {onRemove && <Button size="icon-sm" variant="ghost" onClick={onRemove} aria-label="이 문항 지우기"><Trash2 /></Button>}
        </div>
        <div className="grid gap-3 sm:grid-cols-[120px_180px_1fr] sm:items-end">
          <div><Label htmlFor="cl-limit">글자 수</Label><Input id="cl-limit" type="number" value={it.limit} onChange={(e) => patch({ limit: Number(e.target.value) || 0 })} /></div>
          <div><Label>기준</Label><Segmented value={basis} onChange={(v) => patch({ basis: v })} options={[{ value: "withSpace", label: "공백 포함" }, { value: "withoutSpace", label: "공백 제외" }]} className="w-full [&>button]:flex-1 [&>button]:justify-center" /></div>
          <label className="flex h-11 cursor-pointer items-center gap-2 text-[14px] font-medium">
            <input type="checkbox" checked={withHeadlines} onChange={(e) => {
              const on = e.target.checked;
              patch({ headlines: on, ...(it.text.trim() ? { text: setParagraphHeadlines(it.text, on, { limit: it.limit, basis, seed: Date.now() % 1000 }) } : {}) });
              if (it.text.trim()) toast(on ? "문단마다 소제목을 넣었어요." : "소제목을 뺐어요.");
            }} className="size-4 accent-[var(--primary)]" />
            문단마다 소제목 넣기
          </label>
        </div>

        {meta.usesProject && (
          <div><Label>활용할 경험</Label>
            <div className="rounded-[10px] border border-border p-3">
              <div className="flex flex-wrap items-center gap-2">
                <div className="mr-auto text-[13px] text-muted">{!chosen.length ? "쓸 수 있는 프로젝트가 없어요" : auto && picks.loading ? "AI가 이 문항에 맞는 프로젝트를 고르고 있어요…" : auto ? <span className="inline-flex items-center gap-1.5">{picks.data && <Sparkles className="size-3.5 text-primary" />}{picks.data ? "AI가 고른" : "공고와 맞춰 고른"} 프로젝트 {chosen.length}개 · 마음에 안 들면 바꿔 주세요</span> : `고른 프로젝트 ${chosen.length}개 · 이 공고와 잘 맞는 것부터 써요`}</div>
                <Button size="sm" variant="secondary" onClick={() => setPickerOpen(true)} aria-haspopup="dialog"><FolderOpen />프로젝트 가져오기</Button>
              </div>
              {chosen.length > 0 && !(auto && picks.loading) && (
                <ol className="mt-2.5 space-y-1.5">
                  {chosen.map((p) => (
                    <li key={p.id} className="flex items-center gap-2.5 rounded-[8px] bg-surface-2/70 px-2.5 py-2">
                      {auto && picks.data ? <Sparkles className="size-4 shrink-0 text-primary" /> : <Check className="size-4 shrink-0 text-primary" />}
                      <span className="min-w-0 flex-1"><Link href={`/career/experience?open=${encodeURIComponent(p.id)}#project-archive`} className="block truncate text-[13px] font-semibold hover:text-primary hover:underline">{p.name}</Link><span className="block truncate text-[12px] text-muted">{p.org} · {p.quantitative.join(" / ") || p.outcome}</span></span>
                      <Button size="icon-sm" variant="ghost" onClick={() => setIds(ids.filter((x) => x !== p.id))} aria-label={`${p.name} 빼기`}><X /></Button>
                    </li>
                  ))}
                </ol>
              )}
              {chosen.length > 2 && <p className="mt-1.5 text-[12px] text-muted">초안 본문에는 이 중 공고와 가장 잘 맞는 2개까지 써요.</p>}
              {chosen.length === 2 && <p className="mt-1.5 text-[12px] text-muted">공고와 더 잘 맞는 경험을 중심으로 쓰고, 다른 하나는 글자 수가 남을 때 넣어요.</p>}
            </div>
            {picks.state.status === "off" && <AiStatus ai={picks} doing="" fallback="공고와 비슷한 낱말로 맞춰 골랐어요." className="mt-2" />}
            {recommended.length > 0 && !picks.loading && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {recommended.map((t, k) => { const on = ids.includes(t.project.id); return <button key={t.project.id} type="button" aria-pressed={on} onClick={() => setIds(on ? ids.filter((x) => x !== t.project.id) : [...ids, t.project.id])} className={cn("inline-flex max-w-full items-center gap-1.5 rounded-full border px-2.5 py-1 text-[12px]", on ? "border-primary bg-primary-surface" : "border-border hover:bg-surface-2")}>{on ? <Check className="size-3 text-primary" /> : <Plus className="size-3 text-primary" />}<span className="truncate">{t.project.name}</span><span className="text-muted">추천 {k + 1}</span></button>; })}
              </div>
            )}
            <p className="mt-1 text-[12px] text-muted">{picks.data ? "AI가 문항과 공고를 읽고 고른 경험이에요." : "이 공고와 비슷한 경험을 추천해요."} 다른 문항에 쓴 경험은 빼고 추천해요.</p>
            <ProjectPicker byAi={!!picks.data} open={pickerOpen} onOpenChange={setPickerOpen} projects={projects} recommended={picks.loading ? [] : recommended} selectedIds={ids} usedIn={usedIn} onApply={setIds} />
          </div>
        )}

        {meta.asks.length > 0 && (
          <div className="rounded-[12px] bg-surface-2 p-3.5">
            <div className="text-[13px] font-semibold">이 문항은 등록된 경험만으로 쓸 수 없어요</div>
            <p className="mt-0.5 text-[12px] text-muted">지어내지 않도록 짧게 적어 주세요. 비워 두면 초안에 〔빈칸〕으로 남겨요.</p>
            <div className="mt-3 space-y-2.5">
              {meta.asks.map((a) => (
                <div key={a.key}><Label htmlFor={`ask-${a.key}`}>{a.label}</Label><Input id={`ask-${a.key}`} value={notes[a.key] ?? ""} onChange={(e) => patch({ notes: { ...notes, [a.key]: e.target.value } })} placeholder={a.placeholder} /></div>
              ))}
            </div>
            {unanswered > 0 && <p className="mt-2 text-[12px] text-muted">질문 {meta.asks.length}개 중 {unanswered}개가 비어 있어요.</p>}
          </div>
        )}

        {/* 가치관 탐색에서 '지원서 작성에 활용'을 켰을 때만 보인다 */}
        {meta.usesProject && valueKeywords.length > 0 && (
          <div><Label>강조할 가치관 <span className="font-normal text-muted">(선택)</span></Label>
            <div className="flex flex-wrap gap-1.5">{valueKeywords.map((v) => { const on = it.emphasis === v; return <button key={v} type="button" aria-pressed={on} onClick={() => patch({ emphasis: on ? undefined : v })} className={cn("rounded-full border px-2.5 py-1 text-[12px]", on ? "border-primary bg-primary-surface" : "border-border hover:bg-surface-2")}>{v}</button>; })}</div>
          </div>
        )}

        <div className="flex flex-wrap justify-end gap-2">
          {busy && <span role="status" className="self-center text-[13px] text-muted">AI가 쓰고 있어요. 20초쯤 걸려요.</span>}
          {!it.question.trim() && <span className="self-center text-[13px] text-muted">위에 받은 문항을 적어 주세요.</span>}
          <Button onClick={onGen} loading={busy} disabled={busy || !it.question.trim() || (auto && picks.loading)}><Wand2 />{it.text.trim() ? "이 문항 다시 작성" : "이 문항 초안 만들기"}</Button>
        </div>
      </Card>

      <Card className="p-5">
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <div className="mr-auto text-[14px] font-semibold">답변</div>
          <span className={cn("num text-[13px] font-semibold", over ? "text-error" : "text-fg-2")}>{count.toLocaleString()} / {it.limit.toLocaleString()}자 <span className="font-normal text-muted">({basis === "withSpace" ? "공백 포함" : "공백 제외"} · 반대 기준 {(basis === "withSpace" ? cc.withoutSpace : cc.withSpace).toLocaleString()}자)</span></span>
          <Button size="xs" variant="ghost" disabled={!it.text} onClick={async () => { try { await navigator.clipboard.writeText(it.text); toast.success("복사했어요."); } catch { toast.error("복사 권한이 없어요."); } }}><ClipboardCopy />복사</Button>
        </div>
        <Textarea rows={14} readOnly={busy} value={it.text} onChange={(e) => patch({ text: e.target.value })} placeholder="초안을 만들거나, 이미 쓴 답변을 붙여넣어 고칠 수 있어요." className="text-[15px] leading-[1.8]" aria-label="자기소개서 본문" />
        {doubt.length > 0 && <Callout tone="warning" className="mt-3">내 자료에서 확인하지 못한 표현이 있어요: {doubt.map((x) => `‘${x}’`).join(", ")}. 사실이 아니면 고쳐 주세요.</Callout>}
        {over && <Callout tone="error" className="mt-3"><div className="flex flex-wrap items-center gap-2"><span className="mr-auto">지금 글이 글자 수를 {count - it.limit}자 넘어요.</span><Button size="xs" variant="secondary" onClick={() => patch({ text: fitLength(it.text, it.limit, basis) })}>뒤 문장부터 줄이기</Button></div></Callout>}
        {blanks.length > 0 && <Callout tone="warning" className="mt-3">채울 빈칸 {blanks.length}개: {blanks.join(", ")}. 위 질문에 답하고 &lsquo;다시 작성&rsquo;을 누르거나, 답변에서 직접 고쳐 주세요.</Callout>}
        {it.text.trim() && !over && blanks.length === 0 && count < it.limit * 0.85 && (
          <Callout tone="info" className="mt-3">글자 수의 {Math.round((count / it.limit) * 100)}%예요. 등록된 경험이 적어 더 채우지 못했어요. 경험을 더 등록하거나 직접 보태 주세요.</Callout>
        )}
        {overlaps.length > 0 && (
          <Callout tone="info" className="mt-3" title="다른 문항과 겹쳐요">
            <ul className="space-y-0.5">
              {overlaps.map((o) => (
                <li key={o.kind + o.value}>같은 {o.kind} &lsquo;{o.value}&rsquo; · {o.with.map((id) => <button key={id} type="button" onClick={() => onSelect(id)} className="mr-1 font-medium underline underline-offset-2">문항 {numOf(id)}</button>)}</li>
              ))}
            </ul>
            <p className="mt-1 text-[12px]">같은 회사에 내는 문항끼리는 다른 경험과 수치를 쓰는 게 좋아요.</p>
          </Callout>
        )}
        <div className="mt-4 flex justify-end border-t border-border pt-4">
          <Button variant="secondary" onClick={onReview} disabled={!it.text.trim()}><Search />논리·직무 관련성·과장 점검</Button>
        </div>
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
  );
}
