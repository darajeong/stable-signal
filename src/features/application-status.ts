import type { Application, AppStage, Offer } from "@/types";
import { COMPANIES } from "@/mocks/companies";
import { seoulDay } from "@/lib/schedule";

export function canCompareOffers(stage: AppStage) {
  return stage === "최종 합격" || stage === "처우 협의" || stage === "입사 확정";
}

export function acceptsNewSubmission(stage: AppStage) {
  return stage === "관심 기업" || stage === "지원 준비";
}

export function applicationDeadline(app: Pick<Application, "deadline" | "stage">, now = new Date()) {
  if (!app.deadline) return "마감일 모름";
  if (!acceptsNewSubmission(app.stage)) return "공고 마감일";
  const deadline = app.deadline.includes("T") ? Date.parse(app.deadline) : Date.parse(`${app.deadline}T23:59:59.999+09:00`);
  if (deadline < now.getTime()) return "접수 마감";
  return seoulDay(app.deadline) === seoulDay(now) ? "오늘 마감" : "접수 중";
}

export function applicationForOffer(offer: Offer, apps: Application[]) {
  const eligible = apps.filter((app) => canCompareOffers(app.stage));
  if (offer.isCurrent) return undefined;
  if (offer.applicationId) return eligible.find((app) => app.id === offer.applicationId);
  const company = COMPANIES.find((item) => item.name === offer.company);
  const matches = eligible.filter((app) => app.companyId === company?.id);
  return matches.length === 1 ? matches[0] : undefined;
}
