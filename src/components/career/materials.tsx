"use client";
/**
 * 내 경험 위쪽 '재료' 칸: 파일 올리기, 노션·깃허브 링크 한 줄씩, 올린 자료 목록(접기).
 * 분석 단추는 없다. 넣으면 바로 읽고, 화면을 열 때 바뀐 링크가 있으면 그 부분만 다시 읽는다 (언제 읽을지는 features/ingest.ts isDue).
 * 자료를 빼면 이 자료에서 만든 프로젝트도 뺄지 묻는다.
 */
import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { get as idbGet } from "idb-keyval";
import { ChevronDown, ExternalLink, Eye, FileText, GitBranch as Github, Image as ImageIcon, NotebookPen, Trash2, UploadCloud } from "lucide-react";
import type { CareerDocument, DocKind } from "@/types";
import { useData, useUserData } from "@/stores/data";
import { Badge, Input, NativeSelect, Progress, SimBadge } from "@/components/ui/primitives";
import { Switch } from "@/components/ui/overlay";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/overlay";
import { useIngest } from "@/components/career/use-ingest";
import { NotionDialog, useNotionLink } from "@/components/career/notion-link";
import { canAnalyze, isDue, isRead } from "@/features/ingest";
import { docSource, linkKind, linkName, NOT_SHARED, type LinkKind } from "@/features/read-link";
import { cn, fmtDateTime } from "@/lib/utils";
import { toast } from "sonner";

const KINDS: DocKind[] = ["이력서", "경력기술서", "자기소개서", "포트폴리오", "프로젝트 기획서", "자격증", "교육 자료", "기타"];
const KIND_LABEL: Partial<Record<DocKind, string>> = { "Notion 링크": "아직 안 정함", "GitHub 링크": "아직 안 정함" }; // 읽기 전의 링크. 읽고 나면 AI가 종류를 고른다
const SOURCE = { notion: "노션", github: "깃허브" };
const nameOf = (doc: CareerDocument) => doc.title ?? (doc.url ? linkName(doc.url) : doc.name);
const size = (b: number) => (b > 1e6 ? `${(b / 1e6).toFixed(1)}MB` : b ? `${Math.max(1, Math.round(b / 1e3))}KB` : "-");
/** 링크는 파일이 아니라서 크기가 없다. 읽어 온 글의 크기를 보여 준다 */
const bytes = (doc: CareerDocument) => doc.size || (doc.url && doc.extractedText ? new TextEncoder().encode(doc.extractedText).length : 0);
const icon = (doc: CareerDocument) => docSource(doc) === "github" ? <Github className="size-4 text-muted" /> : docSource(doc) === "notion" ? <NotebookPen className="size-4 text-muted" /> : doc.mime.startsWith("image") ? <ImageIcon className="size-4 text-muted" /> : <FileText className="size-4 text-muted" />;

/** 링크 칸. 저장해 둔 내 링크가 있으면 바로가기가 그곳을, 없으면 첫 화면을 연다 */
const LINKS: { kind: LinkKind; name: string; icon: React.ReactNode; hint: string; home: string }[] = [
  { kind: "notion", name: "노션", icon: <NotebookPen />, hint: "노션 페이지 링크", home: "https://www.notion.so" },
  { kind: "github", name: "깃허브", icon: <Github />, hint: "https://github.com/내아이디", home: "https://github.com" },
];

/** 넣은 자료가 쓰이는 곳. 실제로 쓰는 화면만 적는다. note: 저절로 들어가는지, 빼거나 고르려면 어디를 누르는지 */
const USES: { what: string; where: { name: string; href: string }[]; note: string }[] = [
  { what: "프로젝트가", where: [{ name: "경력기술서", href: "/studio/resume/write" }, { name: "자기소개서", href: "/studio/cover-letter" }, { name: "면접 연습", href: "/interview/practice" }, { name: "추천 공고", href: "/jobs?reco=1" }], note: "저절로 들어가요. 자료를 통째로 빼려면 바로 아래 ‘올린 자료’에서 스위치를 끄고, 프로젝트 하나만 빼려면 ‘내 프로젝트’에서 체크해 숨기세요." },
  { what: "학력·회사·강점·자격증이", where: [{ name: "경력기술서", href: "/studio/resume/write" }, { name: "내 프로필", href: "/career/profile?import=1" }], note: "경력기술서는 빈 칸에만 저절로 들어가요. 직접 고르려면 ‘자료에서 불러오기’를 눌러 맞는 것만 고르세요." },
];
/** 큰 화면에서 자료 한 줄의 칸 너비. 칸을 고르게 벌려 오른쪽 끝에 몰리지 않게 한다 */
const COLS = "lg:grid lg:grid-cols-[minmax(0,2.6fr)_minmax(136px,1.2fr)_minmax(116px,1fr)_minmax(84px,.8fr)_minmax(56px,.5fr)_minmax(76px,.7fr)_68px] lg:gap-x-5";

type Tone = "primary" | "error" | "success" | "neutral" | "warning";
function stateOf(doc: CareerDocument, busy: boolean): { label: string; tone: Tone } {
  if (busy) return { label: "분석 중", tone: "primary" };
  if (doc.failed && canAnalyze(doc)) return isRead(doc) ? { label: "일부만 읽음", tone: "warning" } : { label: "읽지 못함", tone: "error" };
  if (isRead(doc)) return { label: "분석 완료", tone: "success" };
  if (doc.status === "추출 실패") return { label: "읽지 못함", tone: "error" };
  return canAnalyze(doc) ? { label: "분석 전", tone: "warning" } : { label: "보관만", tone: "neutral" };
}

export function Materials() {
  const { d } = useUserData();
  const focusDoc = useSearchParams().get("doc");
  const update = useData((s) => s.update);
  const { uploadFiles, addLink, removeDoc, analyze, toggleUse, setKind, onlyFrom, busy, run } = useIngest();
  const notion = useNotionLink();
  const [connecting, setConnecting] = React.useState(false);
  const [drag, setDrag] = React.useState(false);
  const [typed, setTyped] = React.useState<Record<LinkKind, string>>({ notion: "", github: "" });
  const waiting = d.documents.filter((x) => x.inUse && !x.simulated && canAnalyze(x) && !isRead(x) && !x.failed);
  const read = d.documents.filter((x) => isRead(x) && !x.failed).length;
  const unread = d.documents.filter((x) => x.inUse && !x.simulated && !!x.failed && !isRead(x) && !busy.includes(x.id)).length;
  // 노션을 연결하기 전에는 노션 링크를 읽을 수 없다. 못 읽을 자료를 세어 두고 먼저 연결하도록 알린다
  const locked = (doc: CareerDocument) => docSource(doc) === "notion" && !notion.on;
  const blocked = waiting.filter(locked).length;
  // 새로 넣은 자료, 바뀌었는지 볼 때가 된 링크를 저절로 읽는다. 노션 연결을 아직 모르면 기다린다
  React.useEffect(() => {
    const go = () => {
      const due = d.documents.filter((x) => isDue(x) && !(docSource(x) === "notion" && !notion.on));
      if (due.length) void analyze(due.map((x) => x.id));
    };
    go();
    // 덜 읽힌 자료가 있으면 화면을 열어 둔 채로도 때가 되면 이어서 읽는다
    if (!d.documents.some((x) => x.inUse && x.failed && (x.tries || x.waitUntil))) return;
    const timer = setInterval(go, 60_000);
    return () => clearInterval(timer);
  }, [d.documents, notion.on, analyze]);
  const [opened, setOpenList] = React.useState<boolean | null>(null);
  const openList = opened ?? (!!focusDoc || waiting.length > 0 || unread > 0); // 직접 여닫기 전에는 볼 자료나 아직 분석하지 않은 자료가 있으면 펼쳐 둔다
  const upload = (files: FileList) => { setOpenList(true); void uploadFiles(files); };
  /** 칸에 적어 둔 링크를 자료로 넣는다. 노션을 아직 연결하지 않았으면 바로 연결 안내를 연다 */
  const put = (kind: LinkKind) => {
    const url = typed[kind].trim();
    if (!url || !addLink(url)) return;
    setTyped((t) => ({ ...t, [kind]: "" })); setOpenList(true);
    if (linkKind(url) === "notion" && notion.signedIn && notion.known && !notion.on) setConnecting(true);
  };
  /** 노션을 막 연결했으면 막혀 있던 노션 링크를 다시 읽을 수 있게 한다 */
  const connected = () => {
    update((dd) => ({ documents: dd.documents.map((x) => (docSource(x) === "notion" && x.failed ? { ...x, failed: undefined } : x)) }));
    void notion.refresh();
  };
  const [preview, setPreview] = React.useState<{ doc: CareerDocument; url?: string } | null>(null);
  const [removing, setRemoving] = React.useState<CareerDocument | null>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const madeFrom = (id: string) => d.projects.filter((p) => p.evidence.includes(id) && !p.archived).length;
  const onlyHere = (id: string) => { const only = onlyFrom(id); return d.projects.filter((p) => !p.archived && only(p.evidence)).length; };

  const open = async (doc: CareerDocument) => {
    if (doc.url) { window.open(doc.url, "_blank", "noopener"); return; }
    let url: string | undefined;
    try { const blob = await idbGet<Blob>(`ss-file-${d.userId}-${doc.id}`); if (blob) url = URL.createObjectURL(blob); } catch { /* ignore */ }
    setPreview({ doc, url });
  };
  const doRemove = async (withProjects: boolean) => {
    if (!removing) return;
    const n = onlyHere(removing.id);
    await removeDoc(removing, withProjects);
    toast(withProjects && n ? `자료를 지우고 프로젝트 ${n}개를 숨겼어요.` : "자료를 지웠어요.", { description: withProjects && n ? "프로젝트는 지우지 않았어요. 아래 '숨긴 프로젝트 보기'에서 체크를 풀면 다시 나와요." : undefined });
    setRemoving(null);
  };

  return (
    <section id="career-materials" aria-label="자료 올리기" className="scroll-mt-24">
      <div className="overflow-hidden rounded-[14px] border border-border bg-surface">
        <div className="p-4 pb-3">
          <div
            onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
            onDrop={(e) => { e.preventDefault(); setDrag(false); upload(e.dataTransfer.files); }}
            onClick={() => inputRef.current?.click()} role="button" tabIndex={0} onKeyDown={(e) => e.key === "Enter" && inputRef.current?.click()}
            className={cn("flex cursor-pointer items-center gap-4 rounded-[12px] border-2 border-dashed px-5 py-5 transition", drag ? "border-primary bg-primary-surface" : "border-border hover:border-border-strong")}>
            <span className={cn("flex size-11 shrink-0 items-center justify-center rounded-[12px]", drag ? "bg-primary text-white" : "bg-primary-surface text-primary")}><UploadCloud className="size-5" /></span>
            <div className="min-w-0">
              <div className="text-[15px] font-semibold">경력기술서·이력서·포트폴리오를 끌어 놓거나 클릭하세요</div>
              <div className="mt-0.5 text-[12.5px] text-muted">PDF·Word(.docx)·TXT·MD를 여러 개 한꺼번에 올려도 돼요. 한글(HWP) 파일과 포트폴리오 사이트는 PDF로 저장해서 올려 주세요.</div>
            </div>
            <input ref={inputRef} type="file" multiple className="hidden" accept=".pdf,.doc,.docx,.txt,.md,.png,.jpg,.jpeg" onChange={(e) => { if (e.target.files) upload(e.target.files); e.target.value = ""; }} />
          </div>
        </div>
        <ul className="divide-y divide-border border-t border-border">
          {LINKS.map(({ kind, name, icon: mark, hint, home }) => {
            const saved = d.documents.filter((x) => x.url && linkKind(x.url) === kind), to = saved[0]?.url ?? home;
            return (
              <li key={kind} className="px-4 py-2.5">
                <form className="flex flex-wrap items-center gap-2 sm:flex-nowrap" onSubmit={(e) => { e.preventDefault(); put(kind); }}>
                  <label htmlFor={`link-${kind}`} className="flex flex-1 shrink-0 basis-[40%] items-center gap-2 text-[13px] font-medium sm:w-[116px] sm:flex-none sm:basis-auto [&_svg]:size-4 [&_svg]:text-muted">{mark}{name}{saved.length > 0 && <span className="num text-[12px] font-normal text-muted">{saved.length}개</span>}</label>
                  <Input id={`link-${kind}`} value={typed[kind]} onChange={(e) => setTyped((t) => ({ ...t, [kind]: e.target.value }))} placeholder={hint} className="order-2 h-9 min-w-0 flex-1 basis-[65%] sm:order-none sm:basis-0" inputMode="url" autoComplete="off" />
                  <Button type="submit" variant="secondary" size="sm" className="order-2 sm:order-none" disabled={!typed[kind].trim()}>추가</Button>
                  <a href={to} target="_blank" rel="noreferrer" className={cn(buttonVariants({ size: "sm", variant: "ghost" }), "sm:w-[128px]")}>{saved.length ? `내 ${name} 열기` : `${name} 열기`}<ExternalLink /></a>
                </form>
                {kind === "notion" && (
                  <p className="mt-1.5 text-[12px] text-muted sm:pl-[124px]">
                    {notion.on ? <><span className="text-success">{notion.name}에 연결됨</span> · 노션에서 허락한 페이지와 그 아래 하위 페이지를 모두 읽어요. <button type="button" onClick={() => void notion.disconnect()} className="underline-offset-2 hover:text-fg hover:underline">연결 끊기</button></>
                      : !notion.signedIn ? "노션 글을 읽으려면 로그인한 뒤 한 번 연결해야 해요. PDF로 내보내서 올려도 돼요."
                      : blocked ? "주인이 허락한 페이지만 읽을 수 있어요. 아래에서 한 번만 연결하면 돼요."
                      : <>노션 글을 읽으려면 한 번 연결해야 해요. <button type="button" onClick={() => setConnecting(true)} className="font-medium text-primary hover:underline">노션 연결하기</button></>}
                    {process.env.NODE_ENV === "development" && <> · <Link href="/career/notion" className="underline-offset-2 hover:text-fg hover:underline">로컬에서 가져온 내 노션 자료 보기</Link></>}
                  </p>
                )}
                {kind === "github" && <p className="mt-1.5 text-[12px] text-muted sm:pl-[124px]">공개 저장소의 코드, 문서, 내가 올린 작업 기록을 읽어요. 내 프로필 주소를 넣으면 최근 저장소 10개까지, 저장소 주소를 넣으면 그 하나만 읽어요.</p>}
              </li>
            );
          })}
        </ul>
        {/* 지금 무엇을 하고 있는지. 분석은 저절로 하므로 누를 단추가 없다 */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3 border-t border-border bg-primary-surface/40 px-4 py-3.5" aria-live="polite">
          <div className="min-w-0 flex-1 basis-[240px]">
            <div className="text-[14px] font-semibold">{run ? (run.total > 1 ? `자료를 읽고 있어요 (${Math.min(run.done + 1, run.total)}/${run.total})` : "자료를 읽고 있어요") : blocked ? `노션을 연결하면 링크 ${blocked}개를 읽을 수 있어요` : unread ? `아직 못 읽은 자료가 ${unread}개 있어요` : read ? "모두 분석했어요" : "자료를 넣으면 바로 분석해요"}</div>
            <div className="mt-0.5 text-[12.5px] text-fg-2">{run ? run.slow ? "AI가 잠깐 답하지 않아서, 조금 쉬었다가 못 읽은 부분만 다시 읽어요. 새로고침만 하지 말아 주세요." : "찾은 프로젝트는 아래 ‘내 프로젝트’에 하나씩 나타나요. 다른 메뉴를 봐도 계속돼요. 새로고침만 하지 말아 주세요." : blocked ? "한 번만 연결하면 그다음부터는 저절로 읽어요." : unread ? `${read ? "나머지는 모두 분석했어요. " : ""}아래 목록에서 이유를 확인해 주세요.` : read ? "찾은 프로젝트는 아래 ‘내 프로젝트’에 있어요. 노션과 깃허브는 내용이 바뀌면 알아서 바뀐 부분만 다시 읽어요." : "프로젝트만 골라 기간·핵심성과·담당 역할·기술로 정리하고, 아래 ‘내 프로젝트’에 저절로 만들어요."}</div>
            {run && <Progress value={((run.done + run.part) / run.total) * 100} label="분석 진행률" className="mt-2" />}
          </div>
          {!run && blocked > 0 && <Button className="w-full sm:w-auto" onClick={() => setConnecting(true)} disabled={!notion.signedIn}><NotebookPen />노션 연결하기</Button>}
        </div>
      </div>

      <dl aria-label="넣은 자료가 쓰이는 곳" className="mt-3 grid gap-x-8 gap-y-3 rounded-[12px] bg-surface-2 px-4 py-3.5 text-[13px] md:grid-cols-2">
        {USES.map((u) => (
          <div key={u.what}>
            <dt className="font-semibold">{u.what} <span className="font-normal text-fg-2">쓰이는 곳</span></dt>
            <dd className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">{u.where.map((w, i) => <React.Fragment key={w.name}>{i > 0 && <span className="text-muted" aria-hidden>·</span>}<Link href={w.href} className="font-medium text-primary hover:underline">{w.name}</Link></React.Fragment>)}</dd>
            <dd className="mt-1 text-[12px] leading-relaxed text-muted">{u.note}</dd>
          </div>
        ))}
      </dl>

      <div className="mt-3 rounded-[12px] border border-border bg-surface">
        <button type="button" onClick={() => setOpenList(!openList)} aria-expanded={openList} className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-[13px]">
          <ChevronDown className={cn("size-4 text-muted transition", openList && "rotate-180")} />
          <span className="shrink-0 font-semibold">올린 자료 {d.documents.length}개</span>{waiting.length > 0 && <Badge size="sm" tone="warning">분석 전 {waiting.length}</Badge>}{unread > 0 && <Badge size="sm" tone="error">읽지 못함 {unread}</Badge>}{d.documents.some((x) => !x.inUse) && <span className="text-[12px] text-muted">· 사용 {d.documents.filter((x) => x.inUse).length}</span>}
        </button>
        {openList && (
          d.documents.length === 0 ? <p className="border-t border-border px-4 py-5 text-center text-[13px] text-muted">아직 올린 자료가 없어요. 경력기술서 하나면 충분해요.</p> : (
            <div className="border-t border-border">
              <p className="px-4 pt-2.5 text-[12px] text-muted"><b className="font-semibold text-fg-2">지원서 사용</b>을 끄면 그 자료에서 만든 프로젝트도 같이 숨겨지고, 내 프로필 불러오기·추천 직무에도 쓰지 않아요. 다시 켜면 돌아와요. 자료 종류를 <b className="font-semibold text-fg-2">교육 자료</b>로 고르면 프로젝트를 만들지 않아요.</p>
              <div className={cn("mt-2 hidden border-b border-border px-4 pb-2 text-[12px] text-muted", COLS)} aria-hidden>{["자료", "자료 종류", "올린 시간", "분석 상태", "크기", "지원서 사용", ""].map((h) => <span key={h}>{h}</span>)}</div>
              <ul className="divide-y divide-border">{d.documents.map((doc) => {
                const working = busy.includes(doc.id), state = stateOf(doc, working), done = isRead(doc), from = docSource(doc), made = madeFrom(doc.id);
                const retry = !!doc.failed && !working && doc.inUse && !locked(doc) && (doc.url ? !!linkKind(doc.url) : !!doc.extractedText?.trim());
                const pages = from === "notion" && doc.pages ? `${doc.pages}쪽${doc.more ? "까지" : ""} 읽음` : "";
                const about = [from && SOURCE[from], doc.away && "다른 기기에서 넣음", done && !working && pages, done && !working && doc.kind !== "자격증" && (made ? `프로젝트 ${made}개` : "프로젝트 없음")].filter(Boolean).join(" · ");
                return (
                  <li key={doc.id} className={cn("flex flex-wrap items-center gap-x-2 gap-y-2.5 px-4 py-3 text-[13px] sm:gap-x-4", COLS, focusDoc === doc.id && "bg-primary-surface/30")}>
                    <div className={cn("flex min-w-0 basis-full items-start gap-2", !doc.inUse && "opacity-60")}>
                      <span className="mt-0.5 shrink-0">{icon(doc)}</span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2"><span className="truncate font-medium" title={nameOf(doc)}>{nameOf(doc)}</span>{doc.simulated && <SimBadge label="샘플" />}<Badge size="sm" tone={state.tone} className="shrink-0 lg:hidden">{state.label}</Badge></div>
                        <div className="mt-0.5 text-[12px] text-muted">{about}<span className="lg:hidden">{about && " · "}{fmtDateTime(doc.uploadedAt)}{bytes(doc) > 0 && ` · ${size(bytes(doc))}`}</span></div>
                        {doc.more && done && !working && <p className="mt-1 text-[12px] text-fg-2">페이지가 많아서 앞에서부터 읽었어요. 꼭 넣을 페이지는 그 링크를 따로 넣어 주세요.</p>}
                        {doc.failed && !working && <p className="mt-1 text-[12px] text-error">{doc.failed}{retry && <> <button type="button" onClick={() => void analyze([doc.id])} className="font-medium text-primary hover:underline">{isRead(doc) ? "지금 이어서 읽기" : "지금 다시 읽기"}</button></>}{locked(doc) && notion.signedIn && <> <button type="button" onClick={() => setConnecting(true)} className="font-medium text-primary hover:underline">노션 연결하기</button></>}</p>}
                        {doc.failed === NOT_SHARED && !working && !locked(doc) && <p className="mt-0.5 text-[12px] leading-relaxed text-fg-2"><a href={doc.url} target="_blank" rel="noreferrer" className="font-medium text-primary hover:underline">이 페이지를 노션에서 열고</a> 오른쪽 위 <b className="font-semibold">•••</b> → <b className="font-semibold">연결</b>에서 내가 만든 연결을 고른 다음, &lsquo;지금 다시 읽기&rsquo;를 눌러 주세요.</p>}
                      </div>
                    </div>
                    <NativeSelect value={doc.kind} onChange={(e) => setKind(doc, e.target.value as DocKind)} className="h-8 w-[116px] text-[12.5px] sm:w-[136px]" aria-label={`${nameOf(doc)} 자료 종류`} title="AI가 내용을 보고 골랐어요. 다르면 바꿔 주세요">{!KINDS.includes(doc.kind) && <option value={doc.kind} disabled>{KIND_LABEL[doc.kind] ?? doc.kind}</option>}{KINDS.map((k) => <option key={k}>{k}</option>)}</NativeSelect>
                    <span className="num hidden text-[12.5px] text-fg-2 lg:block">{fmtDateTime(doc.uploadedAt)}</span>
                    <span className="hidden lg:block"><Badge size="sm" tone={state.tone}>{state.label}</Badge></span>
                    <span className="num hidden text-[12.5px] text-fg-2 lg:block" title={doc.url ? "읽어 온 글의 크기예요" : undefined}>{size(bytes(doc))}</span>
                    <span className="flex items-center gap-1.5 text-[12px] text-muted"><span className="lg:hidden">지원서 사용</span><Switch checked={doc.inUse} onCheckedChange={(v) => toggleUse(doc, v)} label={`${nameOf(doc)} 지원서 사용`} /></span>
                    <div className="ml-auto flex items-center gap-1 lg:ml-0">
                      <Button size="icon-sm" variant="ghost" onClick={() => open(doc)} aria-label={`${nameOf(doc)} 보기`} title="보기"><Eye /></Button>
                      <Button size="icon-sm" variant="ghost" onClick={() => setRemoving(doc)} aria-label={`${nameOf(doc)} 빼기`} title="빼기"><Trash2 /></Button>
                    </div>
                  </li>
                );
              })}</ul>
            </div>
          )
        )}
      </div>

      <p className="mt-2 text-xs text-muted">첨부 원본과 추출한 본문은 이 브라우저에만 저장돼요. AI가 읽을 때는 본문을 서버와 OpenAI로 보내요(전화번호·이메일·주민등록번호·생년월일·성별은 가리고, 서버에는 저장하지 않아요).</p>

      <NotionDialog open={connecting} onOpenChange={setConnecting} onConnected={connected} />

      <Dialog open={!!removing} onOpenChange={(o) => !o && setRemoving(null)}>
        {removing && (
          <DialogContent title="자료 빼기" desc={removing.name} size="sm"
            footer={onlyHere(removing.id) ? <><Button variant="secondary" size="sm" onClick={() => doRemove(false)}>자료만 지우기</Button><Button size="sm" variant="danger" onClick={() => doRemove(true)}>프로젝트도 숨기기</Button></> : <><Button variant="secondary" size="sm" onClick={() => setRemoving(null)}>취소</Button><Button size="sm" variant="danger" onClick={() => doRemove(false)}>지우기</Button></>}>
            <p className="text-[14px] text-fg-2">{onlyHere(removing.id)
              ? <>이 자료에서만 나온 프로젝트 <b className="font-semibold text-fg">{onlyHere(removing.id)}개</b>도 숨길까요? 지우지는 않고 숨긴 프로젝트로 보관해요.</>
              : "이 자료를 지울까요? 만들어 둔 프로젝트는 그대로 있어요."}</p>
          </DialogContent>
        )}
      </Dialog>

      <Dialog open={!!preview} onOpenChange={(o) => { if (!o) { if (preview?.url) URL.revokeObjectURL(preview.url); setPreview(null); } }}>
        {preview && <DialogContent title={nameOf(preview.doc)} desc={`${preview.doc.kind} · ${size(bytes(preview.doc))}`} size="xl">
          {preview.url && preview.doc.mime.startsWith("image") && <img src={preview.url} alt={preview.doc.name} className="mx-auto max-h-[60vh] rounded-[10px]" />}
          {preview.url && preview.doc.mime.includes("pdf") && <iframe src={preview.url} title="PDF 미리보기" className="h-[60vh] w-full rounded-[10px] border border-border" />}
          {preview.url && <a href={preview.url} download={preview.doc.name} className="mt-3 inline-block text-sm text-primary hover:underline">로컬 원본 다운로드</a>}
          {preview.doc.extractedText ? <div className="mt-4"><div className="mb-1 text-[12px] font-semibold text-muted">읽은 본문</div><pre className="max-h-[40vh] overflow-auto rounded-[10px] bg-surface-2 p-4 font-sans text-[13px] whitespace-pre-wrap scroll-thin">{preview.doc.extractedText}</pre></div> : !preview.url && <div className="py-10 text-center text-[13px] text-muted">{preview.doc.simulated ? "데모용 샘플에는 원본 파일이 없어요." : preview.doc.away ? "원본과 본문은 이 자료를 올린 기기에 있어요. 여기에서도 보려면 같은 파일을 다시 올려 주세요." : "이 브라우저에서 원본을 찾을 수 없어요."}</div>}
        </DialogContent>}
      </Dialog>
    </section>
  );
}
