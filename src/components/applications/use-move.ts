"use client";
/** 로그인한 사람의 지원 단계를 옮기고, 그 단계에서 이어서 할 일을 알려 준다 */
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { tellPassed } from "@/features/backend/alerts";
import { useData, useUserData } from "@/stores/data";
import type { Application, AppStage } from "@/types";

const NEXT: Partial<Record<AppStage, { label: string; href: (id: string) => string }>> = {
  "지원 준비": { label: "준비 이어 가기", href: (id) => `/applications/${id}` },
  "서류 합격": { label: "면접 일정 넣기", href: (id) => `/applications/${id}?tab=interview` },
  "면접 진행": { label: "면접 일정 넣기", href: (id) => `/applications/${id}?tab=interview` },
  "최종 합격": { label: "조건 정리하기", href: (id) => `/applications/offers?app=${id}` },
  "처우 협의": { label: "조건 정리하기", href: (id) => `/applications/offers?app=${id}` },
  "입사 확정": { label: "입사 준비 보기", href: (id) => `/applications/onboarding?app=${id}` },
  "불합격": { label: "사유 적어 두기", href: (id) => `/applications/${id}?tab=history` },
  "지원 철회": { label: "사유 적어 두기", href: (id) => `/applications/${id}?tab=history` },
};

export function useMoveMine() {
  const move = useData((s) => s.moveApplication), router = useRouter(), { user } = useUserData();
  return (app: Application, stage: AppStage) => {
    if (app.stage === stage) return;
    move(app.id, stage);
    const next = NEXT[stage];
    toast.success(`${stage} 단계로 옮겼어요.`, next && { action: { label: next.label, onClick: () => router.push(next.href(app.id)) } });
    if (stage === "서류 합격") void tellPassed(app, user.name);
  };
}
