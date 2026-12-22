"use client";

import { useRef, useState } from "react";
import type { ApprovalRequest } from "@/types";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/overlay";
import { useApprovalActions } from "@/components/agents/approval-actions-core";

const copy = {
  approve: { title: "승인할 내용을 확인하세요", confirm: "승인 확정", detail: "아래 내용이 모의 발송함에 기록돼요." },
  reject: { title: "이 요청을 거절할까요?", confirm: "거절 확정", detail: "거절하면 이 요청은 다시 승인할 수 없어요." },
  later: { title: "나중에 확인할까요?", confirm: "나중에 확인으로 이동", detail: "검토 기한까지 나중에 확인 목록에서 다시 열 수 있어요." },
} as const;

export function ReviewDecision({ approval, editing }: { approval: ApprovalRequest; editing: boolean }) {
  const [intent, setIntent] = useState<keyof typeof copy | null>(null);
  const submitted = useRef(false);
  const actions = useApprovalActions();
  const pending = approval.status === "대기" || approval.status === "나중에";
  const current = intent ? copy[intent] : null;
  const begin = (choice: keyof typeof copy) => {
    submitted.current = false;
    setIntent(choice);
  };

  const commit = () => {
    if (submitted.current || !intent || !pending || editing) return;
    submitted.current = true;
    if (intent === "approve") actions.approve(approval);
    else if (intent === "reject") actions.reject(approval);
    else actions.snooze(approval);
    setIntent(null);
  };

  return (
    <div className="space-y-3 border-t border-border pt-4">
      {pending ? (
        <div className="flex flex-wrap gap-2">
          <Button size="sm" disabled={editing} onClick={() => begin("approve")}>승인 검토</Button>
          <Button size="sm" variant="secondary" disabled={editing} onClick={() => begin("reject")}>거절</Button>
          {approval.status === "대기" && <Button size="sm" variant="ghost" disabled={editing} onClick={() => begin("later")}>나중에 확인</Button>}
        </div>
      ) : (
        <p className="text-sm text-fg-2" role="status">
          {approval.status === "만료" ? "검토 기한이 지나 이 요청을 승인할 수 없어요."
            : approval.status === "무효화" ? "공고가 정정되었거나 요청이 대체되어 이 버전을 승인할 수 없어요."
            : approval.status === "거절" ? "거절된 요청이에요. 모의 발송 기록은 생성되지 않았어요."
            : "승인한 요청이에요. 처리 결과는 보낸 기록에서 확인할 수 있어요."}
        </p>
      )}
      <Dialog open={!!current} onOpenChange={open => { if (!open) setIntent(null); }}>
        {current && (
          <DialogContent title={current.title} desc={current.detail} size="lg" footer={<>
            <Button size="sm" variant="secondary" onClick={() => setIntent(null)}>취소</Button>
            <Button size="sm" variant={intent === "reject" ? "danger" : "primary"} disabled={!pending || editing} onClick={commit}>{current.confirm}</Button>
          </>}>
            <dl className="grid grid-cols-[6rem_minmax(0,1fr)] gap-x-3 gap-y-2 text-sm">
              <dt className="text-muted">검토 대상</dt><dd>{approval.title} · 공고 v{approval.jobVersion}</dd>
              <dt className="text-muted">결과물</dt><dd>{approval.kind}</dd>
              {intent === "approve" && approval.outbox && <>
                <dt className="text-muted">모의 기록 위치</dt><dd>{approval.outbox.to} · {approval.outbox.channel}</dd>
                <dt className="text-muted">제목</dt><dd>{approval.outbox.subject}</dd>
              </>}
            </dl>
            <pre className="mt-4 max-h-64 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-surface-2 p-3 font-sans text-sm">
              {intent === "approve" ? approval.outbox?.body ?? approval.output : approval.change}
            </pre>
            {!pending && <p role="status" className="mt-3 text-sm text-warning">이 요청의 상태가 변경됐어요. 검토 화면에서 확인해 주세요.</p>}
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}
