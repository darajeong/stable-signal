"use client";
/** 경력기술서 맨 위: 어느 공고에 낼지 고른다(공고 검색, 링크·본문, PDF·그림). 공고를 고르면 맞는 프로젝트를 골라 그 공고에 맞춰 다듬는다. 공고 없이 쓰면 어디에나 내는 기본 경력기술서다 */
import * as React from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Check, ChevronDown, ClipboardPaste, FileUp, Link2, Loader2, Minus, RefreshCw, Search, Sparkles } from "lucide-react";
import { Badge, Card, Progress } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { Dropdown, DropdownContent, DropdownItem, DropdownTrigger } from "@/components/ui/overlay";
import { PostingDialog, type PostingAsk } from "@/components/studio/posting-dialog";
import type { RefineAsk } from "@/components/studio/refine-dialog";
import type { CareerSheet } from "@/components/studio/use-career-sheet";
import { NO_TARGET, type SheetTarget } from "@/features/career-sheet";
import { REAL_JOBS } from "@/features/real-jobs/client";
import { POSTING_FILES } from "@/hooks/use-posting-input";

const LINK = "font-medium text-primary hover:underline";

/** 공고를 넣는 세 가지 방법. 고른 공고가 있으면 '공고 바꾸기' 안에 넣는다 */
export const WAYS = [
  { way: "search", name: "공고 검색", icon: <Search /> },
  { way: "direct", name: "링크·본문 붙여 넣기", icon: <Link2 /> },
  { way: "file", name: "PDF·그림 올리기", icon: <FileUp /> },
] as const;

/** left: 문서에 넣었지만 아직 다듬지 않은 프로젝트. made: 다듬은 글의 수 */
export function PostingBar({ targets, target, sheet, left, shown, made, onPick, onRefine }: { targets: SheetTarget[]; target?: SheetTarget; sheet: Pick<CareerSheet, "plan" | "run" | "matching" | "noMatch" | "match" | "here">; left: string[]; shown: number; made: number; onPick: (key: string) => void; onRefine: (ask: RefineAsk) => void }) {
  const [ask, setAsk] = React.useState<PostingAsk | null>(null);
  const picker = React.useRef<HTMLInputElement>(null), client = useQueryClient();
  const { run, matching, noMatch, plan } = sheet, posting = target?.posting, found = posting && plan.match;
  const picked = found ? found.picks.length : 0;
  const brief = target?.record?.brief && target.record; // 메일에 적힌 것만 아는 공고

  const state = matching ? { title: "공고를 읽고 맞는 프로젝트를 고르고 있어요", desc: "10초쯤 걸려요." }
    : run ? { title: `${run.total}개 가운데 ${run.done}개를 다듬었어요`, desc: "다른 메뉴를 봐도 계속돼요. 새로고침만 하지 말아 주세요." }
    : posting && noMatch && !found ? { title: "공고에 맞는 프로젝트를 고르지 못했어요", desc: noMatch }
    : found && !picked ? { title: "이 공고에 꼭 맞는 프로젝트를 찾지 못했어요", desc: "아래 목록에서 넣을 프로젝트를 직접 골라 주세요." }
    : left.length ? (posting ? { title: `이 공고에 맞춰 다듬을 프로젝트 ${left.length}개`, desc: "공고가 찾는 경험이 먼저 보이게 써요. 하지 않은 일은 넣지 않아요." }
      : { title: left.length < shown ? `프로젝트 ${shown}개 가운데 ${left.length}개는 아직 적은 그대로예요` : `프로젝트 ${shown}개가 아직 적은 그대로예요`, desc: "AI가 핵심성과와 담당 역할을 회사에 낼 문장으로 다듬어요. 자료에 있는 숫자를 살려요." })
    : { title: posting ? "이 공고에 맞춰 모두 다듬었어요" : "프로젝트를 모두 다듬었어요", desc: "읽어 보고, 고칠 글을 누르면 바로 고칠 수 있어요." };

  const open = (way: (typeof WAYS)[number]["way"]) => { if (way === "file") picker.current?.click(); else setAsk({ way }); };
  const drop = (e: React.DragEvent) => { const file = e.dataTransfer.files[0]; if (!file || run) return; e.preventDefault(); setAsk({ way: "direct", file }); };
  return (
    <Card className="overflow-hidden" onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) e.preventDefault(); }} onDrop={drop}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3 p-5">
        <div className="min-w-0 flex-1 basis-[300px]">
          <h2 className="text-[17px] leading-snug font-semibold tracking-tight [overflow-wrap:anywhere]">{target ? target.label : "어느 공고에 낼 경력기술서인가요?"}</h2>
          <p className="mt-1 text-[13px] text-fg-2">{!target ? "공고를 고르면 맞는 프로젝트만 골라서, 그 공고에 맞게 다듬어요. 지금은 공고 없이 쓰는 기본 경력기술서예요."
            : <>{brief ? "메일에 적힌 것만 보고 프로젝트를 골랐어요. 공고 글을 넣으면 요건에 맞춰 다시 골라 드려요." : posting ? "이 공고에 낼 경력기술서예요." : "이 직무로 써 둔 글이에요."} <button type="button" disabled={!!run} className={LINK} onClick={() => onPick(NO_TARGET)}>공고 없이 쓰는 기본 글 보기</button></>}</p>
        </div>
        {/* 단추에 손이 가면 실제 공고를 미리 읽어 둔다 */}
        <div className="flex flex-wrap gap-2 max-sm:w-full max-sm:flex-col" onPointerEnter={() => void client.prefetchQuery(REAL_JOBS)}>
          {brief && <Button disabled={!!run} onClick={() => setAsk({ way: "direct", about: brief })}><ClipboardPaste />공고 글 넣기</Button>}
          {target ? (
            <Dropdown>
              <DropdownTrigger asChild><Button variant="secondary" disabled={!!run}><RefreshCw />공고 바꾸기<ChevronDown /></Button></DropdownTrigger>
              <DropdownContent>{WAYS.map((w) => <DropdownItem key={w.way} icon={w.icon} onSelect={() => open(w.way)}>{w.name}</DropdownItem>)}</DropdownContent>
            </Dropdown>
          ) : WAYS.map((w) => <Button key={w.way} variant="secondary" disabled={!!run} onClick={() => open(w.way)}>{w.icon}{w.name}</Button>)}
          <input ref={picker} type="file" accept={POSTING_FILES} className="hidden" aria-label="공고 파일 고르기" onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ""; if (file) setAsk({ way: "direct", file }); }} />
        </div>
      </div>
      {found && found.points.length > 0 && (
        <div className="border-t border-border px-5 py-4">
          <h3 className="text-[13px] font-semibold">이 공고가 찾는 것</h3>
          <ul className="mt-2 grid gap-x-8 gap-y-2 sm:grid-cols-2">
            {found.points.map((p) => (
              <li key={p.label} className="flex items-start gap-2 text-[13.5px] leading-snug">
                {p.projects.length ? <Check className="mt-0.5 size-4 shrink-0 text-success" aria-hidden /> : <Minus className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden />}
                <span className="min-w-0"><span className="font-medium">{p.label}</span> <span className="text-[12.5px] text-muted">{p.projects.length ? `프로젝트 ${p.projects.length}개에 있어요` : "내 경험에서 찾지 못했어요"}</span>{p.quote && <span className="block text-[12.5px] text-fg-2">공고: {p.quote}</span>}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3 border-t border-border bg-primary-surface/40 px-5 py-3.5" aria-live="polite">
        <div className="min-w-0 flex-1 basis-[240px]">
          <div className="flex items-center gap-2 text-[14px] font-semibold">{matching && <Loader2 className="size-4 animate-spin text-primary" />}{state.title}{found && !run && !matching && shown > 0 && !left.length && <Badge tone="success" size="sm">{shown}개</Badge>}</div>
          <div className="mt-0.5 text-[12.5px] text-fg-2">{state.desc}{posting && !run && !matching && (found || noMatch) && <> <button type="button" className={LINK} onClick={() => void sheet.match(true)}>{found ? "맞는 프로젝트만 다시 고르기" : "다시 하기"}</button></>}</div>
          {run && <Progress value={(run.done / run.total) * 100} label="다듬기 진행률" className="mt-2" />}
        </div>
        {!matching && <div className="flex flex-wrap gap-2 max-sm:w-full">
          {(run ? sheet.here : made > 0) && <Button variant={left.length && !run ? "ghost" : "secondary"} className="max-sm:flex-1" onClick={() => onRefine({ view: "result", ids: run?.ids })}>{run ? "다듬는 것 보기" : "다듬기 전후 비교"}</Button>}
          {!run && left.length > 0 && <Button variant={brief ? "secondary" : "primary"} className="max-sm:flex-1" onClick={() => onRefine({ view: "pick" })}><Sparkles />{posting ? "이 공고에 맞춰 다듬기" : "AI로 다듬기"}</Button>}
        </div>}
      </div>
      <PostingDialog ask={ask} onClose={() => setAsk(null)} targets={targets} target={target} onPick={onPick} />
    </Card>
  );
}
