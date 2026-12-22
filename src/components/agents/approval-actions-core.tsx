"use client";
import type { ApprovalRequest } from "@/types";
import { useData, useMe } from "@/stores/data";
import { tellReady } from "@/features/backend/alerts";
import { toast } from "sonner";

/** 승인·거절·나중에 — 결과를 토스트로 알려 준다 (승인 직전 최신 버전·만료 확인은 엔진이 수행) */
export function useApprovalActions() {
  const { user } = useMe();
  const approve = useData((s) => s.approveRequest);
  const reject = useData((s) => s.rejectRequest);
  const snooze = useData((s) => s.snoozeRequest);
  return {
    approve: (a: ApprovalRequest, opts?: { choices?: Record<string, string> }) => {
      const r = approve(a.id, opts);
      const map: Record<string, [string, string]> = {
        APPROVED: ["승인했어요.", [r.effect, r.outboxCreated ? "보낸 기록에 1건 남겼어요. 실제로 발송되지는 않아요." : "이미 발송 기록이 있어 중복 기록하지 않았어요."].filter(Boolean).join(" ")],
        ALREADY_DECIDED: ["이미 처리된 요청이에요.", "중복 발송은 기록하지 않았어요."],
        REJECTED_FINAL: ["거절된 요청은 다시 승인할 수 없어요.", ""],
        INVALIDATED_BY_NEW_VERSION: ["최신 공고 버전이 도착해 이 요청은 무효화됐어요.", "최신 수정안을 확인해 주세요."],
        EXPIRED: ["승인 기한이 지났어요.", ""],
        NOT_FOUND: ["요청을 찾을 수 없어요.", ""],
        FORBIDDEN: ["권한이 없어요.", ""],
      };
      const [t, d] = map[r.code];
      (r.ok ? toast.success : toast.error)(t, { description: d || undefined });
      if (r.code === "APPROVED") tellReady(a, user.name);
      return r;
    },
    reject: (a: ApprovalRequest) => {
      if (reject(a.id)) toast("거절했어요. 이 요청은 다시 진행되지 않아요.");
      else toast.error("처리할 수 없는 요청이에요. 최신 상태를 확인해 주세요.");
    },
    snooze: (a: ApprovalRequest) => {
      if (snooze(a.id)) toast("나중에 확인할 목록으로 옮겼어요.");
      else toast.error("처리할 수 없는 요청이에요. 최신 상태를 확인해 주세요.");
    },
  };
}
