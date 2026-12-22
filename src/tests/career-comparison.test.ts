import { expect, it } from "vitest";
import { buildSeedState } from "@/features/agent/seed";
import { careerComparison } from "@/features/career-comparison";
import { recommendRoles } from "@/features/job-recommend";
import { DOCUMENTS } from "@/mocks/users";

it("다라의 데이터 분석 목표를 프로젝트가 뒷받침할 때 먼저 보여 준다", () => {
  const dara = buildSeedState("dara");
  const first = recommendRoles(dara.projects, dara.profile.desiredRoles[0])[0];
  expect(first).toMatchObject({ role: "data-analyst", goalAligned: true });
  expect(first.projects.length).toBeGreaterThan(0);
});

it("LG SQL과 삼성 시장·재무 분석을 출처에 연결하고 실무 기간은 별도로 확인한다", () => {
  const dara = buildSeedState("dara");
  const [lg, samsung] = careerComparison({ ...dara, documents: DOCUMENTS });
  expect(lg.rows[0].project?.id).toBe("p-data");
  expect(lg.rows[0].gap).toContain("로그");
  expect(samsung.rows.slice(0, 2).map(row => row.project?.id)).toEqual(["p-sea", "p-kaist"]);
  expect(samsung.rows[1].sources[0].id).toBe("doc-kaist");
  expect(samsung.rows[2].gap).toContain("기간");
  const seoyun = buildSeedState("seoyun");
  expect(careerComparison({ ...seoyun, documents: DOCUMENTS }).flatMap(item => item.rows).every(row => !row.project)).toBe(true);
  const archived = { ...dara, projects: dara.projects.map(item => ({ ...item, archived: true })), documents: DOCUMENTS };
  expect(careerComparison(archived).flatMap(item => item.rows).every(row => !row.project)).toBe(true);
});
