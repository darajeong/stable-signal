import { describe, expect, it } from "vitest";
import { buildBaseResumeHtml } from "@/features/resume";
import { moveReasonQuestion } from "@/features/project-interview";
import { PROFILES, PROJECTS } from "@/mocks/users";

describe("내 프로필 칸이 실제로 쓰이는 곳", () => {
  it("어학·수상은 경력기술서 초안에 들어가고, 비어 있으면 빠진다", () => {
    const html = buildBaseResumeHtml(PROFILES.dara, "정다라", PROJECTS.filter((p) => p.userId === "dara"));
    expect(html).toContain("<h2>Languages</h2>");
    expect(html).toContain("영어 OPIc IH");
    expect(html).toContain("Awards &amp; Training");
    const none = buildBaseResumeHtml({ ...PROFILES.dara, languages: [], awards: [] }, "정다라", []);
    expect(none).not.toContain("Languages");
    expect(none).not.toContain("Awards");
  });

  it("이직 이유는 경력자의 '왜 이직하세요?' 질문이 되고, 적은 이유를 힌트로 보여 준다", () => {
    const q = moveReasonQuestion(PROFILES.dara)!;
    expect(q.source).toBe("내 프로필 · 이직 이유");
    expect(q.hint).toContain(PROFILES.dara.moveReason);
    expect(q.basis[0].kind).toBe("내 프로필");
    expect(moveReasonQuestion({ ...PROFILES.dara, moveReason: " " })).toBeNull();
    expect(moveReasonQuestion({ ...PROFILES.dara, segment: "신입" })).toBeNull();
  });
});
