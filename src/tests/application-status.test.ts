import { expect, it } from "vitest";
import { applicationDeadline, applicationForOffer, canCompareOffers } from "@/features/application-status";
import { makeEvent, processEvent } from "@/features/agent/engine";
import { buildSeedState } from "@/features/agent/seed";
import { OFFERS } from "@/mocks/users";

const now = "2026-12-22T01:00:00Z";
const seed = () => buildSeedState("dara");

it("마감 시간이 지나도 지원 완료는 별도 상태로 보존한다", () => {
  const deadline = "2026-12-22T09:00:00+09:00";
  expect(applicationDeadline({ deadline, stage: "지원 준비" }, new Date(now))).toBe("접수 마감");
  expect(applicationDeadline({ deadline, stage: "지원 완료" }, new Date(now))).toBe("공고 마감일");
});

it("삼성 오퍼는 정확히 연결된 최종 합격 지원 건에만 배정한다", () => {
  const apps = seed().applications;
  const samsung = apps.find((app) => app.jobId === "samsung-gbs")!;
  const offer = { ...OFFERS[1], company: "삼성전자", applicationId: samsung.id };
  expect(canCompareOffers(samsung.stage)).toBe(false);
  expect(applicationForOffer(offer, apps)).toBeUndefined();
  expect(applicationForOffer(offer, [{ ...samsung, stage: "처우 협의" }])?.id).toBe(samsung.id);
});

it("LG 지원 포기는 해당 지원 건의 대기 작업을 무효화하고 단계 이력을 남긴다", () => {
  const state = seed();
  const lg = state.applications.find((app) => app.jobId === "lg-tvod")!;
  const pending = state.approvals.find((item) => item.applicationId === lg.id && item.status === "대기");
  expect(pending).toBeDefined();
  const event = makeEvent("dara", "APPLICATION_STATUS_CHANGED", lg.jobId, lg.jobVersion, { applicationId: lg.id, toStage: "지원 철회" });
  const result = processEvent(state, event, now);
  expect(result.state.applications.find((app) => app.id === lg.id)?.history.at(-1)?.to).toBe("지원 철회");
  expect(result.state.approvals.find((item) => item.id === pending?.id)?.status).toBe("무효화");
});

it("삼성 최종 합격에서 처우 협의를 거쳐 입사를 확정하면 대기 상태가 남지 않는다", () => {
  const state = seed();
  const samsung = state.applications.find((app) => app.jobId === "samsung-gbs")!;
  const move = (from: typeof state, to: typeof samsung.stage) => processEvent(from,
    makeEvent("dara", "APPLICATION_STATUS_CHANGED", samsung.jobId, samsung.jobVersion, { applicationId: samsung.id, toStage: to }), now);
  const accepted = move(state, "최종 합격");
  const negotiated = move(accepted.state, "처우 협의");
  expect(negotiated.approval?.applicationId).toBe(samsung.id);
  const confirmed = move(negotiated.state, "입사 확정");
  expect(confirmed.state.applications.find((app) => app.id === samsung.id)).toMatchObject({ stage: "입사 확정", aiStatus: "최신" });
  expect(confirmed.state.approvals.find((item) => item.id === negotiated.approval?.id)?.status).toBe("무효화");
});
