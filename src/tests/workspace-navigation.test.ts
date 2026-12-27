import { expect, it } from "vitest";
import { contextFromPath, respond } from "@/features/ai-chat";
import { rememberLocation, workspaceFavorites, workspaceLocation } from "@/features/workspace-navigation";
import { useData } from "@/stores/data";

const seed = () => {
  useData.getState().resetUser("dara");
  return useData.getState().byUser.dara;
};

it("LG와 삼성 문서 맥락이 섞이지 않고 공고별 근거로 돌아간다", () => {
  const data = seed();
  const lg = contextFromPath("/jobs/lg-tvod", data, new URLSearchParams("tab=match"));
  const samsung = contextFromPath("/studio/cover-letter", data, new URLSearchParams("job=samsung-gbs"));
  expect(lg).toMatchObject({ kind: "job", jobId: "lg-tvod" });
  expect(samsung.label).toContain("삼성전자");
  const result = respond("이 공고의 지원서에 쓸 근거를 보여줘", samsung, data, "정다라")!;
  expect(result.text).toContain("동남아 OTT 시장 조사");
  expect(result.evidence?.some((item) => item.href === "/studio?job=samsung-gbs")).toBe(true);
});

it("최근 항목은 마지막 탭을 남기고 두 공고의 즐겨찾기 주소를 유지한다", () => {
  const data = seed();
  const previous = workspaceLocation("/jobs/lg-tvod", new URLSearchParams("tab=day"), data)!;
  const current = workspaceLocation("/jobs/lg-tvod", new URLSearchParams("tab=match"), data)!;
  const samsung = workspaceLocation("/interview", new URLSearchParams("job=samsung-gbs"), data)!;
  expect(rememberLocation([previous, samsung], current).map((item) => item.href)).toEqual([
    "/jobs/lg-tvod?tab=match&instant=1", "/interview?job=samsung-gbs",
  ]);
  expect(workspaceFavorites(data).map((item) => item.href)).toEqual(expect.arrayContaining([
    "/jobs/lg-tvod?instant=1", "/jobs/samsung-gbs?instant=1",
  ]));
  // DART에서 찾아 별표한 회사는 저장해 둔 이름으로 보인다
  const starred = workspaceFavorites({ ...data, favoriteCompanies: ["lg", "90000001", "90000002"], companyNames: { "90000001": "가상게임즈" } });
  expect(starred.filter((item) => item.href.startsWith("/companies/"))).toEqual([{ href: "/companies/lg", label: "LG전자" }, { href: "/companies/90000001", label: "가상게임즈" }]);
});
