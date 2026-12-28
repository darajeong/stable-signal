"use client";
/** 지원 상세에서 같이 쓰는 것: 받은 메일 붙여넣기, 탈락·철회 사유 (게스트의 예시 화면과 로그인한 화면) */
import * as React from "react";
import { RefreshCw, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, Textarea } from "@/components/ui/primitives";
import { COMPETENCIES } from "@/mocks/competencies";
import { cn, uid } from "@/lib/utils";
import { useData, useUserData } from "@/stores/data";
import type { CompetencyKey } from "@/types";

export function AddMail({ appId }: { appId: string }) {
  const update = useData((s) => s.update);
  const [open, setOpen] = React.useState(false);
  const [text, setText] = React.useState("");
  if (!open) return <Button size="xs" variant="secondary" onClick={() => setOpen(true)}><RefreshCw />HR 메일 붙여넣기</Button>;
  return (
    <div className="space-y-2"><Textarea rows={4} value={text} onChange={(e) => setText(e.target.value)} placeholder="받은 메일 본문을 붙여넣으세요" /><div className="flex gap-2"><Button size="xs" onClick={() => { if (!text.trim()) return; update((dd) => ({ applications: dd.applications.map((a) => (a.id === appId ? { ...a, hrMails: [{ id: uid("mail"), at: new Date().toISOString(), from: "붙여넣은 메일", subject: text.split("\n")[0].slice(0, 40), body: text, direction: "수신" as const }, ...a.hrMails] } : a)) })); setText(""); setOpen(false); toast.success("메일을 등록했어요."); }}>등록</Button><Button size="xs" variant="ghost" onClick={() => setOpen(false)}>취소</Button></div></div>
  );
}

const WEAK_OPTIONS: CompetencyKey[] = ["data", "sql", "communication", "strategy", "partnership", "global", "pm", "leadership", "research", "performance"];

/** 탈락·철회 사유 기록 — 재도전 판단(사건 2)의 근거가 된다 */
export function OutcomeForm({ appId }: { appId: string }) {
  const { d } = useUserData();
  const setOutcome = useData((s) => s.setOutcome);
  const app = d.applications.find((a) => a.id === appId)!;
  const [reason, setReason] = React.useState(app.outcome?.reason ?? "");
  const [weak, setWeak] = React.useState<CompetencyKey[]>(app.outcome?.weakComps ?? []);
  return (
    <Card className="p-5">
      <div className="flex items-center gap-2 text-[15px] font-semibold"><RotateCcw className="size-4 text-primary" />{app.stage === "불합격" ? "탈락" : "철회"} 사유 기록</div>
      <p className="mt-1 text-[13px] text-muted">같은 회사에 새 자리가 열리면 이 기록을 바탕으로 지난번과 비교해 재도전 전략을 준비해요. 기록이 없으면 판단을 보류해요.</p>
      <Textarea className="mt-3" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="예: 1차 면접에서 SQL 분석 과정을 구체적으로 설명하지 못함" aria-label="사유" />
      <div className="mt-3 text-[12px] font-medium text-fg-2">아쉬웠던 역량</div>
      <div className="mt-1.5 flex flex-wrap gap-1.5">{WEAK_OPTIONS.map((k) => { const on = weak.includes(k); return <button key={k} type="button" aria-pressed={on} onClick={() => setWeak((w) => (on ? w.filter((x) => x !== k) : [...w, k]))} className={cn("rounded-full border px-2.5 py-1 text-[12px] transition", on ? "border-primary bg-primary-surface text-primary" : "border-border text-fg-2 hover:border-border-strong")}>{COMPETENCIES[k]?.label ?? k}</button>; })}</div>
      <Button size="sm" className="mt-4" disabled={!reason.trim()} onClick={() => { setOutcome(appId, { reason: reason.trim(), weakComps: weak }); toast.success("사유를 기록했어요.", { description: "같은 회사의 새 공고가 오면 재도전 비교에 사용돼요." }); }}>저장</Button>
    </Card>
  );
}
