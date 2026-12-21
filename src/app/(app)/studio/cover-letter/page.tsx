"use client";
/**
 * 자기소개서 작성: 공고(회사) 하나에 자기소개서 하나, 그 안에 문항 여러 개.
 * - 왼쪽: 공고·공통 설정(회사, 직무, 문체) + 문항 목록
 * - 오른쪽: 고른 문항의 답변. 문항을 읽고 알맞은 구조로 초안을 쓰고(소제목은 문항마다 켜고 끔), 데이터에 없는 내용은 짧게 물어본다
 * - 문항은 바로 저장된다(문항 하나 = coverLetters 한 줄, 같은 회사 문항끼리 한 자기소개서)
 */
import * as React from "react";
import { useSearchParams } from "next/navigation";
import { AlertTriangle, Check, ClipboardCopy, CloudDownload, FileText, FolderOpen, Link2, Link2Off, ListPlus, Plus, Search, Trash2, Wand2, X } from "lucide-react";
import { useData, useUserData, type UserData } from "@/stores/data";
import { Badge, Callout, Card, Input, Label, NativeSelect, PageHeader, Textarea, Segmented } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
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
import { isUrlOnly } from "@/components/dashboard/analyze-input";
import { parseJobUrl, type ImportedJob } from "@/features/job-import/parse";
import type { Company, RoleKey } from "@/types";
import { charCount, cn, uid } from "@/lib/utils";
import { toast } from "sonner";
import { ProjectPicker } from "@/components/studio/project-picker";
import { QuestionPaste, type NewQuestion } from "@/components/studio/question-paste";
import { splitParagraphs } from "@/features/headlines";
import { JourneyBar, useJourney } from "@/components/journey/journey";

type Item = UserData["coverLetters"][number];

function JourneyTop() {
  const j = useJourney();
  return j ? <JourneyBar j={j} current="docs" /> : null;
}

export default function CoverLetterPage() {
  return <React.Suspense><Inner /></React.Suspense>;
}

/** 공고 버전이 없는 직무(직접 입력)는 직무 유형의 기본 자격요건으로 경험을 맞춰 본다 */
const roleVersion = (k: RoleKey) => ({
  required: ROLES[k].required.map((r, i) => ({ id: `${k}-r${i}`, text: r.text, competencies: r.c })),
  preferred: ROLES[k].preferred.map((r, i) => ({ id: `${k}-p${i}`, text: r.text, competencies: r.c })),
});

const kindOf = (it: Item): QuestionKind => (it.kind as QuestionKind) || classifyQuestion(it.question);
/** 소제목은 문항마다 켜고 끈다. 따로 정하지 않았으면 지금 답변에 소제목이 있는지로 본다 */
const headlinesOn = (it: Item) => it.headlines ?? splitParagraphs(it.text).some((p) => p.headline);
const TONES: Tone[] = ["기본", "진정성 있는", "논리적인", "열정적인", "간결한"];

function Inner() {
  const sp = useSearchParams();
  const { d } = useUserData();
  const update = useData((s) => s.update);
  const opened = d.coverLetters.find((c) => c.id === sp.get("id"));
  // 회사·직무: 목록에서 고르거나 직접 입력. 기업 분석 목록에 없는 회사는 companyId가 'custom:회사명'
  const startId = opened?.companyId ?? sp.get("company") ?? "lg";
  const [companyName, setCompanyName] = React.useState(opened?.companyName ?? COMPANIES.find((c) => c.id === startId)?.name ?? (startId.startsWith("custom:") ? startId.slice(7) : "LG전자"));
  const coName = companyName.trim();
  const company = COMPANIES.find((c) => c.name === coName);
  const companyId = company ? company.id : `custom:${coName}`;
  const jobsOf = company ? JOBS.filter((j) => j.companyId === company.id) : [];
  const history = (d.jobHistory ?? []).filter((r) => r.companyName === coName);
  const [jobTitle, setJobTitle] = React.useState(opened?.jobTitle ?? JOBS.find((j) => j.id === (opened?.jobId ?? sp.get("job")))?.title ?? jobsOf[0]?.title ?? "");
  const job = jobsOf.find((j) => j.title === jobTitle.trim());
  const rec = history.find((r) => r.title === jobTitle.trim());
  const [roleOverride, setRoleOverride] = React.useState<RoleKey | null>(opened?.roleKey ?? null);
  // 공고(JD)를 직접 붙여넣으면 그 공고의 자격요건으로 경험을 맞추고, 직무 유형도 공고에서 정한다
  const [jdText, setJdText] = React.useState(opened?.jdText ?? d.coverLetters.find((c) => c.companyId === startId && c.jdText)?.jdText ?? "");
  const jd = jdText.trim() ? parseJD(jdText) : null;
  const [jdOpen, setJdOpen] = React.useState(false);
  const roleKey: RoleKey = job?.roleKey ?? rec?.roleKey ?? roleOverride ?? jd?.roleKey ?? guessRoleKey(jobTitle);
  const [need, setNeed] = React.useState(opened?.need ?? "");
  const jdNeed = jd?.detected.length ? jd.detected.slice(0, 2).map((c) => compLabel(c.key)).join("·") : undefined;
  const draftCompany: Company | DraftCompany = company ?? { name: coName || "지원 회사", known: false, themes: [], products: [], need: need.trim() || jdNeed };
  const applyJd = (text: string) => {
    const pj = parseJD(text);
    if (pj.companyName) setCompanyName(pj.companyName);
    // '퍼포먼스 마케터 (경력 5년 이상)'처럼 괄호 속 조건은 직무 이름에서 뺀다 (본문 문장에 그대로 들어가므로)
    if (pj.title && pj.title !== "직접 입력한 채용공고") setJobTitle(pj.title.replace(/\s*[(\[（][^)\]）]*[)\]）]\s*/g, " ").trim() || pj.title);
    setRoleOverride(pj.roleKey);
    setJdText(text);
    setSelId(null);
    setReview(null);
    toast.success("공고를 반영했어요.", { description: `필수 요건 ${pj.required.length}개 · 우대 ${pj.preferred.length}개로 경험을 추천해요.` });
  };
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
  const cur = items.find((i) => i.id === selId) ?? items[0];
  const curIndex = cur ? items.indexOf(cur) : -1;

  const [pasteOpen, setPasteOpen] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [review, setReview] = React.useState<{ id: string; r: ReturnType<typeof reviewCoverLetter> } | null>(null);
  const pickCompany = (name: string) => {
    setCompanyName(name);
    const known = COMPANIES.find((c) => c.name === name);
    const firstJob = known ? JOBS.find((j) => j.companyId === known.id)?.title : (d.jobHistory ?? []).find((r) => r.companyName === name)?.title;
    setJobTitle(firstJob ?? "");
    setRoleOverride(null);
    setSelId(null);
    setReview(null);
  };

  const m = matchJob({ jobId: job?.id ?? "custom", userId: d.userId, roleKey, version: jd ? { required: jd.required, preferred: jd.preferred } : (job && latestVersion(d, job.id)) || roleVersion(roleKey), projects: d.projects, profile: d.profile });
  const keywords = ROLES[roleKey].keywords.slice(0, 5);
  const projectName = (id: string) => d.projects.find((p) => p.id === id)?.name;

  /* ── 저장 ── */
  const now = () => new Date().toISOString();
  const patch = (id: string, p: Partial<Item>) => update((dd) => ({ coverLetters: dd.coverLetters.map((c) => (c.id === id ? { ...c, ...p, updatedAt: now() } : c)) }));
  const addItems = (qs: NewQuestion[]) => {
    const base = items.length;
    const fresh: Item[] = qs.map((q, k) => ({ id: uid("cl"), companyId, companyName: coName, jobId: job?.id, jobTitle: title, roleKey, need: need.trim() || undefined, jdText: jdText.trim() || undefined, question: q.question, limit: q.limit, basis: "withSpace", text: "", order: base + k, updatedAt: now() }));
    update((dd) => ({ coverLetters: [...dd.coverLetters, ...fresh] }));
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
  const recommendFor = (it: Item) => m.topProjects.filter((t) => !usedElsewhere(it).includes(t.project.id)).slice(0, 3);
  const gen = () => {
    if (!cur) return;
    const it = cur;
    const kind = kindOf(it);
    const usesProject = QUESTION_KINDS[kind].usesProject;
    // 고른 프로젝트 중 이 공고와 더 잘 맞는 것부터 쓰고(고른 순서와 상관없이), 모자라면 AI 추천으로 채운다
    const rank = (id: string) => { const r = m.topProjects.findIndex((t) => t.project.id === id); return r < 0 ? 99 : r; };
    const chosen = [...projectIdsOf(it)].sort((a, b) => rank(a) - rank(b));
    const pool = [...chosen, ...recommendFor(it).map((t) => t.project.id), ...m.topProjects.map((t) => t.project.id)];
    const pid = usesProject ? pool[0] : undefined;
    const p = d.projects.find((x) => x.id === pid);
    const p2id = usesProject ? (chosen.length ? chosen[1] : pool.find((id) => id !== pid)) : undefined;
    const p2 = d.projects.find((x) => x.id === p2id);
    setBusy(true);
    setTimeout(() => {
      const text = draftAnswer({ kind, company: draftCompany, jobTitle: title, question: it.question, limit: it.limit, basis: it.basis ?? "withSpace", emphasis: "", project: p, project2: p2, profile: d.profile, roleKey, tone, headlines: headlinesOn(it), seed: Date.now() % 1000, notes: it.notes });
      patch(it.id, { text, projectId: pid, jobId: job?.id, jobTitle: title, roleKey, companyName: coName, need: need.trim() || undefined, jdText: jdText.trim() || undefined });
      setBusy(false);
      setReview(null);
      const blanks = blanksIn(text).length;
      const pct = Math.round((lengthOf(text, it.basis) / it.limit) * 100);
      toast.success("초안을 만들었어요.", { description: blanks ? `채울 빈칸이 ${blanks}개 있어요. 위 질문에 답하고 다시 만들면 채워져요.` : `${it.limit.toLocaleString()}자 중 ${pct}%를 채웠어요.` });
    }, 600);
  };

  return (
    <div>
      <JourneyTop />
      <PageHeader title="자기소개서 작성" desc="받은 문항을 붙여넣으면 문항마다 종류에 맞는 구조로, 글자 수에 맞는 초안을 만들어요. 쓴 내용은 바로 저장돼요." />
      <div className="grid gap-5 xl:grid-cols-[360px_1fr]">
        <div className="space-y-4">
          <Card className="space-y-4 p-5">
            <div><Label htmlFor="cl-company">기업명</Label><ComboInput id="cl-company" value={companyName} onChange={(t) => { setCompanyName(t); setSelId(null); setReview(null); if (JOBS.some((j) => j.title === jobTitle.trim() && COMPANIES.find((c) => c.id === j.companyId)?.name !== t.trim())) setJobTitle(""); }} onPick={(o) => pickCompany(o.label)} options={companyOptions} placeholder="회사 이름을 고르거나 입력" /></div>
            <div><Label htmlFor="cl-job">직무</Label><ComboInput id="cl-job" value={jobTitle} onChange={(t) => { setJobTitle(t); setRoleOverride(null); }} onPick={(o) => { setJobTitle(o.label); setRoleOverride(null); }} options={jobOptions} placeholder="직무 이름을 고르거나 입력" /></div>
            {jd ? (
              <div className="flex items-start gap-2.5 rounded-[10px] bg-primary-surface/60 p-3">
                <FileText className="mt-0.5 size-4 shrink-0 text-primary" />
                <div className="min-w-0 flex-1">
                  <div className="text-[13px] font-semibold">붙여넣은 공고로 써요</div>
                  <div className="text-[12px] text-muted">필수 요건 {jd.required.length}개 · 우대 {jd.preferred.length}개{jdNeed ? ` · ${jdNeed}` : ""}</div>
                  <div className="mt-1.5 flex gap-3 text-[12px] font-medium">
                    <button type="button" onClick={() => setJdOpen(true)} className="text-primary underline-offset-2 hover:underline">공고 바꾸기</button>
                    <button type="button" onClick={() => { setJdText(""); setRoleOverride(null); }} className="text-muted underline-offset-2 hover:underline">공고 빼기</button>
                  </div>
                </div>
              </div>
            ) : (
              <button type="button" onClick={() => setJdOpen(true)} className="flex w-full items-center gap-2 rounded-[10px] border border-dashed border-border px-3 py-2.5 text-left text-[13px] font-medium text-fg-2 hover:bg-surface-2/60">
                <FileText className="size-4 text-primary" />목록에 없으면 공고(JD) URL·본문 넣기
              </button>
            )}
            {coName && !company && !jd && (
              <div className="rounded-[10px] bg-surface-2 p-3">
                <p className="text-[12px] leading-relaxed text-muted">기업 분석에 없는 회사예요. 회사에 대한 사실은 지어내지 않고, 아래에 적은 내용만 반영해요.</p>
                <Label htmlFor="cl-need" className="mt-2">공고에서 강조한 역량 <span className="font-normal text-muted">(선택)</span></Label>
                <Input id="cl-need" value={need} onChange={(e) => setNeed(e.target.value)} placeholder="예: 파트너십 협상·데이터 분석" />
              </div>
            )}
            {jobTitle.trim() && !job && !rec && !jd && (
              <div><Label>직무 유형</Label><NativeSelect value={roleKey} onChange={(e) => setRoleOverride(e.target.value as RoleKey)}>{Object.values(ROLES).map((r) => <option key={r.key} value={r.key}>{r.name}</option>)}</NativeSelect><p className="mt-1 text-[12px] text-muted">직무 이름으로 짐작했어요. 경험 추천과 점검 키워드에 써요.</p></div>
            )}
            <div><Label>문체</Label><NativeSelect value={tone} onChange={(e) => { const t = e.target.value as Tone; setTone(t); if (cur?.text && t !== "기본") { patch(cur.id, { text: fitLength(changeTone(cur.text, t), cur.limit, cur.basis) }); toast(`'${t}' 문체로 바꿨어요.`); } }}>{TONES.map((t) => <option key={t}>{t}</option>)}</NativeSelect>
              {tone === "기본" && <p className="mt-1 text-[12px] text-muted">꾸밈 없이 사실 위주로 써요.</p>}
            </div>
          </Card>

          <Card className="p-0">
            <div className="flex items-center justify-between border-b border-border px-5 py-3">
              <div className="text-[14px] font-semibold">문항 {items.length}개 <span className="font-normal text-muted">· 작성 {items.filter((i) => i.text.trim()).length}개</span></div>
              {items.length > 0 && <Button size="xs" variant="ghost" onClick={() => setPasteOpen(true)}><ListPlus />문항 추가</Button>}
            </div>
            {items.length === 0 ? (
              <p className="px-5 py-4 text-[13px] text-muted">아직 문항이 없어요. 오른쪽에 받은 문항을 붙여넣어 주세요.</p>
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
                          <span className="line-clamp-2 text-[13px] leading-snug font-medium">{it.question}</span>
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

        {cur ? (
          <Editor key={cur.id} it={cur} n={curIndex + 1} items={items} busy={busy} onGen={gen} patch={(p) => patch(cur.id, p)} onRemove={() => removeItem(cur.id)}
            recommended={recommendFor(cur)} projects={d.projects.filter((p) => !p.archived)} projectName={projectName}
            review={review?.id === cur.id ? review.r : null} onReview={() => setReview({ id: cur.id, r: reviewCoverLetter(cur.text, keywords) })}
            onSelect={setSelId} />
        ) : (
          <Card className="h-fit p-6">
            <div className="flex items-start gap-3">
              <ListPlus className="mt-0.5 size-6 shrink-0 text-primary" />
              <div>
                <div className="text-[16px] font-semibold">{coName || "지원 회사"}에 낼 자기소개서 문항을 넣어 주세요</div>
                <p className="mt-1 text-[13px] leading-relaxed text-muted">받은 문항을 그대로 붙여넣으면 문항마다 나눠서 종류(지원 동기, 장단점, 영향을 준 책 …)와 글자 수를 알아봐요.</p>
              </div>
            </div>
            <div className="mt-5"><QuestionPaste onAdd={addItems} /></div>
            <div className="mt-4 border-t border-border pt-4">
              <Button size="sm" variant="ghost" onClick={() => addItems([{ question: "지원 동기와 입사 후 포부를 작성해 주세요.", limit: 800 }])}><Plus />예시 문항 하나로 시작</Button>
            </div>
          </Card>
        )}
      </div>

      <JdDialog open={jdOpen} onOpenChange={setJdOpen} initial={jdText} onApply={applyJd} />
      <Dialog open={pasteOpen} onOpenChange={setPasteOpen}>
        <DialogContent title="문항 추가" desc="받은 문항을 붙여넣으면 나눠서 보여 드려요. 하나만 넣어도 돼요." size="lg">
          <div className="p-6"><QuestionPaste onAdd={addItems} autoFocus /></div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/* ── 오른쪽: 문항 하나 ── */
function Editor({ it, n, items, busy, onGen, patch, onRemove, recommended, projects, projectName, review, onReview, onSelect }: {
  it: Item; n: number; items: Item[]; busy: boolean; onGen: () => void; patch: (p: Partial<Item>) => void; onRemove: () => void;
  recommended: ReturnType<typeof matchJob>["topProjects"]; projects: UserData["projects"]; projectName: (id: string) => string | undefined;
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
  const ids = projectIdsOf(it);
  const chosen = ids.map((id) => projects.find((p) => p.id === id)).filter((p): p is UserData["projects"][number] => !!p);
  const setIds = (next: string[]) => patch({ projectIds: next, projectId: next[0] });
  const usedIn = (pid: string) => items.filter((o) => o.id !== it.id && projectIdsOf(o).includes(pid)).map((o) => items.indexOf(o) + 1);

  return (
    <div className="space-y-4">
      <Card className="space-y-4 p-5">
        <div className="flex items-start gap-3">
          <span className="num mt-1.5 grid size-6 shrink-0 place-items-center rounded-full bg-primary text-[12px] font-semibold text-primary-fg">{n}</span>
          <div className="min-w-0 flex-1">
            <Textarea rows={2} value={it.question} onChange={(e) => patch({ question: e.target.value })} className="resize-none text-[15px] font-semibold leading-snug" aria-label="문항" />
          </div>
          <Button size="icon-sm" variant="ghost" onClick={onRemove} aria-label="이 문항 지우기"><Trash2 /></Button>
        </div>
        <div className="grid gap-3 sm:grid-cols-[120px_180px_1fr] sm:items-end">
          <div><Label>글자 수</Label><Input type="number" value={it.limit} onChange={(e) => patch({ limit: Number(e.target.value) || 0 })} /></div>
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
                <div className="mr-auto text-[13px] text-muted">{chosen.length ? `고른 프로젝트 ${chosen.length}개 · 이 공고와 잘 맞는 것부터 써요` : `AI가 알아서 골라요${recommended[0] ? ` (지금은 '${recommended[0].project.name}')` : ""}`}</div>
                <Button size="sm" variant="secondary" onClick={() => setPickerOpen(true)} aria-haspopup="dialog"><FolderOpen />프로젝트 가져오기</Button>
              </div>
              {chosen.length > 0 && (
                <ol className="mt-2.5 space-y-1.5">
                  {chosen.map((p) => (
                    <li key={p.id} className="flex items-center gap-2.5 rounded-[8px] bg-surface-2/70 px-2.5 py-2">
                      <Check className="size-4 shrink-0 text-primary" />
                      <span className="min-w-0 flex-1"><span className="block truncate text-[13px] font-semibold">{p.name}</span><span className="block truncate text-[12px] text-muted">{p.org} · {p.quantitative.join(" / ") || p.outcome}</span></span>
                      <Button size="icon-sm" variant="ghost" onClick={() => setIds(ids.filter((x) => x !== p.id))} aria-label={`${p.name} 빼기`}><X /></Button>
                    </li>
                  ))}
                </ol>
              )}
              {chosen.length > 2 && <p className="mt-1.5 text-[12px] text-muted">초안 본문에는 이 중 공고와 가장 잘 맞는 2개를 써요.</p>}
            </div>
            {recommended.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {recommended.map((t, k) => { const on = ids.includes(t.project.id); return <button key={t.project.id} type="button" aria-pressed={on} onClick={() => setIds(on ? ids.filter((x) => x !== t.project.id) : [...ids, t.project.id])} className={cn("inline-flex max-w-full items-center gap-1.5 rounded-full border px-2.5 py-1 text-[12px]", on ? "border-primary bg-primary-surface" : "border-border hover:bg-surface-2")}>{on ? <Check className="size-3 text-primary" /> : <Plus className="size-3 text-primary" />}<span className="truncate">{t.project.name}</span><span className="text-muted">추천 {k + 1}</span></button>; })}
              </div>
            )}
            <p className="mt-1 text-[12px] text-muted">AI 추천은 이 공고와 비슷한 경험이에요. 다른 문항에 쓴 경험은 빼고 추천해요.</p>
            <ProjectPicker open={pickerOpen} onOpenChange={setPickerOpen} projects={projects} recommended={recommended.map((t) => ({ project: t.project, reason: t.reason }))} selectedIds={ids} usedIn={usedIn} onApply={setIds} />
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

        <div className="flex flex-wrap justify-end gap-2">
          <Button onClick={onGen} loading={busy}><Wand2 />{it.text.trim() ? "이 문항 다시 작성" : "이 문항 초안 만들기"}</Button>
        </div>
      </Card>

      <Card className="p-5">
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <div className="mr-auto text-[14px] font-semibold">답변</div>
          <span className={cn("num text-[13px] font-semibold", over ? "text-error" : "text-fg-2")}>{count.toLocaleString()} / {it.limit.toLocaleString()}자 <span className="font-normal text-muted">({basis === "withSpace" ? "공백 포함" : "공백 제외"} · 반대 기준 {(basis === "withSpace" ? cc.withoutSpace : cc.withSpace).toLocaleString()}자)</span></span>
          <Button size="xs" variant="ghost" disabled={!it.text} onClick={async () => { try { await navigator.clipboard.writeText(it.text); toast.success("복사했어요."); } catch { toast.error("복사 권한이 없어요."); } }}><ClipboardCopy />복사</Button>
        </div>
        <Textarea rows={14} value={it.text} onChange={(e) => patch({ text: e.target.value })} placeholder="초안을 만들거나, 이미 쓴 답변을 붙여넣어 고칠 수 있어요." className="text-[15px] leading-[1.8]" aria-label="자기소개서 본문" />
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

/* ── 공고(JD) 직접 붙여넣기 ── */
function JdDialog({ open, onOpenChange, initial, onApply }: { open: boolean; onOpenChange: (v: boolean) => void; initial: string; onApply: (text: string) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && <JdBody initial={initial} onClose={() => onOpenChange(false)} onApply={onApply} />}
    </Dialog>
  );
}
function JdBody({ initial, onClose, onApply }: { initial: string; onClose: () => void; onApply: (text: string) => void }) {
  const [text, setText] = React.useState(initial);
  const [busy, setBusy] = React.useState(false);
  const [source, setSource] = React.useState<string | null>(null);
  // 공고 직접 분석과 같은 규칙: Greenhouse·Lever 채용 페이지 URL은 본문을 불러오고, 그 밖의 URL은 본문을 붙여넣어 달라고 한다
  const urlOnly = !!text.trim() && isUrlOnly(text);
  const importable = urlOnly && !/\s/.test(text.trim()) && !!parseJobUrl(text);
  const pj = !urlOnly && text.trim().length > 20 ? parseJD(text) : null;
  const onImport = async () => {
    if (busy || !importable) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/job-import?url=${encodeURIComponent(text.trim())}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { toast.error(data.detail ?? "공고를 불러오지 못했어요.", { description: "링크를 열어 공고 본문을 복사해 붙여넣어 주세요." }); return; }
      const job = data as ImportedJob;
      setText(job.text);
      setSource(`${job.source} · ${job.company}`);
      toast.success(`${job.company} · ${job.title}`, { description: `${job.source} 공개 API에서 실제 공고를 불러왔어요.` });
    } catch {
      toast.error("공고를 불러오지 못했어요.", { description: "링크를 열어 공고 본문을 복사해 붙여넣어 주세요." });
    } finally { setBusy(false); }
  };
  return (
    <DialogContent title="공고(JD) 넣기" desc="채용 페이지 URL이나 공고 본문을 붙여넣으면 회사·직무·자격 요건을 알아내서 경험 추천과 초안에 써요." size="lg"
      footer={<><Button variant="ghost" size="sm" onClick={onClose}>취소</Button>
        {importable ? <Button size="sm" loading={busy} onClick={() => void onImport()}><CloudDownload />공고 불러오기</Button>
          : <Button size="sm" disabled={!pj} onClick={() => { onApply(text); onClose(); }}>이 공고로 쓰기</Button>}</>}>
      <div className="space-y-3 p-6">
        <p className={cn("flex items-start gap-1.5 text-[13px]", importable || source ? "text-primary" : urlOnly ? "text-warning" : "text-fg-2")} aria-live="polite">
          {importable || source ? <Link2 className="mt-0.5 size-4 shrink-0" /> : <Link2Off className="mt-0.5 size-4 shrink-0" />}
          {source ? `${source} 공개 API에서 불러온 실제 공고예요. 내용을 확인하고 '이 공고로 쓰기'를 눌러 주세요.`
            : importable ? "Greenhouse·Lever 채용 페이지예요. '공고 불러오기'를 누르면 본문을 가져와요."
              : urlOnly ? "이 사이트는 아직 URL로 불러올 수 없어요. 링크를 열어 공고 본문을 복사해 붙여넣어 주세요."
                : "URL은 Greenhouse·Lever 채용 페이지만 불러올 수 있어요. 그 밖의 공고는 본문을 붙여넣어 주세요."}
        </p>
        <Textarea rows={12} value={text} onChange={(e) => { setText(e.target.value); if (!e.target.value.trim()) setSource(null); }} autoFocus aria-label="공고 URL 또는 본문" className="resize-none" disabled={busy}
          placeholder={"채용 페이지 URL이나 공고 본문을 붙여넣어 주세요.\n\n예:\n[회사] 가나다전자\n[포지션] 플랫폼 제휴마케팅\n주요 업무\n- 콘텐츠 제휴 프로모션 기획\n자격 요건\n- 제휴마케팅 경력 5년 이상"} />
        {pj && (
          <div className="rounded-[10px] bg-surface-2 p-3 text-[13px]">
            <div className="font-semibold">이렇게 알아들었어요</div>
            <div className="mt-1 grid gap-0.5 text-fg-2">
              <span>회사: {pj.companyName ?? <span className="text-muted">찾지 못함 (왼쪽 칸에 직접 입력)</span>}</span>
              <span>직무: {pj.title !== "직접 입력한 채용공고" ? pj.title : <span className="text-muted">찾지 못함</span>} · {ROLES[pj.roleKey].name}</span>
              <span>필수 요건 {pj.required.length}개 · 우대 {pj.preferred.length}개{pj.detected.length ? ` · ${pj.detected.slice(0, 3).map((c) => compLabel(c.key)).join(", ")}` : ""}</span>
            </div>
          </div>
        )}
      </div>
    </DialogContent>
  );
}
