"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Check, ChevronDown, Copy, ExternalLink, Eye, EyeOff, FileText, GitBranch, LayoutGrid, Link2, List, MessageSquareText, Mic, Minus, MoreHorizontal, NotebookPen, PenLine, Plus, Search, Sparkles, Star, Trash2, UserPen } from "lucide-react";
import type { CompetencyKey, Project } from "@/types";
import { useData, useUserData } from "@/stores/data";
import { Badge, Callout, Card, Chip, Empty, Input, Label, NativeSelect, PageHeader, Segmented, Textarea, InferBadge } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, Dropdown, DropdownContent, DropdownItem, DropdownSeparator, DropdownTrigger } from "@/components/ui/overlay";
import { TagInput } from "@/components/ui/tag-input";
import { Sig } from "@/components/brand/sig";
import { COMPETENCIES, COMPETENCY_KEYS, compLabel, extractCompetencies } from "@/mocks/competencies";
import { cn, uid } from "@/lib/utils";
import { toast } from "sonner";
import { Materials } from "@/components/career/materials";
import { RecommendPanel } from "@/components/career/recommend-panel";
import { topRecommended } from "@/features/job-recommend";
import { ReadResults } from "@/components/career/read-results";
import { DRAFT_TAG, SOURCE_LABEL, missingFields, projectSource, searchProjects, type ProjectSource } from "@/features/projects-from-docs";

const blank = (userId: string): Project => ({ id: uid("p"), userId, name: "", originalName: "", period: { start: "2025-01", end: "2025-06" }, org: "", purpose: "", problem: "", process: "", role: "", outcome: "", quantitative: [], qualitative: [], tools: [], competencies: [], industries: [], evidence: [], aiTags: [], updatedAt: new Date().toISOString() });

/** 같은 경험을 직무 관점별로 다르게 표현 (등록된 사실만 사용) */
function perspectives(p: Project) {
  const m = p.quantitative[0] ?? p.outcome;
  return [
    { role: "마케팅", text: `${p.purpose}을(를) 위해 ${p.process.split(/[,·]/)[0]}을(를) 실행해 ${m}의 고객·매출 성과를 만들었습니다.` },
    { role: "컨설팅", text: `[문제] ${p.problem} → [접근] ${p.process} → [결과] ${m}. 이해관계자 합의를 이끈 구조화 경험입니다.` },
    { role: "데이터 분석", text: `${p.tools.filter((t) => /SQL|Python|Tableau|BigQuery|Excel/i.test(t)).join("·") || "분석 도구"}로 ${p.problem.slice(0, 30)}… 문제를 정량화하고, ${m}로 효과를 검증했습니다.` },
    { role: "AI 기획", text: `${p.problem.slice(0, 32)}… 문제를 자동화·개인화 관점에서 재정의할 수 있는 근거 데이터를 확보한 경험(${m})입니다.` },
    { role: "PM", text: `가설: ${p.purpose} / 실행: ${p.role} / 지표: ${m}. 우선순위를 정하고 협업 조직과 결과를 낸 경험입니다.` },
  ];
}

function ProjectForm({ value, onSave, onCancel }: { value: Project; onSave: (p: Project) => void; onCancel: () => void }) {
  const [p, setP] = React.useState(value);
  const set = <K extends keyof Project>(k: K, v: Project[K]) => setP((x) => ({ ...x, [k]: v }));
  const suggest = () => { const comps = extractCompetencies([p.name, p.purpose, p.problem, p.process, p.role, p.outcome, ...p.tools].join(" ")).map((c) => c.key); set("competencies", [...new Set([...p.competencies, ...comps])]); set("aiTags", comps.slice(0, 4).map(compLabel)); toast("본문에서 관련 역량을 추천했어요."); };
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2"><Label>프로젝트명 *</Label><Input value={p.name} onChange={(e) => set("name", e.target.value)} placeholder="예: 고객 구매 데이터 분석 기반 리타겟팅 개선" /></div>
        <div><Label>원본 프로젝트명</Label><Input value={p.originalName} onChange={(e) => set("originalName", e.target.value)} placeholder="사내에서 부르던 이름" /></div>
        <div><Label>소속 회사 또는 기관</Label><Input value={p.org} onChange={(e) => set("org", e.target.value)} /></div>
        <div><Label>시작</Label><Input type="month" value={p.period.start} onChange={(e) => set("period", { ...p.period, start: e.target.value })} /></div>
        <div><Label>종료</Label><Input type="month" value={p.period.end} onChange={(e) => set("period", { ...p.period, end: e.target.value })} /></div>
      </div>
      {([["purpose", "프로젝트 목적"], ["problem", "문제 상황"], ["process", "해결 과정"], ["role", "수행 역할"], ["outcome", "핵심 성과"]] as const).map(([k, l]) => <div key={k}><Label>{l}</Label><Textarea rows={2} value={p[k]} onChange={(e) => set(k, e.target.value)} /></div>)}
      <div><Label>정량적 성과 (수치로)</Label><TagInput value={p.quantitative} onChange={(v) => set("quantitative", v)} placeholder="예: 전환율 3.1% → 5.5%" /></div>
      <div><Label>정성적 성과</Label><TagInput value={p.qualitative} onChange={(v) => set("qualitative", v)} /></div>
      <div className="grid gap-3 sm:grid-cols-2"><div><Label>활용 기술</Label><TagInput value={p.tools} onChange={(v) => set("tools", v)} suggestions={["SQL", "Python", "Excel", "Tableau", "Figma"]} /></div><div><Label>관련 산업</Label><TagInput value={p.industries} onChange={(v) => set("industries", v)} /></div></div>
      <div><Label>프로젝트 링크</Label><Input value={p.link ?? ""} onChange={(e) => set("link", e.target.value)} placeholder="https://" /></div>
      <div><div className="mb-1.5 flex items-center justify-between"><Label className="mb-0">관련 역량</Label><Button type="button" size="xs" variant="soft" onClick={suggest}><Sparkles />AI 역량 추천</Button></div><div className="flex flex-wrap gap-1.5">{COMPETENCY_KEYS.map((k) => <Chip key={k} active={p.competencies.includes(k)} onClick={() => set("competencies", p.competencies.includes(k) ? p.competencies.filter((x) => x !== k) : [...p.competencies, k])}>{COMPETENCIES[k].label}</Chip>)}</div></div>
      <div className="flex justify-end gap-2 border-t border-border pt-4"><Button variant="secondary" size="sm" onClick={onCancel}>취소</Button><Button size="sm" onClick={() => { if (!p.name.trim()) { toast.error("프로젝트명을 입력해 주세요."); return; } onSave({ ...p, originalName: p.originalName || p.name, updatedAt: new Date().toISOString() }); }}>저장</Button></div>
    </div>
  );
}

const SOURCE_ICON: Record<ProjectSource, React.ReactNode> = {
  file: <FileText />, github: <GitBranch />, notion: <NotebookPen />, link: <Link2 />, manual: <UserPen />,
};
const EXAMPLES = ["SQL을 쓴 경험", "제휴 성과를 숫자로 보여 준 사례", "AI를 활용한 프로젝트", "고객 데이터 분석"];
const period = (p: Project) => (p.period.start ? `${p.period.start} – ${p.period.end || "진행 중"}` : "기간 확인 필요");

/** 적용 스위치: 노션 자료 화면과 같은 모양. archived = 적용 안 함 (분석·추천·지원서에서 빠짐) */
function ApplySwitch({ p, onToggle, className }: { p: Project; onToggle: () => void; className?: string }) {
  const off = !!p.archived;
  return (
    <button
      type="button"
      role="switch"
      aria-checked={!off}
      aria-label={`${p.name} 적용`}
      onClick={(e) => { e.stopPropagation(); onToggle(); }}
      title={off ? "누르면 적용해요 (적합도·추천·지원서에 써요)" : "누르면 적용 안 해요 (적합도·추천·지원서에서 빠져요)"}
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[12px] font-medium transition",
        off ? "border-border text-muted hover:bg-surface-2" : "border-primary/40 bg-primary/10 text-primary hover:bg-primary/15",
        className,
      )}
    >
      {off ? <Minus className="size-3" /> : <Check className="size-3" />}{off ? "적용 안 함" : "적용"}
    </button>
  );
}

/**
 * MY 커리어 › 내 경험: 자료를 올리면(위) AI가 읽고 프로젝트를 만들고(가운데 카드), 프로젝트를 다듬는다(아래).
 * 예전 '자료 등록'과 '프로젝트 보관함'을 합친 화면.
 */
export default function ExperiencePage() {
  return <React.Suspense><ExperienceInner /></React.Suspense>;
}

function ExperienceInner() {
  const { d } = useUserData();
  const update = useData((s) => s.update);
  const upsert = useData((s) => s.upsertProject);
  const remove = useData((s) => s.removeProject);
  const sp = useSearchParams();
  const router = useRouter();
  // 두 번째 탭은 주소(?tab=recommend)로 정한다 → 'AI가 방금 읽었어요'·공고 검색에서 바로 열 수 있게
  const tab: "projects" | "recommend" = sp.get("tab") === "recommend" ? "recommend" : "projects";
  const setTab = (t: "projects" | "recommend") => router.replace(t === "recommend" ? "/career/experience?tab=recommend" : "/career/experience", { scroll: false });
  const [view, setView] = React.useState<"card" | "list">("card");
  const [q, setQ] = React.useState("");
  const [source, setSource] = React.useState<ProjectSource | "all">("all");
  const [comp, setComp] = React.useState<CompetencyKey | "">("");
  const [sort, setSort] = React.useState<"최신순" | "성과 많은 순" | "이름순">("최신순");
  const [showHidden, setShowHidden] = React.useState(false);
  // 'AI가 방금 읽었어요'에서 [보기]를 누르면 새로 만든 프로젝트만
  const [onlyNew, setOnlyNew] = React.useState(false);
  const listRef = React.useRef<HTMLDivElement>(null);
  const [openId, setOpenId] = React.useState<string>(sp.get("open") ?? "");
  // 다른 화면(면접 결과 등)에서 특정 프로젝트를 열어 달라고 왔으면 그 카드로 스크롤
  React.useEffect(() => {
    const id = sp.get("open");
    if (id) requestAnimationFrame(() => document.getElementById(`project-${id}`)?.scrollIntoView({ behavior: "smooth", block: "center" }));
  }, [sp]);
  const [edit, setEdit] = React.useState<Project | null>(null);
  const [ask, setAsk] = React.useState("");
  const [asked, setAsked] = React.useState<{ q: string; hits: ReturnType<typeof searchProjects> } | null>(null);

  const src = React.useCallback((p: Project) => projectSource(p, d.documents), [d.documents]);
  const all = d.projects;
  const applied = all.filter((p) => !p.archived);
  const hiddenCount = all.length - applied.length;
  const counts = applied.reduce<Partial<Record<ProjectSource, number>>>((acc, p) => { const k = src(p); acc[k] = (acc[k] ?? 0) + 1; return acc; }, {});
  const inSource = all.filter((p) => source === "all" || src(p) === source);
  const freshCount = applied.filter((p) => p.fresh).length;
  // 추천 직무 탭 이름 옆 한 줄 미리보기 (1위)
  const topReco = topRecommended(d.projects)[0];
  let list = inSource.filter((p) => (!onlyNew || p.fresh) && (showHidden || !p.archived) && (!q || [p.name, p.originalName, p.org, ...p.tools, ...p.aiTags].join(" ").toLowerCase().includes(q.toLowerCase())) && (!comp || p.competencies.includes(comp)));
  list = [...list].sort((a, b) => {
    const nf = Number(!!b.fresh) - Number(!!a.fresh);
    if (nf) return nf;
    return sort === "이름순" ? a.name.localeCompare(b.name) : sort === "성과 많은 순" ? b.quantitative.length - a.quantitative.length : (b.period.end || b.updatedAt).localeCompare(a.period.end || a.updatedAt);
  });
  const drafts = applied.filter((p) => p.aiTags.includes(DRAFT_TAG)).length;

  const setApplied = (ids: string[], on: boolean) => {
    update((dd) => ({ projects: dd.projects.map((p) => (ids.includes(p.id) ? { ...p, archived: !on } : p)) }));
    if (!on && ids.includes(openId) && !showHidden) setOpenId("");
  };
  const toggle = (p: Project) => { setApplied([p.id], !!p.archived); toast(p.archived ? "적용했어요. 적합도·추천·지원서에 써요." : "적용 안 함으로 뺐어요. 분석에 쓰지 않아요."); };
  const runAsk = (text: string) => {
    const t = text.trim();
    if (!t) return;
    setAsk(t);
    setAsked({ q: t, hits: searchProjects(t, applied) });
  };
  const openProject = (id: string) => {
    setOpenId(id);
    requestAnimationFrame(() => document.getElementById(`project-${id}`)?.scrollIntoView({ behavior: "smooth", block: "center" }));
  };

  const menu = (p: Project) => (
    <Dropdown><DropdownTrigger asChild><Button size="icon-sm" variant="ghost" aria-label="더 보기" onClick={(e) => e.stopPropagation()}><MoreHorizontal /></Button></DropdownTrigger>
      <DropdownContent>
        <DropdownItem icon={<PenLine />} onSelect={() => setEdit(p)}>수정</DropdownItem>
        <DropdownItem icon={<Copy />} onSelect={() => { upsert({ ...p, id: uid("p"), name: `${p.name} (복제)`, updatedAt: new Date().toISOString() }); toast("프로젝트를 복제했어요."); }}>복제</DropdownItem>
        <DropdownItem icon={<Star />} onSelect={() => upsert({ ...p, starred: !p.starred })}>{p.starred ? "즐겨찾기 해제" : "즐겨찾기"}</DropdownItem>
        <DropdownSeparator />
        <DropdownItem danger icon={<Trash2 />} onSelect={() => { if (window.confirm("삭제하면 되돌릴 수 없어요. 분석에서만 빼려면 '적용 안 함'을 권장해요. 삭제할까요?")) { remove(p.id); toast("삭제했어요."); } }}>삭제</DropdownItem>
      </DropdownContent>
    </Dropdown>
  );

  return (
    <div className="space-y-6">
      <div>
        <PageHeader
          title="내 경험"
          desc="자료를 올리면 AI가 읽고 프로젝트를 만들어요. 적용한 프로젝트만 적합도 분석·추천 직무·지원서·면접에 써요."
        />
      </div>

      <Materials />
      <ReadResults onShowNew={() => { setTab("projects"); setOnlyNew(true); setShowHidden(false); setSource("all"); requestAnimationFrame(() => listRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })); }} />

      {/* 내 경험 안의 두 번째 탭 줄: 프로젝트 보관함 / 추천 직무 (직무 탐색 › 공고의 '직무 체험·적합도 분석'처럼) */}
      <div className="flex gap-1 border-b border-border" role="tablist" aria-label="내 경험 보기">
        {([["projects", `프로젝트 보관함`, applied.length], ["recommend", "추천 직무", null]] as const).map(([k, l, n]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
            className={cn("-mb-px inline-flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-[14px] font-medium transition", tab === k ? "border-fg text-fg" : "border-transparent text-muted hover:text-fg")}>
            {l}{n !== null && <span className="num text-[12px] text-muted">{n}</span>}{k === "projects" && freshCount > 0 && <span className="rounded-full bg-success px-1.5 text-[10.5px] font-semibold text-white">NEW</span>}
            {k === "recommend" && topReco && <span className={cn("hidden max-w-[260px] truncate rounded-full px-2 py-0.5 text-[12px] font-medium sm:inline", tab === k ? "bg-surface-2 text-fg-2" : "bg-primary-surface text-primary")}>1위 · {topReco.title}</span>}
          </button>
        ))}
      </div>

      {tab === "recommend" && <RecommendPanel />}
      {tab === "projects" && (<>
      {/* 프로젝트 이야기는 이 탭 안에서만: 적용·NEW·확인 필요 수와 직접 추가 */}
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone="primary">적용 {applied.length}</Badge>
        {freshCount > 0 && <Badge tone="success">NEW {freshCount}</Badge>}
        {drafts > 0 && <Badge tone="warning">확인 필요 {drafts}</Badge>}
        {hiddenCount > 0 && <Badge tone="outline">적용 안 함 {hiddenCount}</Badge>}
        <Button size="sm" className="ml-auto" onClick={() => setEdit(blank(d.userId))}><Plus />직접 추가</Button>
      </div>
      <Card className="p-5">
        <div className="flex items-center gap-2 text-[15px] font-semibold"><MessageSquareText className="size-4 text-primary" /> 내 프로젝트에서 찾기</div>
        <p className="mt-1 text-[12px] text-muted">적용한 프로젝트의 글에서 낱말이 겹치는 곳을 찾아 보여 줘요. 없는 경력은 지어내지 않아요.</p>
        <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); runAsk(ask); }}>
          <Input value={ask} onChange={(e) => setAsk(e.target.value)} maxLength={120} placeholder="예: SQL을 쓴 경험" aria-label="찾을 내용" />
          <Button type="submit" disabled={!ask.trim()}><Search className="size-4" />찾기</Button>
        </form>
        <div className="mt-2 flex flex-wrap gap-1.5">{EXAMPLES.map((x) => <Chip key={x} onClick={() => runAsk(x)}>{x}</Chip>)}</div>
        {asked && (
          <div className="mt-4 space-y-2">
            <p className="text-[13px] text-muted">{asked.hits.length ? <>‘{asked.q}’와 관련된 프로젝트 <b className="text-fg">{asked.hits.length}개</b>를 찾았어요.</> : "적용한 프로젝트에서 찾지 못했어요. 다른 낱말로 찾아보세요."}</p>
            {asked.hits.map((h) => (
              <button key={h.project.id} onClick={() => openProject(h.project.id)} className="block w-full rounded-lg border border-border p-3 text-left text-[13px] transition hover:border-primary/40 hover:bg-surface-2">
                <div className="mb-1 flex items-center gap-2 text-[12px] text-muted">
                  <Badge tone="info">{h.field}</Badge>
                  <span className="truncate font-medium text-fg">{h.project.name}</span>
                  <span className="ml-auto shrink-0 text-primary">열기</span>
                </div>
                <div className="line-clamp-2 leading-5 text-fg-2">{h.snippet || "-"}</div>
              </button>
            ))}
          </div>
        )}
      </Card>

      <div ref={listRef} className="scroll-mt-28 space-y-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {freshCount > 0 && <Chip active={onlyNew} onClick={() => setOnlyNew((v) => !v)}><Sparkles />NEW {freshCount}</Chip>}
          <Chip active={source === "all" && !onlyNew} onClick={() => { setSource("all"); setOnlyNew(false); }}>전체 {applied.length}</Chip>
          {(Object.keys(SOURCE_LABEL) as ProjectSource[]).map((k) => (
            <Chip key={k} active={source === k} onClick={() => setSource(k)}><span className="inline-flex items-center gap-1 [&_svg]:size-3.5">{SOURCE_ICON[k]}{SOURCE_LABEL[k]} {counts[k] ?? 0}</span></Chip>
          ))}
          <div className="ml-auto flex flex-wrap items-center gap-1.5">
            <Button size="xs" variant="secondary" onClick={() => setShowHidden((v) => !v)} aria-pressed={showHidden}>{showHidden ? <EyeOff /> : <Eye />}{showHidden ? "적용 안 한 프로젝트 감추기" : `적용 안 한 프로젝트 보기 ${hiddenCount}`}</Button>
            <Button size="xs" variant="secondary" disabled={!inSource.length || inSource.every((p) => p.archived)} onClick={() => { setApplied(inSource.map((p) => p.id), false); toast("이 목록을 모두 적용 안 함으로 뺐어요."); }}><Minus />이 목록 모두 적용 안 함</Button>
            <Button size="xs" variant="secondary" disabled={!inSource.length || inSource.every((p) => !p.archived)} onClick={() => { setApplied(inSource.map((p) => p.id), true); toast("이 목록을 모두 적용했어요."); }}><Check />이 목록 모두 적용</Button>
          </div>
        </div>
        {hiddenCount > 0 && <p className="text-[12px] text-muted">적용 안 한 프로젝트 {hiddenCount}개는 적합도 분석·추천 직무·지원서 작성·면접 질문에 쓰지 않아요. 지우지 않고 그대로 보관해요.</p>}
        <div className="flex flex-col gap-2 md:flex-row">
          <div className="relative flex-1"><Search className="absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted" /><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="프로젝트명, 기술, 태그 검색" className="pl-10" aria-label="프로젝트 검색" /></div>
          <NativeSelect value={comp} onChange={(e) => setComp(e.target.value as CompetencyKey)} className="md:w-[200px]" aria-label="역량 필터"><option value="">모든 역량</option>{COMPETENCY_KEYS.map((k) => <option key={k} value={k}>{COMPETENCIES[k].label}</option>)}</NativeSelect>
          <NativeSelect value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} className="md:w-[150px]" aria-label="정렬"><option>최신순</option><option>성과 많은 순</option><option>이름순</option></NativeSelect>
          <Segmented value={view} onChange={setView} options={[{ value: "card", label: <><LayoutGrid />카드</> }, { value: "list", label: <><List />리스트</> }]} />
        </div>
      </div>

      {list.length === 0 ? (
        <Card><Empty icon={<Sig mood="thinking" size={60} />}
          title={inSource.length && !q && !comp ? "모두 적용 안 함으로 두었어요." : all.length ? "조건에 맞는 프로젝트가 없어요." : "아직 프로젝트가 없어요."}
          desc={inSource.length && !q && !comp ? "'적용 안 한 프로젝트 보기'를 눌러 다시 적용할 수 있어요." : all.length ? "검색어나 필터를 바꿔 보세요." : "위에 경력기술서나 이력서를 올리면 AI가 읽고 프로젝트를 만들어요. 직접 추가해도 돼요."}
          action={!all.length ? <Button size="sm" onClick={() => setEdit(blank(d.userId))}><Plus />직접 추가</Button> : undefined} /></Card>
      ) : view === "card" ? (
        <div className="grid gap-3 md:grid-cols-2">
          {list.map((p) => {
            const s = src(p);
            const open = openId === p.id;
            const miss = p.aiTags.includes(DRAFT_TAG) ? missingFields(p) : [];
            const docs = p.evidence.map((id) => d.documents.find((x) => x.id === id)).filter(Boolean) as typeof d.documents;
            return (
              <Card key={p.id} id={`project-${p.id}`} className={cn("relative p-4 transition", open && "md:col-span-2", p.archived && "border-dashed opacity-55", p.fresh && !p.archived && "border-primary/50 ring-2 ring-[var(--ring)]")}>
                <div className="absolute top-3 right-3 flex items-center gap-1"><ApplySwitch p={p} onToggle={() => toggle(p)} />{menu(p)}</div>
                <button onClick={() => { setOpenId(open ? "" : p.id); if (p.fresh) upsert({ ...p, fresh: false }); }} className="flex w-full items-start gap-3 pr-36 text-left" aria-expanded={open}>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge tone={s === "github" ? "dark" : s === "notion" ? "outline" : s === "manual" ? "neutral" : "info"} className="[&_svg]:size-3">{SOURCE_ICON[s]}{SOURCE_LABEL[s]}</Badge>
                      {p.fresh && <Badge tone="success" size="sm">NEW</Badge>}
                      {miss.length > 0 && <Badge tone="warning" size="sm">확인 필요 {miss.length}</Badge>}
                      {p.starred && <Star className="size-3.5 fill-warning text-warning" />}
                    </div>
                    <div className="mt-1.5 text-[15px] leading-snug font-semibold">{p.name}</div>
                    <div className="mt-1 text-[12px] text-muted">{[p.org || null, period(p), p.quantitative.length ? `정량 성과 ${p.quantitative.length}개` : "정량 성과 없음"].filter(Boolean).join(" · ")}</div>
                    {!open && <p className="mt-2 line-clamp-2 text-[13px] text-fg-2">{p.outcome || p.purpose || "본문에서 내용을 찾지 못했어요. 펼쳐서 직접 채워 주세요."}</p>}
                    {!open && p.competencies.length > 0 && <div className="mt-2 flex flex-wrap gap-1">{p.competencies.slice(0, 4).map((c) => <span key={c} className="rounded-[5px] bg-surface-2 px-1.5 py-0.5 text-[11px] text-fg-2">{compLabel(c)}</span>)}</div>}
                  </div>
                  <ChevronDown className={cn("mt-1 size-4 shrink-0 text-muted transition", open && "rotate-180")} aria-hidden />
                </button>
                {open && (
                  <div className="mt-4 grid gap-5 border-t border-border pt-4 text-[14px] lg:grid-cols-[1fr_340px]">
                    <div className="space-y-4">
                      {miss.length > 0 && <Callout tone="warning" title="자료에서 찾지 못한 칸">{miss.join(" · ")} — 직접 채우면 적합도 분석과 면접 질문이 정확해져요. <button className="font-medium text-primary underline-offset-4 hover:underline" onClick={() => setEdit(p)}>지금 채우기</button></Callout>}
                      {([["프로젝트 목적", p.purpose], ["문제 상황", p.problem], ["해결 과정", p.process], ["수행 역할", p.role], ["핵심 성과", p.outcome]] as const).map(([k, v]) => (
                        <div key={k}><div className="text-[12px] font-semibold text-muted">{k}</div><p className={cn("mt-1 leading-relaxed", !v && "text-muted")}>{v || "확인 필요"}</p></div>
                      ))}
                      <div><div className="text-[12px] font-semibold text-muted">정량 / 정성 성과</div><div className="mt-1.5 flex flex-wrap gap-1">{p.quantitative.map((x) => <Badge key={x} tone="success">{x}</Badge>)}{p.qualitative.map((x) => <Badge key={x}>{x}</Badge>)}{!p.quantitative.length && !p.qualitative.length && <span className="text-[13px] text-muted">확인 필요</span>}</div></div>
                      <div><div className="text-[12px] font-semibold text-muted">활용 기술 · 관련 역량</div><div className="mt-1.5 flex flex-wrap gap-1">{p.tools.map((x) => <Badge key={x} tone="outline">{x}</Badge>)}{p.competencies.map((c) => <Badge key={c} tone="primary">{compLabel(c)}</Badge>)}{!p.tools.length && !p.competencies.length && <span className="text-[13px] text-muted">-</span>}</div></div>
                      <div className="flex flex-wrap gap-2 pt-1"><Button size="sm" onClick={() => setEdit(p)}><PenLine />내용 수정</Button>{!p.archived && <Link href={`/interview/practice?mode=projects&projects=${p.id}`}><Button size="sm" variant="secondary"><Mic />이 프로젝트로 면접 연습</Button></Link>}{p.link && /^https?:/.test(p.link) && <a href={p.link} target="_blank" rel="noreferrer"><Button size="sm" variant="secondary">원본 열기<ExternalLink /></Button></a>}</div>
                    </div>
                    <div className="space-y-4">
                      <div><div className="text-[12px] font-semibold text-muted">근거 자료</div>
                        <ul className="mt-1.5 space-y-1">{docs.map((doc) => <li key={doc.id} className="flex items-center gap-2 rounded-[8px] bg-surface-2 px-2.5 py-1.5 text-[12px]"><FileText className="size-3.5 text-muted" /><span className="truncate">{doc.name}</span><span className="ml-auto shrink-0 text-muted">{doc.kind}</span></li>)}{!docs.length && <li className="text-[12px] text-warning">근거 자료 없음 — 면접에서 증빙을 물을 수 있어요.</li>}</ul>
                      </div>
                      {p.purpose && p.process && <div><div className="mb-2 flex items-center gap-2 text-[12px] font-semibold text-muted">같은 경험, 다른 직무 언어로 <InferBadge /></div><ul className="space-y-2">{perspectives(p).slice(0, 3).map((x) => <li key={x.role} className="rounded-[10px] border border-border p-3"><div className="text-[12px] font-semibold text-primary">{x.role}</div><p className="mt-1 text-[13px] leading-relaxed">{x.text}</p></li>)}</ul></div>}
                    </div>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      ) : (
        <Card className="overflow-x-auto"><table className="w-full min-w-[820px] text-[13px]"><thead><tr className="border-b border-border text-left text-[12px] text-muted">{["적용", "프로젝트", "출처", "기간", "역할", "정량 성과", ""].map((h) => <th key={h} className="px-4 py-2.5 font-medium">{h}</th>)}</tr></thead>
          <tbody>{list.map((p) => <tr key={p.id} className={cn("cursor-pointer border-b border-border last:border-0 hover:bg-surface-2/40", p.archived && "opacity-55")} onClick={() => { setView("card"); openProject(p.id); }}>
            <td className="px-4 py-3"><ApplySwitch p={p} onToggle={() => toggle(p)} /></td>
            <td className="px-4 py-3 font-medium">{p.name}{p.aiTags.includes(DRAFT_TAG) && missingFields(p).length > 0 && <Badge tone="warning" size="sm" className="ml-1.5">확인 필요</Badge>}</td>
            <td className="px-4 py-3 text-fg-2">{SOURCE_LABEL[src(p)]}</td>
            <td className="num px-4 py-3 text-muted">{period(p)}</td>
            <td className="max-w-[200px] truncate px-4 py-3 text-fg-2">{p.role || "-"}</td>
            <td className="px-4 py-3">{p.quantitative[0] ?? "-"}</td>
            <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>{menu(p)}</td>
          </tr>)}</tbody></table></Card>
      )}

      </>)}

      <Dialog open={!!edit} onOpenChange={(o) => !o && setEdit(null)}>
        {edit && <DialogContent title={d.projects.some((p) => p.id === edit.id) ? "프로젝트 수정" : "프로젝트 추가"} desc="실제로 수행한 내용만 적어 주세요. AI는 이 데이터 범위 안에서만 표현을 바꿔요." size="lg"><ProjectForm value={edit} onCancel={() => setEdit(null)} onSave={(p) => {
          // 사람이 역할·성과를 채우면 'AI 초안' 표시를 뗀다
          const done = !missingFields(p).filter((m) => m === "수행 역할" || m === "성과").length;
          upsert(done ? { ...p, aiTags: p.aiTags.filter((t) => t !== DRAFT_TAG) } : p);
          setEdit(null); toast.success("저장했어요.");
        }} /></DialogContent>}
      </Dialog>
    </div>
  );
}
