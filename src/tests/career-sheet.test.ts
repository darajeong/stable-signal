import { describe, expect, it } from "vitest";
import { addNotes, adoptRolePlan, applyMatch, basePlan, checksOf, EMPTY_PLAN, emptyYears, finalBlocks, hiddenParts, isOn, itemOf, matchBody, plainText, questionsOf, roleTarget, setOn, sheetBody, sheetTargets, sortProjects, sourceOf, statusOf, wantsOf, yearsText, type SheetItem, type SheetPlan } from "@/features/career-sheet";
import { inDocument } from "@/features/resume-focus";
import { introLines, withoutPersonal, type IntroPart } from "@/features/career-intro";
import { blocksToHtml, htmlToBlocks, projectBlock } from "@/features/resume";
import { projectLines } from "@/features/agent/signals";
import { recordId, type JobRecord } from "@/features/job-history";
import type { SheetAi } from "@/features/site-ai/client";
import type { Project } from "@/types";

const NOW = new Date("2026-12-27T00:00:00+09:00");
const make = (id: string, more: Partial<Project> = {}): Project => ({ id, userId: "u", name: `프로젝트 ${id}`, originalName: "", period: { start: "2024-01", end: "2024-06" }, org: "가상미디어", purpose: "", problem: "", process: "", role: "", outcome: "분석을 통해 해지율 12%에서 8%로 감소", quantitative: [], qualitative: [], tools: ["SQL"], knowledge: [], roles: [{ kind: "문제 해결", text: "위험 고객 분류" }], competencies: [], industries: [], evidence: [], aiTags: [], updatedAt: "", ...more });
const ai = (more: Partial<SheetAi> = {}): SheetAi => ({ name: "해지 위험 고객 분석", outcome: "행동 분석을 통해 해지율 12%에서 8%로 감소", result: "해지율 12%에서 8%로 감소", roles: [{ kind: "문제 해결", text: "위험 고객 분류" }], tools: ["SQL"], knowledge: ["고객 세분화"], kpi: "해지율", fit: "보통", fit_note: "", questions: [], tips: [], doubt: [], ...more });
const item = (p: Project, more: Partial<SheetAi> = {}, extra: Partial<SheetItem> = {}): SheetItem => ({ ...itemOf(p, ai(more), "2026-12-27"), ...extra });

describe("경력기술서 쓰기", () => {
  it("AI가 쓴 글은 내가 확인해야 완료가 된다", () => {
    const p = make("a");
    expect(statusOf(p)).toBe("작성 전");
    expect(statusOf(p, item(p))).toBe("확인 전");
    expect(statusOf(p, item(p, { questions: [{ about: "협업", question: "누구와 했나요?" }] }))).toBe("추가 정보 필요");
    expect(statusOf(p, item(p, {}, { checkedAt: "2026-12-27" }))).toBe("작성 완료");
    // 확인을 눌렀어도 비어 있는 칸이 있으면 완료가 아니다
    expect(statusOf({ ...p, period: { start: "2024-01", end: "" } }, item(p, {}, { checkedAt: "2026-12-27" }))).toBe("추가 정보 필요");
  });

  it("이미 답한 것은 다시 묻지 않고, 답은 고칠 수 있다", () => {
    const p = make("a", { outcome: "", roles: [] });
    expect(questionsOf(p).map((q) => q.about)).toEqual(["전후 변화", "역할"]);
    const notes = addNotes(p, [{ about: "역할", question: "?", answer: " 분석 " }, { about: "협업", question: "?", answer: "  " }]);
    expect(notes).toEqual([{ about: "역할", question: "?", answer: "분석" }]);
    expect(questionsOf({ ...p, notes }).map((q) => q.about)).toEqual(["전후 변화"]);
    expect(addNotes({ ...p, notes }, [{ about: "역할", question: "?", answer: "기획" }])).toHaveLength(1);
  });

  it("보낼 때 연락처를 가리고, 직접 고친 글은 고친 글로 보낸다", () => {
    const p = make("a", { process: "문의 010-1234-5678 me@example.com", notes: [{ about: "협업", question: "누구와?", answer: "CS팀" }] });
    const body = sheetBody(p, roleTarget("CRM 마케터"), ["해지율"], item(p, {}, { edited: true, outcome: "내가 고친 성과 30%" }));
    expect(JSON.stringify(body)).not.toMatch(/1234-5678|example\.com/);
    expect(body).toMatchObject({ target: "CRM 마케터", kpis: ["해지율"], notes: [{ answer: "CS팀" }], project: { outcome: "내가 고친 성과 30%", period: "2024.01 ~ 2024.06 (6개월)", roles: ["문제 해결: 위험 고객 분류"] } });
    expect(sheetBody(p, undefined, [], item(p)).project.outcome).toBe(p.outcome); // AI가 쓴 글은 사실로 보내지 않는다
    expect(sourceOf({ ...p, outcome: "바뀜" })).not.toBe(sourceOf(p));
  });

  it("최근 순, 직무 관련 순, 직접 정한 순서로 늘어놓는다", () => {
    const list = [make("old", { period: { start: "2020-01", end: "2020-05" } }), make("now", { period: { start: "2025-01", end: "현재" } }), make("mid")];
    const items = { old: item(list[0], { fit: "높음" }), now: item(list[1], { fit: "낮음" }) };
    const ids = (sort: "recent" | "fit" | "custom", order: string[] = []) => sortProjects(list, { items, sort, order }).map((p) => p.id);
    expect(ids("recent")).toEqual(["now", "mid", "old"]);
    expect(ids("fit")).toEqual(["old", "mid", "now"]);
    expect(ids("custom", ["mid", "old"])).toEqual(["mid", "old", "now"]);
    // 기본 경력기술서는 전에 '직무에 가까운 순'이었어도 최근 것부터 놓는다
    const fit: SheetPlan = { ...EMPTY_PLAN, sort: "fit" };
    expect([basePlan("none", fit).sort, basePlan("job:1", fit).sort, basePlan("none", { ...fit, sort: "custom" }).sort]).toEqual(["recent", "fit", "custom"]);
  });

  it("작성 기준은 권하기만 한다", () => {
    const p = make("a", { outcome: "만족도가 좋아짐" });
    expect(emptyYears([p], 3, NOW)).toEqual([2025, 2026]);
    expect(emptyYears([p], 0, NOW)).toEqual([]);
    expect(checksOf(p)).toHaveLength(2); // 숫자가 없고 역할이 3개보다 적다
    expect(checksOf(make("b", { roles: ["가", "나", "다"].map((text) => ({ kind: "", text })) }))).toEqual([]);
    expect([yearsText(5.5), yearsText(0.5), yearsText(4), yearsText(0)]).toEqual(["5년 6개월", "6개월", "4년", ""]);
  });

  it("최종 문서는 정해 둔 형식이고 질문과 제안은 들어가지 않는다", () => {
    const p = make("a"), written = item(p, { questions: [{ about: "협업", question: "누구와 했나요?" }], tips: [{ kind: "직무 연결", text: "이렇게 해 보세요" }] });
    const blocks = finalBlocks({ name: "가상인", target: roleTarget("CRM 마케터"), totalYears: 5, projects: [p], items: { a: written } });
    expect(blocks.map((b) => b.text)).toEqual(["가상인 · 경력기술서", "지원 직무: CRM 마케터 · 총 경력: 5년", "Project Experience", "해지 위험 고객 분석", "1. 기간: 2024.01 ~ 2024.06 (6개월)", "2. 핵심성과", "행동 분석을 통해 해지율 12%에서 8%로 감소", "3. 담당 역할", "위험 고객 분류", "4. 기술", "활용 기술·도구: SQL", "업무 지식·프로세스: 고객 세분화"]);
    expect(plainText(blocks)).toContain("\n\n해지 위험 고객 분석\n1. 기간: 2024.01");
  });

  it("소개는 프로젝트 앞에, 자격증과 수상은 맨 뒤에 있는 것만 넣고 끈 것은 뺀다", () => {
    const facts = {
      resumeBirth: "1990-01-02", gender: "여성" as const, education: ["가나대학교 (2012.03 ~ 2016.02) | 경영학과 학사 (3.8 / 4.5)"], learned: ["가나과학원 데이터 과정 (2025.03 ~ 2025.08, 수료): 가설 검정, SQL"],
      strengths: ["협업: 디자이너와 일정 조율"], work: ["가나미디어 (2018.04 ~ 2024.06)"], certificates: ["ADsP – 한국데이터산업진흥원 (2021.05.29)"], languages: [], awards: ["사내 혁신상", "다라 교육 과정 수료"],
      activities: ["가나 봉사단 (2011.03 – 2012.02)"], skillGroups: ["Data Analysis: SQL, Python (pandas, NumPy)", "Microsoft: Word"], skills: ["Figma"],
    };
    const lines = (hide?: IntroPart[]) => finalBlocks({ name: "가상인", totalYears: 0, projects: [], items: {}, facts, hide }).map((b) => `${b.tag} ${b.text}`);
    expect(lines()).toEqual([
      "h1 가상인 · 경력기술서", "h2 Personal Information", "p DOB : 1990.01.02", "p Gender : Female",
      "h2 Education", "h3 가나대학교 (2012.03 ~ 2016.02)", "p 경영학과 학사 (3.8 / 4.5)",
      "h2 Professional Development", "h3 가나과학원 데이터 과정 (2025.03 ~ 2025.08, 수료)", "p 가설 검정, SQL", "h3 다라 교육 과정 수료",
      "h2 Strengths", "li 협업: 디자이너와 일정 조율", "h2 Experience", "h3 가나미디어 (2018.04 ~ 2024.06)", "h2 Project Experience",
      "h2 Certificates", "li ADsP – 한국데이터산업진흥원 (2021.05.29)", "h2 Activities", "li 가나 봉사단 (2011.03 – 2012.02)", "h2 Awards", "li 사내 혁신상",
      "h2 Skills", "li Data Analysis: SQL, Python (pandas, NumPy)", "li Microsoft: Word",
    ]);
    // 자격증·어학·수상을 한 칸으로 끄던 때에 꺼 둔 것은 꺼진 채로 둔다
    expect(lines(hiddenParts({ hide: ["personal", "work", "extra"] })).filter((x) => x.startsWith("h2"))).toEqual(["h2 Education", "h2 Professional Development", "h2 Strengths", "h2 Project Experience", "h2 Skills"]);
    expect(hiddenParts({ facts: false })).toHaveLength(8); // 예전에 '학력·자격증 넣기'를 꺼 둔 사람
    expect(hiddenParts({ facts: false, hide: ["work"] })).toEqual(["work"]);
    const html = withoutPersonal(blocksToHtml(finalBlocks({ name: "가상인", totalYears: 0, projects: [], items: {}, facts }).map((b, i) => ({ ...b, id: `${i}`, section: "" }))));
    expect(html).not.toMatch(/1990|Female|Personal/);
    expect(html).toContain("가나대학교");
  });

  it("기술을 따로 묶지 않았으면 내 프로필의 보유 기술을 분야별로 묶어 보여 준다", () => {
    const skills = (x: Parameters<typeof introLines>[0]) => introLines(x).skills.map((b) => `${b.tag} ${b.text}`);
    expect(skills({ skills: ["Salesforce", "엑셀", "SQL", "Google Sheets", "가나툴", "Python 기초"] })).toEqual(["h2 Skills", "li Data Analysis: SQL, Python 기초", "li Microsoft: 엑셀", "li Google Suite: Google Sheets", "li CRM Tool: Salesforce", "li Tools: 가나툴"]);
    expect(skills({ skills: ["SQL"], skillGroups: [] })).toEqual([]); // 모두 지웠으면 다시 채우지 않는다
  });

  it("문서로 저장해도 어느 프로젝트인지 알아본다", () => {
    const p = make("a", { titles: ["해지 위험 고객 분석"] });
    const html = blocksToHtml(finalBlocks({ name: "가상인", totalYears: 0, projects: [p], items: { a: item(p) }, facts: { work: ["가나미디어 (2018.04 ~ 현재)"] } }).map((b, i) => ({ ...b, id: `${i}`, section: "" })));
    const blocks = htmlToBlocks(html);
    expect(inDocument(blocks, p)).toBe(true);
    expect(inDocument(blocks, { name: p.name })).toBe(false);
    expect(projectLines(html, [p])).toMatchObject([{ projectId: "a", line: "핵심성과: 행동 분석을 통해 해지율 12%에서 8%로 감소" }]);
    expect(projectBlock(make("b")).map((b) => b.text.split(":")[0])).toEqual(["프로젝트 b", "1. 기간", "2. 핵심성과", "분석을 통해 해지율 12%에서 8%로 감소", "3. 담당 역할", "위험 고객 분류", "4. 기술", "활용 기술·도구"]);
  });

  it("직접 고친 사실과 부탁하며 적은 말은 AI가 다시 써도 잃지 않는다", () => {
    const p = make("a"), mine = item(p, {}, { edited: true, outcome: "내가 고친 성과 30%" });
    const again = itemOf(p, ai({ outcome: "AI가 다시 쓴 글" }), "2026-12-28", mine, "디자이너와 같이 했다고 써 줘");
    expect(again.edited).toBeUndefined();
    const body = sheetBody(p, undefined, [], again, { ask: "더 짧게", now: "지금 글" });
    expect(body).toMatchObject({ project: { outcome: "내가 고친 성과 30%" }, said: ["디자이너와 같이 했다고 써 줘"], ask: "더 짧게", now: "지금 글" });
    expect(itemOf(p, ai(), "2026-12-29", again).own?.outcome).toBe("내가 고친 성과 30%");
  });

  it("공고에 맞는 프로젝트만 켜고, 맞는 순서로 늘어놓는다", () => {
    const list = ["a", "b", "c"].map((id) => make(id)), ids = ["a", "b", "c"];
    const found = { points: [{ label: "성과 분석", quote: "데이터로 성과 분석", projects: ["c"] }, { label: "영어", quote: "", projects: [] }], kpis: ["해지율"], picks: [{ id: "c", why: "해지율 감소" }, { id: "a", why: "" }, { id: "지운 것", why: "" }] };
    const plan: SheetPlan = { ...EMPTY_PLAN, ...applyMatch(EMPTY_PLAN, found, ids, "2026-12-27", true) };
    expect(sortProjects(list, plan).filter((p) => isOn(plan, p.id)).map((p) => p.id)).toEqual(["c", "a"]);
    expect([wantsOf(plan.match, "c"), wantsOf(plan.match, "a")]).toEqual([["성과 분석: 데이터로 성과 분석"], ["성과 분석: 데이터로 성과 분석", "영어"]]);
    expect(isOn(plan, "나중에 생긴 것")).toBe(false); // 공고용 문서에는 저절로 끼어들지 않는다
    expect(isOn(EMPTY_PLAN, "나중에 생긴 것")).toBe(true); // 기본 경력기술서에는 저절로 들어간다
    expect(isOn({ ...plan, ...setOn(plan, ["나중에 생긴 것", "b"], true) }, "나중에 생긴 것")).toBe(true);
    expect(isOn({ ...plan, ...setOn(plan, ["c"], false) }, "c")).toBe(false);
    // 이미 써 둔 글이 있거나 맞는 것이 없으면 켜고 끈 것을 건드리지 않는다
    expect(Object.keys(applyMatch(EMPTY_PLAN, found, ids, "", false))).toEqual(["match"]);
    expect(Object.keys(applyMatch(EMPTY_PLAN, { ...found, picks: [] }, ids, "", true))).toEqual(["match"]);
  });

  it("공고를 고를 때 보내는 글은 서버가 받는 길이를 넘지 않는다", () => {
    const long = Array.from({ length: 160 }, (_, i) => make(`p${i}`, { process: "가".repeat(3000) }));
    const body = matchBody(long, { company: "가상커머스", title: "", responsibilities: [], required: [], preferred: [], text: "" }, {});
    expect(body.projects).toHaveLength(150);
    expect(body.projects.reduce((n, p) => n + p.text.length, 0)).toBeLessThan(80_000);
    expect(body.projects[0]).toMatchObject({ id: "p0", period: "2024.01 ~ 2024.06 (6개월)" });
  });

  it("희망 직무로 써 둔 글은 기본 경력기술서로 옮기고 잃지 않는다", () => {
    const plan = (...ids: string[]): SheetPlan => ({ ...EMPTY_PLAN, items: Object.fromEntries(ids.map((id) => [id, item(make(id))])) });
    const moved = adoptRolePlan({ careerSheets: { "role:기획": plan("a"), "role:마케팅": plan("a", "b") } });
    expect(moved?.careerTarget).toBe("none");
    expect(Object.keys(moved!.careerSheets).sort()).toEqual(["none", "role:기획"]);
    expect(Object.keys(moved!.careerSheets.none.items)).toEqual(["a", "b"]);
    expect(Object.keys(adoptRolePlan({ careerTarget: "role:기획", careerSheets: { "role:기획": plan("a"), "role:마케팅": plan("a", "b") } })!.careerSheets.none.items)).toEqual(["a"]);
    expect(adoptRolePlan({ careerTarget: "record:x", careerSheets: { "role:기획": plan("a") } })?.careerTarget).toBe("record:x");
    expect(adoptRolePlan({ careerSheets: { none: plan("a"), "role:기획": plan("b") } })).toBeNull();
    expect(adoptRolePlan({})).toBeNull();
  });

  it("내 공고에서 고르고, 희망 직무는 전에 써 둔 글이 있을 때만 남긴다", () => {
    const text = "주요 업무\n- CRM 캠페인 운영\n자격 요건\n- SQL 사용";
    const rec = { id: recordId({ text }), kind: "custom", companyName: "가상커머스", title: "CRM 마케터", roleKey: "pm", segment: "경력", at: "", saved: false, requiredMet: 0, requiredTotal: 0, text } as unknown as JobRecord;
    const d = { applications: [{ jobId: "lg-tvod" }], jobHistory: [rec], jobVersions: {}, knownVersions: {}, profile: { desiredRoles: ["서비스 기획"] }, careerSheets: { "role:데이터 분석가": { ...EMPTY_PLAN, items: { a: item(make("a")) } }, "role:빈 직무": EMPTY_PLAN } };
    const list = sheetTargets(d);
    expect(list.map((t) => [t.group, t.key])).toEqual([["내 공고", `record:${rec.id}`], ["내 공고", "job:lg-tvod"], ["희망 직무", "role:데이터 분석가"]]);
    expect(list[0]).toMatchObject({ label: "가상커머스 · CRM 마케터", custom: { jdText: text }, posting: { company: "가상커머스" } });
    expect(sheetTargets(d, "record:지운-공고")).toHaveLength(3);
  });
});
