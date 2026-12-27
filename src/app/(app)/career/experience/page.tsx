"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Check, CheckSquare, ChevronDown, Copy, ExternalLink, Eye, EyeOff, FileText, GitBranch, LayoutGrid, Link2, List, Loader2, MessageSquareText, Mic, MoreHorizontal, NotebookPen, PenLine, Plus, Power, PowerOff, Search, Sparkles, Star, Trash2, UserPen } from "lucide-react";
import type { CompetencyKey, Project } from "@/types";
import { useData, useUserData } from "@/stores/data";
import { Badge, Callout, Card, Chip, Empty, Input, NativeSelect, PageHeader, Segmented } from "@/components/ui/primitives";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent, Dropdown, DropdownContent, DropdownItem, DropdownSeparator, DropdownTrigger, Switch } from "@/components/ui/overlay";
import { Sig } from "@/components/brand/sig";
import { COMPETENCIES, COMPETENCY_KEYS, compLabel } from "@/mocks/competencies";
import { cn, uid } from "@/lib/utils";
import { toast } from "sonner";
import { ProjectForm } from "@/components/career/project-form";
import { ProjectSheet } from "@/components/career/project-sheet";
import { linesOf, missingFormat, periodText, sheetOf } from "@/features/project-format";
import { Materials } from "@/components/career/materials";
import { useIngest } from "@/components/career/use-ingest";
import { DRAFT_TAG, SOURCE_LABEL, projectSource, searchProjects, type ProjectSource } from "@/features/projects-from-docs";

const blank = (userId: string): Project => ({ id: uid("p"), userId, name: "", originalName: "", period: { start: "", end: "" }, org: "", purpose: "", problem: "", process: "", role: "", outcome: "", quantitative: [], qualitative: [], tools: [], competencies: [], industries: [], evidence: [], aiTags: [], updatedAt: new Date().toISOString() });

const SOURCE_ICON: Record<ProjectSource, React.ReactNode> = {
  file: <FileText />, github: <GitBranch />, notion: <NotebookPen />, link: <Link2 />, manual: <UserPen />,
};
const EXAMPLES = ["SQL을 쓴 경험", "제휴 성과를 숫자로 보여 준 사례", "AI를 활용한 프로젝트", "고객 데이터 분석"];
const period = (p: Project) => periodText(p.period) || "기간 확인 필요";

const PickMark = ({ on }: { on: boolean }) => <span aria-hidden className={cn("mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-[6px] border transition", on ? "border-primary bg-primary text-white" : "border-border-strong bg-surface")}>{on && <Check className="size-3.5" />}</span>;

/**
 * 두 줄 배치에서 카드를 펼치면 한 줄을 다 쓴다. 오른쪽 카드를 누르면 다음 줄로 밀려나지 않게, 옆에 있던 왼쪽 카드를 그 아래로 보낸다.
 * 돌려주는 값은 카드마다 보일 순서.
 */
function inPlace(list: Project[], openIds: string[]): Record<string, number> {
  const order: string[] = [];
  let left = ""; // 왼쪽에 혼자 있는 카드
  for (const { id } of list) {
    if (openIds.includes(id) && left) order.splice(order.indexOf(left), 0, id);
    else { order.push(id); if (!openIds.includes(id)) left = left ? "" : id; }
  }
  return Object.fromEntries(order.map((id, i) => [id, i]));
}

/**
 * MY 커리어 › 내 경험: 자료를 올리면(위) AI가 읽고 프로젝트를 만들고, 프로젝트를 다듬는다(아래). 새로 만든 것은 NEW로 표시한다.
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
  const [view, setView] = React.useState<"card" | "list">("card");
  const [q, setQ] = React.useState("");
  const [source, setSource] = React.useState<ProjectSource | "all">("all");
  const [comp, setComp] = React.useState<CompetencyKey | "">("");
  const [sort, setSort] = React.useState<"최신순" | "성과 많은 순" | "이름순">("최신순");
  const [showHidden, setShowHidden] = React.useState(false);
  // NEW를 누르면 새로 만든 프로젝트만
  const [onlyNew, setOnlyNew] = React.useState(false);
  /** 여러 개를 한 번에 끄려고 고른 것. null이면 고르는 중이 아니다 */
  const [picks, setPicks] = React.useState<string[] | null>(null);
  const [openIds, setOpenIds] = React.useState<string[]>(() => [sp.get("open") ?? ""].filter(Boolean));
  // 이번에 열어 본 NEW 카드. 누르는 순간 NEW가 풀려도 보던 자리에 그대로 둔다
  const [seen, setSeen] = React.useState<string[]>([]);
  // 다른 화면(면접 결과 등)에서 특정 프로젝트를 열어 달라고 왔으면 그 카드로 스크롤
  React.useEffect(() => {
    const id = sp.get("open");
    if (id) requestAnimationFrame(() => document.getElementById(`project-${id}`)?.scrollIntoView({ behavior: "smooth", block: "center" }));
  }, [sp]);
  // 처음 안내에서 '직접 입력'을 고르고 왔으면(?add=1) 입력 창을 바로 연다. 새로고침할 때 또 열리지 않게 주소에서는 뺀다
  const adding = sp.get("add") === "1";
  const [edit, setEdit] = React.useState<Project | null>(() => (adding ? blank(d.userId) : null));
  React.useEffect(() => { if (adding) router.replace("/career/experience", { scroll: false }); }, [adding, router]);
  const [ask, setAsk] = React.useState("");
  const [asked, setAsked] = React.useState<{ q: string; hits: ReturnType<typeof searchProjects> } | null>(null);

  /** 이 화면을 연 뒤에 끈 프로젝트. 스위치를 끄자마자 사라지지 않게, 다시 열 때까지 흐리게 둔다 */
  const [offNow, setOffNow] = React.useState<string[]>([]);
  const { run } = useIngest();

  const src = React.useCallback((p: Project) => projectSource(p, d.documents), [d.documents]);
  const all = d.projects;
  const applied = all.filter((p) => !p.archived);
  const hiddenCount = all.filter((p) => p.archived && !offNow.includes(p.id)).length;
  const counts = applied.reduce<Partial<Record<ProjectSource, number>>>((acc, p) => { const k = src(p); acc[k] = (acc[k] ?? 0) + 1; return acc; }, {});
  const inSource = all.filter((p) => source === "all" || src(p) === source);
  const isNew = (p: Project) => !!p.fresh || seen.includes(p.id);
  const freshCount = applied.filter((p) => p.fresh).length;
  let list = inSource.filter((p) => (!onlyNew || isNew(p)) && (showHidden || !p.archived || offNow.includes(p.id)) && (!q || [p.name, p.originalName, p.org, ...p.tools, ...p.aiTags].join(" ").toLowerCase().includes(q.toLowerCase())) && (!comp || p.competencies.includes(comp)));
  list = [...list].sort((a, b) => {
    const nf = Number(isNew(b)) - Number(isNew(a));
    if (nf) return nf;
    return sort === "이름순" ? a.name.localeCompare(b.name) : sort === "성과 많은 순" ? b.quantitative.length - a.quantitative.length : (b.period.end || b.updatedAt).localeCompare(a.period.end || a.updatedAt);
  });

  const places = inPlace(list, picks ? [] : openIds);

  const setArchived = (ids: string[], archived: boolean) => update((dd) => ({ projects: dd.projects.map((p) => (ids.includes(p.id) ? { ...p, archived } : p)) }));
  /** 만든 프로젝트는 모두 쓰고, 빼고 싶은 것만 스위치로 끈다. 지우지 않으니 언제든 다시 켠다 */
  const turn = (p: Project, on: boolean) => {
    setArchived([p.id], !on);
    setOffNow((ids) => (on ? ids.filter((id) => id !== p.id) : [...ids, p.id]));
    toast(on ? "프로젝트를 켰어요." : "프로젝트를 껐어요.", { description: on ? "경력기술서, 추천 직무, 면접 질문에 다시 써요." : "경력기술서, 추천 직무, 면접 질문에 쓰지 않아요. 지우지 않았어요." });
  };
  const pick = (id: string) => setPicks((ids) => ids && (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));
  // 고른 뒤 검색어나 필터를 바꿔 안 보이게 된 것은 건드리지 않는다
  const chosen = list.filter((p) => picks?.includes(p.id)), toHide = chosen.filter((p) => !p.archived), toShow = chosen.filter((p) => p.archived);
  /** 고른 것을 한꺼번에 끄거나 켠다. 여러 개를 끈 것은 목록에서 바로 감춘다 */
  const archivePicked = (targets: Project[], out: boolean) => {
    const ids = targets.map((p) => p.id);
    setArchived(ids, out);
    setPicks(null);
    setOffNow((now) => now.filter((id) => !ids.includes(id)));
    if (out) setShowHidden(false);
    toast(out ? `프로젝트 ${ids.length}개를 껐어요.` : `프로젝트 ${ids.length}개를 켰어요.`, { description: out ? "지우지 않았어요. ‘꺼 둔 프로젝트 보기’에서 다시 켤 수 있어요." : undefined, action: { label: "되돌리기", onClick: () => setArchived(ids, !out) } });
  };
  const toggleOpen = (p: Project) => {
    setOpenIds((ids) => (ids.includes(p.id) ? ids.filter((id) => id !== p.id) : [...ids, p.id]));
    if (p.fresh) { setSeen((ids) => [...ids, p.id]); upsert({ ...p, fresh: false }); }
  };
  const runAsk = (text: string) => {
    const t = text.trim();
    if (!t) return;
    setAsk(t);
    setAsked({ q: t, hits: searchProjects(t, applied) });
  };
  const openProject = (id: string) => {
    setOpenIds((ids) => (ids.includes(id) ? ids : [...ids, id]));
    requestAnimationFrame(() => document.getElementById(`project-${id}`)?.scrollIntoView({ behavior: "smooth", block: "center" }));
  };

  const menu = (p: Project) => (
    <Dropdown><DropdownTrigger asChild><Button size="icon-sm" variant="ghost" aria-label="더 보기" onClick={(e) => e.stopPropagation()}><MoreHorizontal /></Button></DropdownTrigger>
      <DropdownContent>
        <DropdownItem icon={<PenLine />} onSelect={() => setEdit(p)}>수정</DropdownItem>
        <DropdownItem icon={<Copy />} onSelect={() => { upsert({ ...p, id: uid("p"), name: `${p.name} (복제)`, updatedAt: new Date().toISOString() }); toast("프로젝트를 복제했어요."); }}>복제</DropdownItem>
        <DropdownItem icon={<Star />} onSelect={() => upsert({ ...p, starred: !p.starred })}>{p.starred ? "즐겨찾기 해제" : "즐겨찾기"}</DropdownItem>
        <DropdownSeparator />
        <DropdownItem danger icon={<Trash2 />} onSelect={() => { if (window.confirm("삭제하면 되돌릴 수 없어요. 경력기술서에서만 빼려면 스위치를 꺼 주세요. 삭제할까요?")) { remove(p.id); toast("삭제했어요."); } }}>삭제</DropdownItem>
      </DropdownContent>
    </Dropdown>
  );

  const power = (p: Project) => <span title={p.archived ? "꺼 둔 프로젝트예요. 켜면 경력기술서와 지원서에 써요" : "경력기술서와 지원서에 쓰고 있어요. 빼려면 끄세요"}><Switch checked={!p.archived} onCheckedChange={(on) => turn(p, on)} label={`${p.name} 경력기술서와 지원서에 쓰기`} /></span>;

  return (
    <div className="space-y-6">
      <div>
        <PageHeader
          title="내 경험"
          desc="자료를 한 번만 넣어 두면 프로젝트, 학력, 기술을 저절로 정리해서 경력기술서와 지원서에 써요."
        />
      </div>

      {!d.documents.some(doc => !doc.simulated) && <Callout tone="info" title="처음이라면 자료 한 개부터 시작하세요">
        경력기술서를 올리면 바로 분석해요. 끝나면 아래 프로젝트에서 핵심성과와 담당 역할이 맞는지 확인하세요. 파일 없이도 직접 추가할 수 있어요.
      </Callout>}
      <Materials />

      {/* 여기부터는 위 자료로 저절로 만든 프로젝트. 분석 단추가 없어서, 아래가 무엇인지 제목으로 나눠 알려 준다 */}
      <div id="project-archive" className="scroll-mt-24 border-t border-border-strong pt-7">
        <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
          <div className="min-w-0 flex-1 basis-[280px]">
            <h2 className="text-[20px] font-semibold tracking-tight">내 프로젝트 <span className="num text-primary">{applied.length}</span></h2>
            <p className="mt-1 text-[13px] text-fg-2" aria-live="polite">{run ? <span className="inline-flex items-center gap-1.5 text-primary"><Loader2 className="size-3.5 shrink-0 animate-spin" />자료를 읽고 있어요. 찾은 프로젝트가 여기에 하나씩 나타나요.</span>
              : all.length ? "위에 넣은 자료를 AI가 읽고 저절로 만든 프로젝트예요. 스위치를 끄면 경력기술서와 지원서에서 빠져요." : "위에 자료를 넣으면 AI가 읽고, 찾은 프로젝트를 여기에 저절로 만들어요."}</p>
          </div>
          <div className="flex gap-2">
            <Button size="sm" variant="secondary" onClick={() => setEdit(blank(d.userId))}><Plus />직접 추가</Button>
            {applied.length > 0 && <Link href="/studio/resume/write" className={buttonVariants({ size: "sm" })}><PenLine />경력기술서 쓰기</Link>}
          </div>
        </div>
      </div>

      <Card className="p-5">
        <div className="flex items-center gap-2 text-[15px] font-semibold"><MessageSquareText className="size-4 text-primary" /> 내 프로젝트에서 찾기</div>
        <p className="mt-1 text-[12px] text-muted">프로젝트의 글에서 낱말이 겹치는 곳을 찾아 보여 줘요. 없는 경력은 지어내지 않아요.</p>
        <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); runAsk(ask); }}>
          <Input type="search" value={ask} onChange={(e) => { setAsk(e.target.value); if (!e.target.value.trim()) setAsked(null); }} maxLength={120} placeholder="예: SQL을 쓴 경험" aria-label="찾을 내용" />
          <Button type="submit" disabled={!ask.trim()}><Search className="size-4" />찾기</Button>
        </form>
        <div className="mt-2 flex flex-wrap gap-1.5">{EXAMPLES.map((x) => { const on = asked?.q === x; return <Chip key={x} active={on} onClick={() => { if (on) { setAsk(""); setAsked(null); } else runAsk(x); }}>{x}</Chip>; })}</div>
        {asked && (
          <div className="mt-4 space-y-2">
            <p className="text-[13px] text-muted">{asked.hits.length ? <>‘{asked.q}’와 관련된 프로젝트 <b className="text-fg">{asked.hits.length}개</b>를 찾았어요.</> : "프로젝트에서 찾지 못했어요. 다른 낱말로 찾아보세요."}</p>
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

      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(freshCount > 0 || onlyNew) && <Chip active={onlyNew} onClick={() => setOnlyNew((v) => !v)}><Sparkles />NEW {freshCount}</Chip>}
          <Chip active={source === "all" && !onlyNew} onClick={() => { setSource("all"); setOnlyNew(false); }}>전체 {applied.length}</Chip>
          {(Object.keys(SOURCE_LABEL) as ProjectSource[]).map((k) => (
            <Chip key={k} active={source === k} onClick={() => setSource(k)}><span className="inline-flex items-center gap-1 [&_svg]:size-3.5">{SOURCE_ICON[k]}{SOURCE_LABEL[k]} {counts[k] ?? 0}</span></Chip>
          ))}
          <div className="ml-auto flex flex-wrap items-center gap-1.5">
            {hiddenCount > 0 && <Button size="xs" variant="secondary" onClick={() => setShowHidden((v) => !v)} aria-pressed={showHidden}>{showHidden ? <EyeOff /> : <Eye />}{showHidden ? "꺼 둔 프로젝트 감추기" : `꺼 둔 프로젝트 보기 ${hiddenCount}`}</Button>}
            {!picks && list.length > 1 && <Button size="xs" variant="secondary" onClick={() => setPicks([])}><CheckSquare />여러 개 한 번에 끄기</Button>}
          </div>
        </div>
        {showHidden && hiddenCount > 0 && <p className="text-[12px] text-muted">꺼 둔 프로젝트는 나와의 적합도, 추천 직무, 지원서, 면접 질문에 쓰지 않아요. 지우지 않고 그대로 보관해요.</p>}
        <div className="flex flex-col gap-2 md:flex-row">
          <div className="relative flex-1"><Search className="absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted" /><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="프로젝트명, 기술, 태그 검색" className="pl-10" aria-label="프로젝트 검색" /></div>
          <NativeSelect value={comp} onChange={(e) => setComp(e.target.value as CompetencyKey)} className="md:w-[200px]" aria-label="역량 필터"><option value="">모든 역량</option>{COMPETENCY_KEYS.map((k) => <option key={k} value={k}>{COMPETENCIES[k].label}</option>)}</NativeSelect>
          <NativeSelect value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} className="md:w-[150px]" aria-label="정렬"><option>최신순</option><option>성과 많은 순</option><option>이름순</option></NativeSelect>
          <Segmented value={view} onChange={setView} options={[{ value: "card", label: <><LayoutGrid />카드</> }, { value: "list", label: <><List />리스트</> }]} />
        </div>
      </div>

      {picks && (
        <div className="sticky top-20 z-20 flex flex-wrap items-center gap-2 rounded-[12px] border border-primary/40 bg-surface px-3.5 py-2.5 shadow-[var(--shadow-sm)]" role="toolbar" aria-label="고른 프로젝트">
          <span className="mr-auto text-[13px] font-semibold" aria-live="polite">{chosen.length ? `${chosen.length}개 골랐어요` : "끌 프로젝트를 모두 눌러 주세요"}</span>
          <Button size="xs" variant="ghost" onClick={() => setPicks(chosen.length === list.length ? [] : list.map((p) => p.id))}>{chosen.length === list.length ? "모두 풀기" : "모두 고르기"}</Button>
          {toShow.length > 0 && <Button size="xs" variant="secondary" onClick={() => archivePicked(toShow, false)}><Power />다시 켜기 {toShow.length}</Button>}
          {(toHide.length > 0 || !toShow.length) && <Button size="xs" disabled={!toHide.length} onClick={() => archivePicked(toHide, true)}><PowerOff />끄기{toHide.length > 0 && ` ${toHide.length}`}</Button>}
          <Button size="xs" variant="ghost" onClick={() => setPicks(null)}>그만두기</Button>
        </div>
      )}

      {list.length === 0 ? (
        <Card><Empty icon={<Sig mood="thinking" size={60} />}
          title={inSource.length && !q && !comp ? "프로젝트를 모두 꺼 두었어요." : all.length ? "조건에 맞는 프로젝트가 없어요." : "아직 프로젝트가 없어요."}
          desc={inSource.length && !q && !comp ? "'꺼 둔 프로젝트 보기'를 누르면 다시 켤 수 있어요." : all.length ? "검색어나 필터를 바꿔 보세요." : "위에 텍스트가 있는 경력기술서를 등록하거나, 프로젝트를 직접 추가하세요."}
          action={!all.length ? <Button size="sm" onClick={() => setEdit(blank(d.userId))}><Plus />직접 추가</Button> : undefined} /></Card>
      ) : view === "card" ? (
        <div className="grid gap-3 md:grid-cols-2">
          {list.map((p) => {
            const s = src(p);
            const open = !picks && openIds.includes(p.id), picked = !!picks?.includes(p.id);
            const miss = p.aiTags.includes(DRAFT_TAG) ? missingFormat(p) : [];
            const docs = p.evidence.map((id) => d.documents.find((x) => x.id === id)).filter(Boolean) as typeof d.documents;
            return (
              <Card key={p.id} id={`project-${p.id}`} style={{ "--o": places[p.id] } as React.CSSProperties} className={cn("relative p-4 transition md:order-(--o)", open && "md:col-span-2", p.archived && "border-dashed opacity-55", p.fresh && !p.archived && !picks && "border-primary/50 ring-2 ring-[var(--ring)]", picked && "border-primary bg-primary-surface/40 opacity-100")}>
                {!picks && <div className="absolute top-3 right-3 flex items-center gap-1">{power(p)}{menu(p)}</div>}
                <button onClick={() => (picks ? pick(p.id) : toggleOpen(p))} className={cn("flex w-full items-start gap-3 text-left", picks ? "pr-2" : "pr-[84px]")} {...(picks ? { role: "checkbox", "aria-checked": picked } : { "aria-expanded": open })}>
                  {picks && <PickMark on={picked} />}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge tone={s === "github" ? "dark" : s === "notion" ? "outline" : s === "manual" ? "neutral" : "info"} className="[&_svg]:size-3">{SOURCE_ICON[s]}{SOURCE_LABEL[s]}</Badge>
                      {p.archived && <Badge tone="neutral" size="sm">꺼 둠</Badge>}
                      {p.fresh && <Badge tone="success" size="sm">NEW</Badge>}
                      {miss.length > 0 && <Badge tone="warning" size="sm">확인 필요 {miss.length}</Badge>}
                      {p.starred && <Star className="size-3.5 fill-warning text-warning" />}
                    </div>
                    <div className="mt-1.5 text-[15px] leading-snug font-semibold">{p.name}</div>
                    <div className="mt-1 text-[12px] text-muted">{[p.org || null, period(p), p.quantitative.length ? `정량 성과 ${p.quantitative.length}개` : "정량 성과 없음"].filter(Boolean).join(" · ")}</div>
                    {!open && <p className="mt-2 line-clamp-2 text-[13px] text-fg-2">{linesOf(p.outcome).join(" · ") || p.purpose || "본문에서 내용을 찾지 못했어요. 펼쳐서 직접 채워 주세요."}</p>}
                    {!open && p.competencies.length > 0 && <div className="mt-2 flex flex-wrap gap-1">{p.competencies.slice(0, 4).map((c) => <span key={c} className="rounded-[5px] bg-surface-2 px-1.5 py-0.5 text-[11px] text-fg-2">{compLabel(c)}</span>)}</div>}
                  </div>
                  {!picks && <ChevronDown className={cn("mt-1 size-4 shrink-0 text-muted transition", open && "rotate-180")} aria-hidden />}
                </button>
                {open && (
                  <div className="mt-4 grid gap-5 border-t border-border pt-4 text-[14px] lg:grid-cols-[1fr_340px]">
                    <div className="space-y-4">
                      {miss.length > 0 && <Callout tone="warning" title="자료에서 찾지 못한 칸">{miss.join(" · ")} — 직접 채우면 적합도 분석과 면접 질문이 정확해져요. <button className="font-medium text-primary underline-offset-4 hover:underline" onClick={() => setEdit(p)}>지금 채우기</button></Callout>}
                      <ProjectSheet sheet={sheetOf(p)} />
                      {(p.purpose || p.problem || p.process || p.quantitative.length > 0 || p.qualitative.length > 0) && (
                        <details className="rounded-[10px] border border-border px-3.5 py-2.5">
                          <summary className="cursor-pointer text-[13px] font-medium text-fg-2">배경과 과정 자세히 보기</summary>
                          <div className="mt-3 space-y-3 text-[13px]">
                            {([["프로젝트 목적", p.purpose], ["문제 상황", p.problem], ["해결 과정", p.process]] as const).filter(([, v]) => v).map(([k, v]) => <div key={k}><div className="text-[12px] font-semibold text-muted">{k}</div><p className="mt-0.5 leading-relaxed whitespace-pre-line">{v}</p></div>)}
                            {(p.quantitative.length > 0 || p.qualitative.length > 0) && <div><div className="text-[12px] font-semibold text-muted">정량 / 정성 성과</div><div className="mt-1 flex flex-wrap gap-1">{p.quantitative.map((x) => <Badge key={x} tone="success">{x}</Badge>)}{p.qualitative.map((x) => <Badge key={x}>{x}</Badge>)}</div></div>}
                            {p.competencies.length > 0 && <div><div className="text-[12px] font-semibold text-muted">관련 역량</div><div className="mt-1 flex flex-wrap gap-1">{p.competencies.map((c) => <Badge key={c} tone="primary">{compLabel(c)}</Badge>)}</div></div>}
                          </div>
                        </details>
                      )}
                      <div className="flex flex-wrap gap-2 pt-1"><Button size="sm" onClick={() => setEdit(p)}><PenLine />내용 수정</Button>{!p.archived && <Link href={`/interview/practice?mode=projects&projects=${p.id}`}><Button size="sm" variant="secondary"><Mic />이 프로젝트로 면접 연습</Button></Link>}{p.link && /^https?:/.test(p.link) && <a href={p.link} target="_blank" rel="noreferrer"><Button size="sm" variant="secondary">원본 열기<ExternalLink /></Button></a>}</div>
                    </div>
                    <div className="space-y-4">
                      <div><div className="text-[12px] font-semibold text-muted">근거 자료</div>
                        <ul className="mt-1.5 space-y-1">{docs.map((doc) => <li key={doc.id} className="flex items-center gap-2 rounded-[8px] bg-surface-2 px-2.5 py-1.5 text-[12px]"><FileText className="size-3.5 text-muted" /><Link href={`/career/experience?open=${encodeURIComponent(p.id)}&doc=${encodeURIComponent(doc.id)}#career-materials`} className="min-w-0 truncate text-primary hover:underline">{doc.title ?? doc.name}</Link><span className="ml-auto shrink-0 text-muted">{doc.status === "링크" && !doc.readAt ? "링크 주소" : doc.simulated ? "예시 자료" : doc.kind}</span></li>)}{!docs.length && <li className="text-[12px] text-warning">근거 자료 없음 — 면접에서 증빙을 물을 수 있어요.</li>}</ul>
                      </div>
                      <div className="rounded-[10px] border border-border p-3"><p className="text-[13px] leading-relaxed text-fg-2">지원할 공고를 넣으면 이 경험을 그 공고에 맞는 말로 다시 써요.</p><Link href="/studio/resume/write" className="mt-1.5 inline-flex items-center gap-1 text-[13px] font-medium text-primary hover:underline"><PenLine className="size-3.5" />경력기술서로 가기</Link></div>
                    </div>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      ) : (
        <Card className="overflow-x-auto"><table className="w-full min-w-[820px] text-[13px]"><thead><tr className="border-b border-border text-left text-[12px] text-muted">{["프로젝트", "출처", "기간", "담당 역할", "정량 성과", "지원서 사용", ""].map((h) => <th key={h} className="px-4 py-2.5 font-medium">{h}</th>)}</tr></thead>
          <tbody>{list.map((p) => <tr key={p.id} className={cn("cursor-pointer border-b border-border last:border-0 hover:bg-surface-2/40", p.archived && "opacity-55", picks?.includes(p.id) && "bg-primary-surface/40 opacity-100")} onClick={() => { if (picks) { pick(p.id); return; } setView("card"); openProject(p.id); }}>
            <td className="px-4 py-3 font-medium">{picks && <input type="checkbox" className="mr-2.5 size-4 align-[-3px] accent-[var(--primary)]" checked={picks.includes(p.id)} onChange={() => pick(p.id)} onClick={(e) => e.stopPropagation()} aria-label={`${p.name} 고르기`} />}{p.name}{p.archived && <Badge tone="neutral" size="sm" className="ml-1.5">꺼 둠</Badge>}{p.aiTags.includes(DRAFT_TAG) && missingFormat(p).length > 0 && <Badge tone="warning" size="sm" className="ml-1.5">확인 필요</Badge>}</td>
            <td className="px-4 py-3 text-fg-2">{SOURCE_LABEL[src(p)]}</td>
            <td className="num px-4 py-3 text-muted">{period(p)}</td>
            <td className="max-w-[200px] truncate px-4 py-3 text-fg-2">{p.role || "-"}</td>
            <td className="px-4 py-3">{p.quantitative[0] ?? "-"}</td>
            <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>{!picks && power(p)}</td>
            <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>{!picks && menu(p)}</td>
          </tr>)}</tbody></table></Card>
      )}

      <Dialog open={!!edit} onOpenChange={(o) => !o && setEdit(null)}>
        {edit && <DialogContent title={d.projects.some((p) => p.id === edit.id) ? "프로젝트 수정" : "프로젝트 추가"} desc="실제로 수행한 내용만 적어 주세요. AI는 이 데이터 범위 안에서만 표현을 바꿔요." size="lg"><ProjectForm value={edit} onCancel={() => setEdit(null)} onSave={(p) => {
          // 사람이 담당 역할과 핵심성과를 채우면 'AI 초안' 표시를 뗀다
          const done = !missingFormat(p).filter((m) => m === "담당 역할" || m === "핵심성과").length;
          upsert(done ? { ...p, aiTags: p.aiTags.filter((t) => t !== DRAFT_TAG) } : p);
          setEdit(null); toast.success("저장했어요.");
        }} /></DialogContent>}
      </Dialog>
    </div>
  );
}
