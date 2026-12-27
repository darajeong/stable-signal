"use client";
/**
 * 'AI가 방금 읽었어요' 카드: 자료 하나를 읽은 결과가 프로젝트·내 프로필·추천 직무 어디에 어떻게 퍼졌는지 한 장에.
 * [확인했어요]를 누르면 사라진다 (기록은 남겨 두지 않고 카드만 닫는다).
 */
import * as React from "react";
import Link from "next/link";
import { ArrowRight, Check, FileText, FolderKanban, Sparkles, UserRound } from "lucide-react";
import { useData, useUserData } from "@/stores/data";
import { Button } from "@/components/ui/button";
import { recoChanged } from "@/features/ingest";
import { fromNow } from "@/lib/utils";

export function ReadResults({ onShowNew }: { onShowNew: () => void }) {
  const { d } = useUserData();
  const update = useData((s) => s.update);
  const list = (d.readResults ?? []).filter((r) => !r.seen).slice(0, 3);
  if (!list.length) return null;
  const byAi = list.some((r) => r.ai);
  const done = () => update((dd) => ({ readResults: (dd.readResults ?? []).map((r) => ({ ...r, seen: true })) }));
  const live = (ids: string[]) => ids.filter((id) => d.projects.some((p) => p.id === id)).length;

  return (
    <section aria-label="방금 읽은 자료" className="rounded-[16px] border border-primary/30 bg-primary-surface/30 p-4">
      <div className="flex items-center gap-2">
        {byAi && <Sparkles className="size-4 text-primary" />}
        <div className="text-[14px] font-semibold">{byAi ? "AI가 방금 읽었어요" : "방금 읽었어요"}</div>
        <Button size="xs" variant="ghost" className="ml-auto" onClick={done}><Check />확인했어요</Button>
      </div>
      <ul className="mt-2 space-y-2">
        {list.map((r) => {
          const n = live(r.projectIds), more = live(r.mergedIds ?? []);
          const changed = recoChanged(r);
          return (
            <li key={r.id} className="rounded-[12px] bg-surface p-3.5">
              <div className="flex items-center gap-2 text-[13px]"><FileText className="size-4 text-muted" /><span className="min-w-0 truncate font-semibold">{r.docName}</span><span className="shrink-0 text-[11.5px] text-muted">{fromNow(r.at)}{!r.ai && " · AI 없이 기본 규칙으로 읽음"}</span></div>
              <ul className="mt-2 grid grid-cols-[minmax(0,1fr)] gap-1.5 text-[13px] md:grid-cols-3">
                <li className="flex items-center gap-2 rounded-[9px] bg-surface-2 px-3 py-2">
                  <FolderKanban className="size-4 shrink-0 text-primary" />
                  <span className="min-w-0 flex-1">{n ? <>프로젝트 <b className="font-semibold">{n}개</b> 새로 만듦</> : !more && <span className="text-fg-2">새 프로젝트 없음</span>}{more > 0 && <>{n > 0 && " · "}있던 <b className="font-semibold">{more}개</b>에 보탬</>}</span>
                  {n > 0 && <button type="button" onClick={onShowNew} className="shrink-0 text-[12px] font-medium text-primary hover:underline">보기</button>}
                </li>
                <li className="flex items-center gap-2 rounded-[9px] bg-surface-2 px-3 py-2">
                  <UserRound className="size-4 shrink-0 text-primary" />
                  <span className="min-w-0 flex-1">{r.profileCount ? <>내 프로필에 넣을 정보 <b className="font-semibold">{r.profileCount}개</b></> : <span className="text-fg-2">내 프로필은 그대로</span>}</span>
                  {r.profileCount > 0 && <Link href="/career/profile?import=1" className="shrink-0 text-[12px] font-medium text-primary hover:underline">확인하기</Link>}
                </li>
                <li className="flex items-center gap-2 rounded-[9px] bg-surface-2 px-3 py-2">
                  <ArrowRight className="size-4 shrink-0 text-primary" />
                  <span className="min-w-0 flex-1 truncate" title={r.recoAfter.join(" · ")}>{changed ? <>추천 직무가 바뀌었어요 · <b className="font-semibold">{r.recoAfter[0]}</b></> : <span className="text-fg-2">추천 직무는 그대로</span>}</span>
                  <Link href="/career/experience?tab=recommend" className="shrink-0 text-[12px] font-medium text-primary hover:underline">보기</Link>
                </li>
              </ul>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
