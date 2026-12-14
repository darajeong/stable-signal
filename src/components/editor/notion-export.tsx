"use client";
import * as React from "react";
import { Check, FileText, Folder } from "lucide-react";
import { Dialog, DialogContent } from "@/components/ui/overlay";
import { Button } from "@/components/ui/button";
import { Badge, Callout, SimBadge } from "@/components/ui/primitives";
import { useData } from "@/stores/data";
import { uid } from "@/lib/utils";
import { toast } from "sonner";

const PAGES = ["Stable Signal / 지원 전략", "Stable Signal / 기업 리서치", "커리어 회고 노트", "새 페이지 만들기"];

/** Notion 내보내기 — 대상 선택 → 미리보기 → 승인 → 모의 생성 (실제 API 호출 없음) */
export function NotionExport({ open, onOpenChange, title, preview }: { open: boolean; onOpenChange: (v: boolean) => void; title: string; preview: string }) {
  const [step, setStep] = React.useState<1 | 2 | 3>(1);
  const [target, setTarget] = React.useState(PAGES[0]);
  const keyRef = React.useRef(uid("notion"));
  const update = useData((s) => s.update);
  React.useEffect(() => { if (open) { setStep(1); keyRef.current = uid("notion"); } }, [open]);
  const approve = () => {
    const key = keyRef.current;
    update((d) => d.outbox.some((o) => o.idempotencyKey === key) ? {} : ({ outbox: [{ id: uid("out"), userId: d.userId, approvalId: key, channel: "Notion(모의)", to: target, subject: title, body: preview.slice(0, 2000), createdAt: new Date().toISOString(), idempotencyKey: key }, ...d.outbox] }));
    setStep(3);
    toast.success("Notion 페이지를 모의 생성했어요.", { description: "모의 발송함에서 확인할 수 있어요. 실제 Notion에는 생성되지 않아요." });
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Notion으로 내보내기" desc={<span className="inline-flex items-center gap-2">단계 {step}/3 <SimBadge label="모의 생성" /></span>} size="lg"
        footer={step === 1 ? <Button size="sm" onClick={() => setStep(2)}>다음 · 미리보기</Button> : step === 2 ? <><Button variant="secondary" size="sm" onClick={() => setStep(1)}>이전</Button><Button size="sm" onClick={approve}><Check />승인하고 생성</Button></> : <Button size="sm" onClick={() => onOpenChange(false)}>닫기</Button>}>
        {step === 1 && (
          <div className="space-y-2">
            <div className="text-[13px] font-medium text-fg-2">대상 페이지 선택</div>
            {PAGES.map((p) => <button key={p} onClick={() => setTarget(p)} className={`flex w-full items-center gap-3 rounded-[10px] border px-4 py-3 text-left text-[14px] ${target === p ? "border-primary bg-primary-surface" : "border-border hover:bg-surface-2"}`}><Folder className="size-4 text-muted" />{p}{target === p && <Check className="ml-auto size-4 text-primary" />}</button>)}
            <Callout tone="info" className="mt-3">Notion 연동은 환경설정에서 연결할 수 있어요. 현재는 연결 없이 모의로 생성합니다.</Callout>
          </div>
        )}
        {step === 2 && (
          <div>
            <div className="mb-2 flex items-center gap-2 text-[13px]"><FileText className="size-4" /><b>{target}</b> / {title}</div>
            <pre className="max-h-[380px] overflow-auto rounded-[12px] border border-border bg-surface-2 p-4 font-sans text-[13px] leading-relaxed whitespace-pre-wrap scroll-thin">{preview}</pre>
          </div>
        )}
        {step === 3 && (
          <div className="flex flex-col items-center py-8 text-center"><span className="flex size-12 items-center justify-center rounded-full bg-success-surface text-success"><Check className="size-6" /></span><div className="mt-3 text-[16px] font-semibold">모의 생성 완료</div><p className="mt-1 text-[13px] text-muted">{target} 아래에 &lsquo;{title}&rsquo; 페이지가 생성된 것으로 기록했어요.</p><Badge className="mt-3" tone="outline">모의 발송함 1건 · 중복 승인 시에도 1건만 기록</Badge></div>
        )}
      </DialogContent>
    </Dialog>
  );
}
