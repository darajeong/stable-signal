"use client";
/**
 * 경력기술서 (한 화면)
 * - 위: 낼 공고. 공고 검색, 링크·본문, PDF·그림으로 넣으면 맞는 프로젝트를 고르고, 다듬기 창에서 전후를 비교해 어느 글을 쓸지 고른다. 공고 없이 쓰는 기본 경력기술서도 있다
 * - 바로 가기 메뉴: 문서의 부분으로 바로 가고, 지금 보는 부분을 알려 준다
 * - 왼쪽: 문서에 넣을 것과 순서. 처음에는 모두 켜져 있다
 * - 오른쪽: 내려받을 문서 그대로. 글을 누르면 그 자리에서 바로 고친다. 프로젝트를 누르면 아래에 AI에게 부탁하는 칸이 펼쳐진다. 질문과 제안은 문서에 들어가지 않는다
 * - 내보내기: PDF, Word, 내 노션, 복사, 문서 보관함
 */
import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Archive, ChevronDown, ClipboardCopy, Download, FileDown, FileText, FolderPlus, NotebookPen } from "lucide-react";
import { toast } from "sonner";
import { Card, Empty, PageHeader } from "@/components/ui/primitives";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dropdown, DropdownContent, DropdownItem, DropdownSeparator, DropdownTrigger } from "@/components/ui/overlay";
import { Sig } from "@/components/brand/sig";
import { ImportFactsDialog, type FactsPatch } from "@/components/career/import-facts-dialog";
import { NotionSend } from "@/components/career/notion-send";
import { useFillFacts, useHistory } from "@/components/career/use-history";
import { IntroEditDialog } from "@/components/studio/intro-edit";
import { PostingBar } from "@/components/studio/posting-bar";
import { RefineDialog, type RefineAsk } from "@/components/studio/refine-dialog";
import { SheetNav } from "@/components/studio/sheet-nav";
import { SheetOutline } from "@/components/studio/sheet-outline";
import { SheetPaper } from "@/components/studio/sheet-paper";
import { useCareerSheet } from "@/components/studio/use-career-sheet";
import type { IntroPart } from "@/features/career-intro";
import { recentFirst, type RowKey } from "@/features/career-rows";
import { adoptRolePlan, finalParts, hiddenParts, isOn, plainText, sheetTargets, sortProjects, statusOf } from "@/features/career-sheet";
import { RESUME_FACTS } from "@/features/profile-facts";
import { blocksToHtml } from "@/features/resume";
import type { KpiAi } from "@/features/site-ai/client";
import { useSiteAi } from "@/features/site-ai/use-site-ai";
import { exportDocx, exportPdf } from "@/lib/export";
import { uid } from "@/lib/utils";
import { useData, useUserData } from "@/stores/data";
import type { Resume } from "@/types";

export default function CareerSheetPage() {
  return <React.Suspense><Route /></React.Suspense>;
}
function Route() {
  const { d } = useUserData();
  return <CareerSheet key={d.userId} />;
}

function CareerSheet() {
  const { d, user } = useUserData();
  const update = useData((s) => s.update), saveResume = useData((s) => s.saveResume), setProfile = useData((s) => s.setProfile);
  const sp = useSearchParams(), path = usePathname(), router = useRouter();
  const [open, setOpen] = React.useState<string | null>(null);
  const [editing, setEditing] = React.useState<IntroPart | "paste" | null>(null);
  const [importing, setImporting] = React.useState(false);
  const [notion, setNotion] = React.useState(false);
  const [saving, setSaving] = React.useState("");
  const [refine, setRefine] = React.useState<RefineAsk | null>(null);
  const paper = React.useRef<HTMLDivElement>(null);
  // 이 화면을 열면 자료에서 학력과 회사를 미리 찾아 둔다. 불러오기 창을 열었을 때 기다리지 않게 한다
  const { looking } = useHistory();
  useFillFacts(looking);

  React.useEffect(() => { if (adoptRolePlan(useData.getState().byUser[d.userId] ?? {})) update((u) => adoptRolePlan(u) ?? {}); }, [d.userId, update]);

  const asked = sp.get("job") ? `job:${sp.get("job")}` : sp.get("record") ? `record:${sp.get("record")}` : "";
  const wanted = asked || d.careerTarget || "";
  const targets = React.useMemo(() => sheetTargets(d, wanted), [d, wanted]);
  const target = targets.find((t) => t.key === wanted); // 고른 공고가 지워졌으면 공고 없이 본다
  const kpi = useSiteAi<KpiAi>("kpi", target?.role ? { target_role: target.role.slice(0, 100) } : null);
  const kpis = React.useMemo(() => kpi.data?.kpis.map((k) => k.name) ?? [], [kpi.data]);
  const sheet = useCareerSheet(target, kpis);
  const { plan, items, match, matching, noMatch, run } = sheet;

  // 공고를 처음 고르면 저절로 읽고 맞는 프로젝트를 고른다. 다듬는 것은 창에서 골라 시작한다
  const read = !!target?.posting && !plan.match && !matching && !noMatch && !run;
  React.useEffect(() => {
    if (!read) return;
    void match();
  }, [read, match]);

  const projects = sortProjects(d.projects.filter((p) => !p.archived), plan), shown = projects.filter((p) => isOn(plan, p.id));
  const left = shown.filter((p) => !plan.items[p.id]).map((p) => p.id);
  const hide = hiddenParts(plan);
  const parts = finalParts({ name: user.name, target, totalYears: d.profile.totalYears, projects: shown, items, facts: d.profile, hide });
  const lines = parts.flatMap((part) => part.lines), html = blocksToHtml(lines);
  const title = [user.name, target?.label, "경력기술서"].filter(Boolean).join("_").replace(/[\\/:*?"<>|·\s]+/g, "_");
  const unread = shown.filter((p) => statusOf(p, items[p.id]) !== "작성 완료");

  const pick = (key: string) => {
    setOpen(null);
    update(() => ({ careerTarget: key }));
    // 처음 고른 공고면 맞는 프로젝트를 고르는 것부터 창에서 이어 보여 준다
    if ((key.startsWith("job:") || key.startsWith("record:")) && !d.careerSheets?.[key]?.match) setRefine({ view: "pick" });
    if (asked) router.replace(path, { scroll: false });
  };
  const show = (id: string) => { setOpen(id); setTimeout(() => document.getElementById(`sheet-${id}`)?.scrollIntoView({ behavior: "smooth", block: "start" }), 60); };
  const write = (id: string, ask?: { text: string; mine: boolean }) => { setRefine({ view: "result", ids: [id] }); void sheet.write([id], ask); };
  const next = () => { const at = unread.findIndex((p) => p.id === open); show(unread[(at + 1) % unread.length].id); };

  const takeFacts = (patch: FactsPatch, count: number) => {
    const before = Object.fromEntries(Object.keys(patch).map((k) => [k, d.profile[k as keyof FactsPatch]])) as FactsPatch;
    const rows = Object.fromEntries((["education", "work", "learned"] as RowKey[]).flatMap((k) => (patch[k] ? [[k, recentFirst(k, patch[k])]] : [])));
    setProfile({ ...patch, ...rows });
    toast.success(`자료에서 ${count}개를 넣었어요.`, { action: { label: "되돌리기", onClick: () => setProfile(before) } });
  };
  const take = async (label: string, action: () => Promise<void>) => {
    if (saving) return;
    setSaving(label);
    try { await action(); toast.success(`${label} 파일을 내려받았어요.`); } catch { toast.error(`${label} 파일을 만들지 못했어요. 잠시 뒤 다시 해 주세요.`); } finally { setSaving(""); }
  };
  const copy = async () => { try { await navigator.clipboard.writeText(plainText(lines)); toast.success("전체 내용을 복사했어요."); } catch { toast.error("복사하지 못했어요. 브라우저에서 복사를 허용해 주세요."); } };
  /** 문서 보관함에 저장한다. 같은 공고로 저장한 문서가 있으면 전 내용을 버전에 남기고 바꾼다 */
  const keep = () => {
    const custom = target?.custom ?? (target?.role ? { companyName: "희망 직무", jobTitle: target.role } : undefined);
    const list = d.resumes.filter((r) => r.kind === "경력기술서");
    const same = target ? list.find((r) => (target.jobId ? r.jobId === target.jobId : r.custom && r.custom.companyName === custom?.companyName && r.custom.jobTitle === custom.jobTitle)) : list.find((r) => !r.jobId && !r.custom);
    let id = same?.id;
    if (same) { saveResume(same.id, same.html, "저장하기 전 내용", "직접 수정"); saveResume(same.id, html, "경력기술서에서 저장", "직접 수정"); }
    else {
      const now = new Date().toISOString();
      id = target ? uid("resume") : `resume-${d.userId}-master`;
      const doc: Resume = { id, userId: d.userId, title: target ? `${target.label.replace(" · ", " ")} 경력기술서` : "기본 경력기술서", ...(target?.jobId ? { jobId: target.jobId, applicationId: d.applications.find((a) => a.jobId === target.jobId)?.id } : { custom }), kind: "경력기술서", html, updatedAt: now, versions: [{ id: uid("ver"), label: "경력기술서에서 저장", createdAt: now, html, source: "원본" }] };
      update((u) => ({ resumes: [...u.resumes, doc] }));
    }
    // 다듬은 이름을 남겨, 문서에서 어느 프로젝트인지 알아볼 수 있게 한다
    update((u) => ({ projects: u.projects.map((p) => { const name = items[p.id]?.name; return name && name !== p.name && shown.some((x) => x.id === p.id) ? { ...p, titles: [...new Set([...(p.titles ?? []), name])] } : p; }) }));
    toast.success("문서 보관함에 저장했어요.", { action: { label: "열기", onClick: () => router.push(`/studio/resume?doc=${encodeURIComponent(id!)}${target?.jobId ? `&job=${encodeURIComponent(target.jobId)}` : ""}`) } });
  };

  if (!projects.length) return (
    <div>
      <PageHeader title="경력기술서" desc="내 경험에 넣은 자료로 써요. 있는 사실만 쓰고, 모자란 것은 물어봐요." />
      <Card><Empty icon={<Sig mood="thinking" size={56} />} title="아직 등록된 프로젝트가 없어요." desc="내 경험에 자료를 넣으면 프로젝트가 만들어지고, 그 내용으로 경력기술서를 써요." action={<Link href="/career/experience" className={buttonVariants({})}><FolderPlus />자료 넣으러 가기</Link>} /></Card>
    </div>
  );
  return (
    <div>
      <PageHeader title="경력기술서" desc="내 경험에 넣은 자료로 써요. 글을 누르면 바로 고칠 수 있고, 다른 곳을 누르면 저장돼요." actions={
        <Dropdown>
          <DropdownTrigger asChild><Button loading={!!saving} disabled={!!saving}>{!saving && <Download />}내보내기<ChevronDown /></Button></DropdownTrigger>
          <DropdownContent>
            <DropdownItem icon={<FileDown />} onSelect={() => void take("PDF", () => exportPdf(paper.current!, title))}>PDF로 받기</DropdownItem>
            <DropdownItem icon={<FileText />} onSelect={() => void take("Word", () => exportDocx(title, lines, title))}>Word로 받기</DropdownItem>
            <DropdownItem icon={<NotebookPen />} onSelect={() => setNotion(true)}>노션에 넣기</DropdownItem>
            <DropdownItem icon={<ClipboardCopy />} onSelect={() => void copy()}>전체 복사</DropdownItem>
            <DropdownSeparator />
            <DropdownItem icon={<Archive />} onSelect={keep}>문서 보관함에 저장</DropdownItem>
          </DropdownContent>
        </Dropdown>
      } />
      <PostingBar targets={targets} target={target} sheet={sheet} left={left} shown={shown.length} made={shown.filter((p) => plan.items[p.id]?.madeAt).length} onPick={pick} onRefine={setRefine} />
      <SheetNav parts={parts} />
      <div className="mt-5 grid grid-cols-[minmax(0,1fr)] items-start gap-5 lg:grid-cols-[320px_minmax(0,1fr)]">
        <SheetOutline projects={projects} sheet={sheet} hasPosting={!!target?.posting} looking={looking} onEdit={setEditing} onImport={() => setImporting(true)} onOpen={show} />
        <div className="min-w-0 space-y-3">
          {unread.length > 0 && shown.length > 0 && <p className="flex flex-wrap items-center gap-x-2 px-1 text-[13px] text-fg-2"><span>내기 전에 읽어 볼 프로젝트가 <b className="num font-semibold text-fg">{unread.length}</b>개 있어요.</span><button type="button" className="font-medium text-primary hover:underline" onClick={next}>{open ? "다음 것 보기" : "하나씩 보기"}</button></p>}
          <SheetPaper parts={parts} projects={shown} sheet={sheet} target={target} looking={looking} open={open} onOpen={setOpen} onWrite={write} onCompare={(id) => setRefine({ view: "result", ids: [id] })} onPaste={(["certificates", "activities"] as const).every((x) => !d.profile[x]?.length && !hide.includes(x)) ? () => setEditing("paste") : undefined} />
        </div>
      </div>
      <RefineDialog ask={refine} onAsk={setRefine} projects={projects} sheet={sheet} target={target} onShow={show} />
      <IntroEditDialog part={editing} onPart={setEditing} />
      <ImportFactsDialog key={importing ? "open" : "closed"} open={importing} onOpenChange={setImporting} keys={RESUME_FACTS} current={d.profile} onApply={takeFacts} desc="내 경험에 올린 자료를 모두 비교해서 찾았어요. 경력기술서에 넣을 것만 골라 주세요." />
      <NotionSend open={notion} onOpenChange={setNotion} title={title.replaceAll("_", " ")} lines={lines.slice(1)} />
      <div className="pointer-events-none fixed top-0 -left-[10000px]" aria-hidden><div ref={paper} className="force-light ss-prose w-[794px] bg-white p-12" dangerouslySetInnerHTML={{ __html: html }} /></div>
    </div>
  );
}
