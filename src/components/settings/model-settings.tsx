"use client";
import * as React from "react";
import { toast } from "sonner";
import { chooseEffort, chosenEffort, EFFORT_EVENT, readModels, type ModelList } from "@/features/backend/models";
import { NativeSelect } from "@/components/ui/primitives";

const EFFORT: Record<string, string> = { low: "가볍게 (빠름)", medium: "보통" };

/** compact는 시그 대화창의 작은 메뉴에서 쓰는 한 줄 모양 */
export function Pick({ title, desc, compact, children }: { title: string; desc?: string; compact?: boolean; children: React.ReactNode }) {
  if (compact) return <div className="flex items-center justify-between gap-3 py-1 text-[12px]"><span className="shrink-0 text-fg-2">{title}</span>{children}</div>;
  return (
    <div className="flex flex-col gap-3 border-b border-border py-4 last:border-0 sm:flex-row sm:items-center sm:justify-between">
      <div><div className="text-[14px] font-medium">{title}</div>{desc && <div className="mt-0.5 text-[12px] text-muted">{desc}</div>}</div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

export const COMPACT_SELECT = "h-8 w-[168px] rounded-[8px] px-2.5 pr-8 text-[12px]";
/** 환경설정 › AI와 시그 설정의 '생각의 깊이'. 모델은 OpenAI 하나라 고르지 않는다 (12/22 다라) */
export function ModelSettings({ compact }: { compact?: boolean }) {
  const [list, setList] = React.useState<ModelList | null>(null);
  const [failed, setFailed] = React.useState(false);
  const [effort, setEffort] = React.useState(chosenEffort);
  React.useEffect(() => {
    let alive = true;
    readModels().then((x) => { if (alive) setList(x); }).catch(() => { if (alive) setFailed(true); });
    const sync = () => setEffort(chosenEffort());
    window.addEventListener(EFFORT_EVENT, sync);
    return () => { alive = false; window.removeEventListener(EFFORT_EVENT, sync); };
  }, []);

  const model = list?.models[0];
  if (list && model && !model.effort) return null;
  if (!list || !model) {
    const desc = failed ? "서버에 연결하지 못했어요. 잠시 뒤 새로고침해 주세요." : list ? "이 서버에는 연결된 AI 모델이 없어요." : "서버에 연결하는 중이에요.";
    return <Pick compact={compact} title="생각의 깊이" desc={desc}><span className="text-muted">{failed || list ? "사용할 수 없음" : "확인 중…"}</span></Pick>;
  }
  return (
    <Pick compact={compact} title="생각의 깊이" desc="깊을수록 답이 늦어질 수 있어요.">
      <NativeSelect aria-label="생각의 깊이" value={list.efforts.includes(effort) ? effort : ""} onChange={(e) => { chooseEffort(e.target.value); toast("바꿨어요. 다음 질문부터 적용돼요."); }} className={compact ? COMPACT_SELECT : "h-9 w-[200px]"}>
        <option value="">기본</option>{list.efforts.map((x) => <option key={x} value={x}>{EFFORT[x] ?? x}</option>)}
      </NativeSelect>
    </Pick>
  );
}
