"use client";
/** 경력기술서를 맞출 공고를 고르는 창. 공고 검색(내 공고, 실제 공고, 예시 공고)에서 고르거나 링크·본문·PDF·그림으로 직접 넣는다 */
import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { CloudDownload, FileUp, Loader2, PencilLine, Search } from "lucide-react";
import { toast } from "sonner";
import { Badge, Input, Label, Segmented, Skeleton, Textarea } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/overlay";
import { cleanJdTitle } from "@/components/studio/jd-dialog";
import { matchJob, parseJD } from "@/features/analysis";
import { NO_TARGET, type SheetTarget } from "@/features/career-sheet";
import { recordId, upsertRecord, type JobRecord } from "@/features/job-history";
import { JOB_TEXT_LIMIT, jobInputError } from "@/features/job-import/input";
import { topRecommended } from "@/features/job-recommend";
import type { RealJob } from "@/features/real-jobs/boards";
import { importRealJob, REAL_JOBS } from "@/features/real-jobs/client";
import { searchRealJobs } from "@/features/real-jobs/search";
import { companyNameOf, customPosting } from "@/features/resume-focus";
import { POSTING_FILES, usePostingInput } from "@/hooks/use-posting-input";
import { OCR_PDF_PAGES } from "@/lib/page-images";
import { cn } from "@/lib/utils";
import { JOBS } from "@/mocks/jobs";
import { ROLES } from "@/mocks/roles";
import { useData, useUserData } from "@/stores/data";

export type PostingWay = "search" | "direct";
/** 창을 열 때: 어느 쪽을 먼저 보일지, 이미 고른 파일이 있는지 */
export interface PostingAsk { way: PostingWay; file?: File }
/** 처음 보여 주는 실제 공고 수. 검색하면 더 많이 보여 준다 */
const FIRST = 20, MOST = 60;
/** 내 공고는 이만큼만 먼저 보여 줘서 아래의 실제 공고가 가려지지 않게 한다 */
const MINE = 5;

interface Props { ask: PostingAsk | null; onClose: () => void; targets: SheetTarget[]; target?: SheetTarget; /** 이미 있는 공고를 골랐을 때 */ onPick: (key: string) => void }
export function PostingDialog(props: Props) {
  return <Dialog open={!!props.ask} onOpenChange={(open) => { if (!open) props.onClose(); }}>{props.ask && <Body {...props} ask={props.ask} />}</Dialog>;
}

function Body({ ask, onClose, targets, target, onPick }: Props & { ask: PostingAsk }) {
  const { d } = useUserData();
  const update = useData((s) => s.update);
  const [way, setWay] = React.useState(ask.way);
  const pick = (key: string) => { onClose(); onPick(key); };
  /** 새 공고를 내 공고에 담고 고른다. 전에 분석한 공고면 그 기록을 그대로 쓴다 */
  const add = (o: { text: string; company: string; title: string } & Pick<JobRecord, "via" | "source" | "filename">) => {
    const id = recordId({ text: o.text });
    if (!d.jobHistory?.some((r) => r.id === id)) {
      const roleKey = parseJD(o.text).roleKey, version = customPosting({ companyName: o.company, jobTitle: o.title, jdText: o.text }).versions[0];
      const m = matchJob({ jobId: "custom", userId: d.userId, roleKey, version, projects: d.projects, profile: d.profile });
      update((dd) => ({ jobHistory: upsertRecord(dd.jobHistory, { id, kind: "custom", via: o.via, companyName: o.company, title: o.title, roleKey, text: o.text.slice(0, JOB_TEXT_LIMIT), segment: dd.profile.segment || "경력", ...(o.source && { source: o.source }), ...(o.filename && { filename: o.filename }), at: new Date().toISOString(), requiredMet: m.requiredMet, requiredTotal: m.requiredTotal }) }));
    }
    pick(`record:${id}`);
  };
  const tabs = <Segmented value={way} onChange={setWay} options={[{ value: "search", label: <><Search />공고 검색</> }, { value: "direct", label: <><PencilLine />직접 넣기</> }]} />;
  return way === "search" ? <SearchTab tabs={tabs} targets={targets} target={target} onPick={pick} onAdd={add} onDirect={() => setWay("direct")} />
    : <DirectTab tabs={tabs} file={ask.file} onClose={onClose} onAdd={add} />;
}
type Add = (o: { text: string; company: string; title: string } & Pick<JobRecord, "via" | "source" | "filename">) => void;
const TITLE = "어느 공고에 낼 경력기술서인가요?";

function SearchTab({ tabs, targets, target, onPick, onAdd, onDirect }: { tabs: React.ReactNode; targets: SheetTarget[]; target?: SheetTarget; onPick: (key: string) => void; onAdd: Add; onDirect: () => void }) {
  const { d } = useUserData();
  const real = useQuery(REAL_JOBS);
  const [q, setQ] = React.useState("");
  const [opening, setOpening] = React.useState("");
  const [all, setAll] = React.useState(false);
  const top = React.useMemo(() => topRecommended(d.projects, 3, d.profile.desiredRoles[0]).map((r) => r.role), [d.projects, d.profile.desiredRoles]);
  const query = q.trim().toLowerCase(), words = query.split(/\s+/).filter(Boolean), hit = (text: string) => words.every((w) => text.toLowerCase().includes(w));
  const mine = [...targets.filter((t) => t.group === "내 공고"), ...JOBS.filter((j) => d.favoriteJobs.includes(j.id) && !targets.some((t) => t.key === `job:${j.id}`)).map((j) => ({ key: `job:${j.id}`, label: `${companyNameOf(j)} · ${j.title}` }))].filter((t) => hit(t.label));
  const roles = targets.filter((t) => t.group === "희망 직무" && hit(t.label));
  const jobs = searchRealJobs(real.data?.jobs ?? [], { q, segment: "전체", sort: "추천순", industry: [], place: [], remote: [] }, top), shown = jobs.slice(0, query ? MOST : FIRST);
  const samples = JOBS.filter((j) => !mine.some((t) => t.key === `job:${j.id}`) && hit([companyNameOf(j), j.title, j.department, ROLES[j.roleKey]?.name].join(" ")));
  const nothing = !mine.length && !roles.length && !samples.length && !jobs.length && !real.isLoading;

  /** 제목 앞에 회사 이름을 또 적어 둔 공고가 있다. '[쿠팡] …' */
  const titleOf = (job: RealJob) => job.title.replace(`[${job.company}]`, "").trim() || job.title;
  const open = async (job: RealJob) => {
    if (opening) return;
    setOpening(job.id);
    try {
      const posting = await importRealJob(job);
      onAdd({ text: posting.text.trim(), company: job.company, title: titleOf(job), via: "search", source: { source: posting.source, url: job.url, company: posting.company } });
    } catch (error) { toast.error((error as Error).message, { action: { label: "원문 보기", onClick: () => window.open(job.url, "_blank", "noopener,noreferrer") } }); } finally { setOpening(""); }
  };
  /** 써 둔 글이 있는 공고인지 */
  const note = (key: string) => (key === (target?.key ?? NO_TARGET) ? <Badge size="sm" tone="primary">지금 보는 글</Badge> : Object.keys(d.careerSheets?.[key]?.items ?? {}).length ? <Badge size="sm" tone="outline">써 둔 글 있음</Badge> : null);
  const row = (key: string, label: string) => <Row key={key} on={key === (target?.key ?? NO_TARGET)} label={label} disabled={!!opening} onClick={() => onPick(key)}>{note(key)}</Row>;

  return (
    <DialogContent size="lg" title={TITLE} desc="고르면 공고를 읽고, 맞는 프로젝트를 골라 드려요."
      footer={<><span className="min-w-0 flex-1 text-[13px] text-fg-2">다른 사이트에서 본 공고인가요?</span><Button size="sm" variant="secondary" onClick={onDirect}>링크·본문·PDF로 넣기</Button></>}>
      <div className="sticky -top-5 z-10 -mx-6 -mt-5 space-y-3 bg-surface px-6 pt-5 pb-3">
        {tabs}
        <div className="relative"><Search className="absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted" /><Input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="회사나 직무로 검색 (예: 쿠팡, 마케팅, PM)" className="pl-10" aria-label="공고 검색" autoComplete="off" /></div>
      </div>
      <div className="min-h-[46vh] space-y-4">
        {!query && <ul>{row(NO_TARGET, "공고 없이 쓰기 · 기본 경력기술서")}</ul>}
        {mine.length > 0 && <Group title="내 공고">{(all || query ? mine : mine.slice(0, MINE)).map((t) => row(t.key, t.label))}{!all && !query && mine.length > MINE && <li><button type="button" onClick={() => setAll(true)} className="px-3 py-2 text-[13px] font-medium text-primary hover:underline">{mine.length - MINE}개 더 보기</button></li>}</Group>}
        {roles.length > 0 && <Group title="전에 직무로 써 둔 글">{roles.map((t) => row(t.key, t.label))}</Group>}
        {(real.isLoading || shown.length > 0) && (
          <Group title={real.isLoading ? "실제 공고를 불러오고 있어요" : query ? `실제 공고 ${jobs.length}건` : "실제 공고 · 내 추천 직무부터"} note={jobs.length > shown.length ? `${shown.length}건만 보여요. 검색하면 좁혀져요.` : undefined}>
            {real.isLoading ? Array.from({ length: 4 }).map((_, i) => <li key={i} className="px-3 py-2.5"><Skeleton className="w-2/3" /></li>)
              : shown.map((job) => <Row key={job.id} label={`${job.company} · ${titleOf(job)}`} busy={opening === job.id} disabled={!!opening} onClick={() => void open(job)}><span className="shrink-0 text-[12px] text-muted">{[job.entry ? "신입" : job.years && `경력 ${job.years}년+`, job.place].filter(Boolean).join(" · ")}</span></Row>)}
          </Group>
        )}
        {real.isError && <p className="px-3 text-[13px] text-fg-2">실제 공고를 불러오지 못했어요. <button type="button" className="font-medium text-primary hover:underline" onClick={() => void real.refetch()}>다시 시도</button></p>}
        {samples.length > 0 && <Group title="예시 공고 · 연습용">{samples.map((j) => row(`job:${j.id}`, `${companyNameOf(j)} · ${j.title}`))}</Group>}
        {nothing && !real.isError && <p className="px-3 py-10 text-center text-[13.5px] text-fg-2">‘{q.trim()}’에 맞는 공고가 없어요. 링크나 본문, PDF로 직접 넣어 보세요.</p>}
      </div>
    </DialogContent>
  );
}
function Group({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return <section><h3 className="flex items-baseline justify-between gap-3 px-3 pb-1 text-[12px] font-semibold text-muted">{title}{note && <span className="font-normal">{note}</span>}</h3><ul>{children}</ul></section>;
}
function Row({ label, on, busy, disabled, onClick, children }: { label: string; on?: boolean; busy?: boolean; disabled?: boolean; onClick: () => void; children?: React.ReactNode }) {
  return (
    <li><button type="button" disabled={disabled} onClick={onClick} aria-current={on || undefined} className={cn("flex w-full items-center gap-3 rounded-[9px] px-3 py-2.5 text-left text-[14px] hover:bg-surface-2 disabled:cursor-default", on && "bg-primary-surface/60", disabled && !busy && "opacity-50")}>
      <span className="min-w-0 flex-1 font-medium [overflow-wrap:anywhere]">{label}</span>
      {busy ? <span className="inline-flex shrink-0 items-center gap-1.5 text-[12px] text-primary"><Loader2 className="size-3.5 animate-spin" />가져오는 중</span> : children}
    </button></li>
  );
}

function DirectTab({ tabs, file, onClose, onAdd }: { tabs: React.ReactNode; file?: File; onClose: () => void; onAdd: Add }) {
  const input = usePostingInput(), { value, source, filename, busy, reading, error, urlOnly, importable } = input;
  const [names, setNames] = React.useState<{ company?: string; title?: string }>({});
  // 새 공고를 불러오면 전 공고에 적은 이름은 지운다
  const from = `${filename ?? ""}|${source?.url ?? ""}`, [seen, setSeen] = React.useState(from);
  if (seen !== from) { setSeen(from); setNames({}); }
  const picker = React.useRef<HTMLInputElement>(null);
  const first = React.useRef(file);
  const { onFile } = input;
  // 파일을 먼저 고르고 연 창이면 바로 읽는다
  React.useEffect(() => { const f = first.current; first.current = undefined; if (f) void onFile(f); }, [onFile]);
  const ready = !!value.trim() && !jobInputError(value), pj = React.useMemo(() => (ready ? parseJD(value) : null), [ready, value]);
  const company = names.company ?? pj?.companyName?.trim() ?? source?.company ?? "", title = names.title ?? (pj && cleanJdTitle(pj.title)) ?? "";
  const lost = pj && [!company.trim() && "회사", !title.trim() && "직무"].filter(Boolean).join("와 ");
  const submit = () => onAdd({ text: value.trim(), company: company.trim(), title: title.trim(), via: "direct", source: source ?? undefined, filename });
  return (
    <DialogContent size="lg" title={TITLE} desc="채용 페이지 링크나 공고 글을 붙여 넣거나, PDF·그림을 올려 주세요."
      footer={<><Button variant="ghost" size="sm" onClick={onClose}>취소</Button>
        {importable ? <Button size="sm" loading={busy} onClick={() => void input.onImport()}>{!busy && <CloudDownload />}공고 불러오기</Button>
          : <Button size="sm" disabled={busy || !pj || !!lost} onClick={submit}>이 공고로 쓰기</Button>}</>}>
      <div className="space-y-3" {...input.drop}>
        <div className="flex flex-wrap items-center justify-between gap-2">{tabs}
          <Button size="sm" variant="secondary" disabled={busy} onClick={() => picker.current?.click()}><FileUp />PDF·그림 올리기</Button>
          <input ref={picker} type="file" accept={POSTING_FILES} className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; void onFile(f); }} />
        </div>
        <Textarea rows={11} value={value} disabled={busy} autoFocus onChange={(e) => input.type(e.target.value)} aria-label="공고 링크 또는 본문" className="resize-none"
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && importable && !e.nativeEvent.isComposing) { e.preventDefault(); void input.onImport(); } }}
          placeholder={"여기에 붙여 넣거나, 파일을 끌어 놓으세요.\n\n예:\n[회사] 가나다전자\n[포지션] 플랫폼 제휴마케팅\n주요 업무\n- 콘텐츠 제휴 프로모션 기획\n자격 요건\n- 제휴마케팅 경력 5년 이상"} />
        <div className="text-[13px]" aria-live="polite">
          {reading ? <p className="inline-flex items-center gap-2 text-primary"><Loader2 className="size-4 animate-spin" />AI가 그림에서 글자를 읽고 있어요. 10초쯤 걸려요.</p>
            : busy ? <p className="inline-flex items-center gap-2 text-primary"><Loader2 className="size-4 animate-spin" />공고를 읽고 있어요.</p>
              : error ? <p role="alert" className="text-error">{error}</p>
                : importable ? <p className="text-primary">본문을 가져올 수 있는 링크예요. ‘공고 불러오기’를 눌러 주세요.</p>
                  : urlOnly ? <p className="text-warning">이 사이트는 링크로 불러올 수 없어요. 공고 글을 복사해 붙여 넣거나, 화면을 캡처해 올려 주세요.</p>
                    : source || filename ? <p className="text-primary">{source ? `${source.source} 채용 페이지` : filename}에서 읽은 글이에요. 틀린 곳이 없는지 봐 주세요.</p>
                      : value.trim() ? !ready && <p className="text-muted">{jobInputError(value)}</p>
                        : <p className="text-muted">링크는 Greenhouse·Lever·Ashby 채용 페이지만 돼요. 파일은 10MB까지, PDF는 30쪽(스캔은 {OCR_PDF_PAGES}쪽)까지 읽어요.</p>}
        </div>
        {pj && !busy && (
          <div className="rounded-[12px] bg-surface-2 p-4">
            <p className="text-[13px] text-fg-2">{lost ? `공고에서 ${lost} 이름을 찾지 못했어요. 적어 주세요.` : "회사와 직무가 맞는지 봐 주세요."} 필수 요건 {pj.required.length}개, 우대 {pj.preferred.length}개를 읽었어요.</p>
            <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_1.6fr]">
              <div><Label htmlFor="posting-company">회사</Label><Input id="posting-company" className="h-10" value={company} maxLength={60} onChange={(e) => setNames((n) => ({ ...n, company: e.target.value }))} autoComplete="off" /></div>
              <div><Label htmlFor="posting-title">직무</Label><Input id="posting-title" className="h-10" value={title} maxLength={80} onChange={(e) => setNames((n) => ({ ...n, title: e.target.value }))} autoComplete="off" /></div>
            </div>
          </div>
        )}
      </div>
    </DialogContent>
  );
}
