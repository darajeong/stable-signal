"use client";
import * as React from "react";
import { toast } from "sonner";
import { choose, chosen, MODEL_EVENT, readModels, type ModelList } from "@/features/backend/models";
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

/** 환경설정 › AI: 모델 커넥터, 모델, 생각의 깊이. 시그와 화면의 AI 기능에 쓴다 */
export const COMPACT_SELECT = "h-8 w-[168px] rounded-[8px] px-2.5 pr-8 text-[12px]";
export function ModelSettings({ compact }: { compact?: boolean }) {
  const size = compact ? COMPACT_SELECT : "h-9 w-[220px]";
  const [list, setList] = React.useState<ModelList | null>(null);
  const [failed, setFailed] = React.useState(false);
  const [now, setNow] = React.useState(chosen);
  React.useEffect(() => {
    let alive = true;
    readModels().then((x) => { if (alive) setList(x); }).catch(() => { if (alive) setFailed(true); });
    const sync = () => setNow(chosen());
    window.addEventListener(MODEL_EVENT, sync);
    return () => { alive = false; window.removeEventListener(MODEL_EVENT, sync); };
  }, []);

  const current = list?.models.find((m) => m.id === now.model) ?? list?.models[0];
  const set = (kind: "model" | "effort", value: string) => { choose(kind, value); toast("바꿨어요. 다음 질문부터 적용돼요."); };
  if (!list || !current) {
    const desc = failed ? "서버에 연결하지 못했어요. 잠시 뒤 새로고침해 주세요." : list ? "이 서버에는 연결된 AI 모델이 없어요." : "서버에서 쓸 수 있는 모델을 확인하는 중이에요.";
    return <Pick compact={compact} title="모델 커넥터" desc={desc}><span className="text-muted">{failed || list ? "사용할 수 없음" : "확인 중…"}</span></Pick>;
  }
  return (
    <>
      <Pick compact={compact} title="모델 커넥터" desc="시그와 화면의 AI 기능이 쓸 회사예요. 서버에 키가 있는 곳만 고를 수 있어요.">
        <NativeSelect aria-label="모델 커넥터" value={current.provider} onChange={(e) => set("model", list.models.find((m) => m.provider === e.target.value)?.id ?? "")} className={size}>
          {list.providers.map((p) => <option key={p.id} value={p.id} disabled={!p.ready}>{p.name}{p.ready ? "" : " · 키 없음"}</option>)}
        </NativeSelect>
      </Pick>
      <Pick compact={compact} title="모델" desc="공고 사건을 처리하는 Deep Agents 팀은 평가를 마친 모델을 그대로 써요.">
        <NativeSelect aria-label="모델" value={current.id} onChange={(e) => set("model", e.target.value)} className={size}>
          {list.models.filter((m) => m.provider === current.provider).map((m) => <option key={m.id} value={m.id}>{m.name}{m.id === list.models[0].id ? " (기본)" : ""}</option>)}
        </NativeSelect>
      </Pick>
      {current.effort && (
        <Pick compact={compact} title="생각의 깊이" desc="깊을수록 답이 늦어질 수 있어요.">
          <NativeSelect aria-label="생각의 깊이" value={list.efforts.includes(now.effort) ? now.effort : ""} onChange={(e) => set("effort", e.target.value)} className={size}>
            <option value="">기본</option>{list.efforts.map((x) => <option key={x} value={x}>{EFFORT[x] ?? x}</option>)}
          </NativeSelect>
        </Pick>
      )}
    </>
  );
}
