import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { LG_CORRECTED_TEXT, JOBS } from "@/mocks/jobs";
import { PROJECTS } from "@/mocks/users";

/** 윈도우 git이 줄 끝을 \r\n으로 바꿔 받아도 같게 읽는다. */
const read = (path: string) => readFileSync(path, "utf8").replace(/\r\n/g, "\n");
const ROOT = "data/eval/companies";
const bullets = (text: string, section: string) =>
  text.split(`## ${section}\n`)[1].split("\n## ")[0].split("\n").filter((l) => l.startsWith("- ")).map((l) => l.slice(2));

it.each([["lg-tvod", "LG-TVOD"], ["samsung-gbs", "SAMSUNG-GBS"]])("%s 화면 공고와 서버 검증 공고의 요건·마감이 같다", (id, folder) => {
  for (const v of JOBS.find((j) => j.id === id)!.versions) {
    const text = read(`${ROOT}/jobs/${folder}/v${v.version}.md`);
    expect(bullets(text, "필수 요건")).toEqual(v.required.map((r) => r.text));
    expect(bullets(text, "우대 요건")).toEqual(v.preferred.map((r) => r.text));
    expect(text).toContain(`- 접수 마감: ${v.deadline.slice(0, 10)}`);
  }
});

it("LG 정정 문구와 네 사용자의 경력이 화면과 같다", () => {
  expect(read(`${ROOT}/jobs/LG-TVOD/v3.md`)).toContain(`- ${LG_CORRECTED_TEXT}`);
  const users = ["dara", "hyungjun", "jihoon", "seoyun"];
  for (const [i, id] of users.entries()) {
    PROJECTS.filter((p) => p.userId === id).forEach((p, n) => {
      const text = read(`${ROOT}/users/U${i + 1}/projects/P-${String(n + 1).padStart(2, "0")}.md`);
      expect(text).toContain(`screen_id: ${p.id}\n`);
      expect(text).toContain(p.outcome);
    });
  }
});
