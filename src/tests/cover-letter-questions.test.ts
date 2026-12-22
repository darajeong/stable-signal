import { describe, expect, it } from "vitest";
import { blanksIn, classifyQuestion, crossOverlaps, splitQuestions } from "@/features/cover-letter-questions";
import { draftAnswer, lengthOf } from "@/features/cover-letter";
import { splitParagraphs } from "@/features/headlines";
import { COMPANIES } from "@/mocks/companies";
import { PROJECTS } from "@/mocks/users";

// 실제로 받은 문항 (줄바꿈 없이 이어 붙은 그대로)
const RAW = "귀하가 겪었던 가장 어려운 일이 무엇이었고, 이를 어떻게 극복했는지 서술하여 주십시오. 본인의 삶에 가장 큰 영향을 준 책에 대하여 서술하여 주십시오.본인의 성격상 장단점을 서술하여 주십시오. 단점의 경우 아직 극복하지 않았거나, 못했다고 생각하는 점에 대하여 서술하여 주십시오.지원한 이유와 입사 후 회사에서 이루고 싶은 꿈을 기술하십시오. 본인의 성장과정을 간략히 기술하되 현재의 자신에게 가장 큰 영향을 끼친 사건, 인물 등을 포함하여 기술하시기 바랍니다.최근 사회이슈 중 중요하다고 생각되는 한가지를 선택하고 이에 관한 자신의 견해를 기술해 주시기 바랍니다.경력사항을 중심으로 성취와 실패경험에 대하여 관련 경력분야에서 성취 및 실패의 경험을 1개이상 나열하고, 본인이 배운점 또는 극복과정을 기술해주십시오.입사 후 기여할 수 있는 부분에 대하여 입사후 지원한 모집분야에서 기여할 수 있는 부분을 관련지식, 프로젝트경험 및 기타역량을 기반으로 기술해주십시오. 지원한 분야에 대한 본인의 핵심역량과 열정에 대하여본인이 지원한 직무와 관련된 지식, 프로젝트경험 및 기타역량을 기술해 주십시오.(구체적으로 작성해주시고, 근거 및 사례를 포함해 주십시오.";

describe("문항 나누기·종류", () => {
  it("이어 붙은 9개 문항을 나누고, 보충 설명(단점의 경우…, (구체적으로…)은 앞 문항에 붙인다", () => {
    const qs = splitQuestions(RAW);
    expect(qs.map((q) => classifyQuestion(q.question))).toEqual(["hardship", "book", "personality", "motivation", "growth", "issue", "achievement", "contribution", "competency"]);
    expect(qs[2].question).toContain("단점의 경우");
    expect(qs[8].question).toContain("(구체적으로");
  });
  it("번호와 글자 수 표시는 떼고 글자 수는 따로 가져온다, 줄마다 새 문항", () => {
    expect(splitQuestions("1. 지원 동기 (500자)\n2. 입사 후 포부 800자 이내\n③ 책임감을 발휘한 경험을 쓰시오.")).toEqual([
      { question: "지원 동기", limit: 500 },
      { question: "입사 후 포부", limit: 800 },
      { question: "책임감을 발휘한 경험을 쓰시오.", limit: undefined },
    ]);
  });
  it("'책임'은 책 문항이 아니다", () => {
    expect(classifyQuestion("책임감을 발휘한 경험을 쓰시오.")).not.toBe("book");
  });
});

describe("문항 종류별 초안", () => {
  const company = COMPANIES.find((c) => c.id === "lg")!;
  const project = PROJECTS.find((p) => p.id === "p-ott")!;
  const base = { company, jobTitle: "제휴마케팅", question: "", limit: 800, emphasis: "데이터로 설득하는 실행력", project, tone: "진정성 있는" as const };
  it("데이터에 없는 내용(책)은 지어내지 않고 빈칸으로 남긴다", () => {
    const t = draftAnswer({ ...base, kind: "book" });
    expect(blanksIn(t).length).toBe(3);
    expect(t).not.toContain(project.name); // 책 문항에는 프로젝트를 끌어오지 않는다
  });
  it("사용자가 답을 적으면 빈칸 대신 그 답으로 쓴다", () => {
    const t = draftAnswer({ ...base, kind: "personality", notes: { weakness: "완벽하게 준비하려다 시작이 늦어지는 점", effort: "중간 공유 날짜를 먼저 정하는 습관" } });
    expect(blanksIn(t)).toEqual([]);
    expect(t).toContain("완벽하게 준비하려다");
    expect(t).toContain("데이터로 설득하는 실행력");
  });
  it("모든 종류가 글자 수 안, 600자 이하는 한 문단(입사 후 기여는 첫째·둘째로 나눔), 소제목도 지원", () => {
    for (const kind of ["contribution", "competency", "achievement", "hardship", "personality", "growth", "book", "issue", "general"] as const) {
      for (const limit of [800, 400]) {
        const t = draftAnswer({ ...base, kind, limit, basis: "withoutSpace", headlines: true, seed: 2 });
        expect(lengthOf(t, "withoutSpace")).toBeLessThanOrEqual(limit);
        const ps = splitParagraphs(t);
        expect(ps.length).toBeGreaterThanOrEqual(limit > 600 || kind === "contribution" ? 2 : 1);
        expect(ps.every((p) => p.headline)).toBe(true);
      }
    }
  });
});

describe("문항 사이 겹침", () => {
  it("같은 경험·같은 수치를 찾아 다른 문항 번호를 알려 준다", () => {
    const a = { id: "a", text: "매출 +38%를 만들었습니다.", projectId: "p-ott" };
    const b = { id: "b", text: "그 결과 +38% 성과를 냈습니다.", projectId: "p-ott" };
    const c = { id: "c", text: "전혀 다른 이야기입니다.", projectId: "p-card" };
    const out = crossOverlaps(a, [a, b, c], () => "OTT 제휴");
    expect(out.find((o) => o.kind === "경험")?.with).toEqual(["b"]);
    expect(out.find((o) => o.kind === "수치")).toMatchObject({ value: "+38%", with: ["b"] });
  });
});

describe("조사·직접 입력한 회사·직무", () => {
  it("'을(를)' 같은 표시를 앞 글자 받침에 맞춘다", async () => {
    const { fixJosa } = await import("@/features/cover-letter");
    expect(fixJosa("LG전자은(는) 'Excel, SQL'을(를) 서울(으)로 1년(으)로 0건(이)라는 +12%(이)라는 매출을(를)")).toBe("LG전자는 'Excel, SQL'을 서울로 1년으로 0건이라는 +12%라는 매출을");
  });
  it("직무 이름으로 직무 유형을 짐작한다", async () => {
    const { guessRoleKey } = await import("@/features/cover-letter-questions");
    expect(guessRoleKey("퍼포먼스 마케터")).toBe("digital-mkt");
    expect(guessRoleKey("VOC 분석 담당")).toBe("customer-insight");
    expect(guessRoleKey("CRM 마케터")).toBe("crm-mkt");
  });
  it("기업 분석에 없는 회사는 회사 사실을 지어내지 않고, 적어 준 강조 역량만 쓴다", () => {
    const t = draftAnswer({ kind: "motivation", company: { name: "가나다전자", known: false, themes: [], products: [], need: "파트너십 협상" }, jobTitle: "제휴 기획", question: "", limit: 800, emphasis: "실행력", project: PROJECTS.find((p) => p.id === "p-ott")!, tone: "진정성 있는" });
    expect(t).toContain("가나다전자의 제휴 기획 직무는 파트너십 협상 역량이 무엇보다 중요하다고 생각합니다");
    expect(t).not.toMatch(/가나다전자는 지금/);
  });
});

describe("문제 메모를 문장에 붙이기", () => {
  it("'~됨' '~낮음' 같은 끝을 '~되는 문제'로 바꾼다", async () => {
    const { problemOf } = await import("@/features/cover-letter");
    expect(problemOf("협상이 반복됨")).toBe("협상이 반복되는 문제");
    expect(problemOf("효율이 낮음")).toBe("효율이 낮은 문제");
    expect(problemOf("비교하기 어려움")).toBe("비교하기 어려운 문제");
    expect(problemOf("감정·주제를 놓침")).toBe("감정·주제를 놓치는 문제");
    expect(problemOf("이탈률 72%")).toBe("이탈률 72%(이)라는 문제");
    expect(problemOf("CP 부족")).toBe("CP 부족 문제");
  });
});

describe("강점 문구를 따로 적지 않을 때", () => {
  it("고른 경험의 역량으로 강점을 정하고, '기본' 문체로도 초안을 만든다", async () => {
    const { autoStrength } = await import("@/features/cover-letter");
    const ott = PROJECTS.find((p) => p.id === "p-ott")!;
    expect(autoStrength(ott)).not.toBe("");
    const t = draftAnswer({ kind: "motivation", company: { name: "가나다전자", known: false, themes: [], products: [] }, jobTitle: "제휴 기획", question: "", limit: 800, project: ott, tone: "기본" });
    expect(t).toContain(`제가 가장 자신 있는 역량은 ${autoStrength(ott)}입니다`);
  });
});

describe("문항에 프로젝트 여러 개", () => {
  it("예전 데이터(projectId 하나)도 읽고, 여러 개 중 겹치는 것도 찾는다", async () => {
    const { projectIdsOf } = await import("@/features/cover-letter-questions");
    expect(projectIdsOf({ id: "a", text: "", projectId: "p1" })).toEqual(["p1"]);
    expect(projectIdsOf({ id: "a", text: "", projectId: "p1", projectIds: ["p2", "p3"] })).toEqual(["p2", "p3"]);
    const o = crossOverlaps({ id: "a", text: "", projectIds: ["p2", "p3"] }, [{ id: "b", text: "", projectId: "p3" }], (id) => id);
    expect(o).toEqual([{ kind: "경험", value: "p3", with: ["b"] }]);
  });
});
