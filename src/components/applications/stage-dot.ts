import type { AppStage } from "@/types";

/** 지원 단계 점 색 (지원 현황 칸반·준비 흐름 칩에서 같이 쓴다) */
export const STAGE_DOT: Record<AppStage, string> = { "관심 기업": "bg-muted", "지원 준비": "bg-info", "지원 완료": "bg-primary", "서류 합격": "bg-primary", "면접 진행": "bg-warning", "최종 합격": "bg-success", "처우 협의": "bg-success", "입사 확정": "bg-success", 불합격: "bg-error", "지원 철회": "bg-muted" };
