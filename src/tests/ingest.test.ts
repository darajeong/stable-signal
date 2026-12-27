import { describe, expect, it } from "vitest";
import { findDuplicate, isDue, joinAi, READ_FORMAT, readDocument, sameProject, splitText } from "@/features/ingest";
import { BackendError } from "@/features/backend/client";
import { readAll, readPart } from "@/components/career/use-ingest";
import { DRAFT_TAG } from "@/features/projects-from-docs";
import type { ReadAi } from "@/features/site-ai/client";
import { topRecommended } from "@/features/job-recommend";
import { DOCUMENTS, PROFILES, PROJECTS } from "@/mocks/users";
import type { CareerDocument } from "@/types";
import { extractTextFromFile } from "@/lib/file-extract";

const NOW = new Date("2026-12-20T09:00:00+09:00");
const dara = { userId: "dara", projects: PROJECTS.filter((p) => p.userId === "dara"), profile: PROFILES.dara };
const txt = (name: string, text: string, kind: CareerDocument["kind"] = "경력기술서"): CareerDocument => ({ id: `d-${name}`, userId: "dara", name, kind, size: text.length, mime: "text/plain", uploadedAt: "", status: "분석 완료", inUse: true, simulated: false, extractedText: text });

it("본문을 읽지 않은 링크와 이미지에서 경력 초안을 만들지 않는다", () => {
  for (const doc of [
    { ...txt("예시 링크", ""), status: "링크" as const, url: "https://example.com/project" },
    { ...txt("예시 이미지.png", ""), status: "원본 보관" as const, mime: "image/png" },
  ]) expect(readDocument(dara, doc, NOW).projects).toEqual([]);
});

const BODY = `[프로젝트] 구독 해지 방어 캠페인
문제: 해지율 상승
역할: 캠페인 기획 리드
성과: 해지율 12% → 8%
도구: SQL, Braze

[프로젝트] 파트너 정산 자동화
문제: 수작업 정산 오류
역할: 요건 정의
성과: 정산 시간 70% 단축
도구: Excel VBA
SQLD 취득`;

it("TXT 파일의 본문을 브라우저 추출 경로에서 읽고 초안에 원본 ID를 연결한다", async () => {
  const file = new File([BODY], "합성 경력기술서.txt", { type: "text/plain" });
  const doc = txt(file.name, await extractTextFromFile(file));
  const { projects } = readDocument(dara, doc, NOW);
  expect(projects.length).toBeGreaterThan(0);
  expect(projects.every(project => project.evidence.includes(doc.id))).toBe(true);
});

describe("자료를 올리면 바로 읽는다", () => {
  it("읽으면 프로젝트를 만들고 NEW로 표시하며, 읽은 때를 남긴다", () => {
    const doc = txt("새_경력기술서.txt", BODY);
    const r = readDocument(dara, doc, NOW);
    expect(r.projects.length).toBeGreaterThan(0);
    expect(r.projects.every((p) => p.fresh && p.evidence.includes(doc.id))).toBe(true);
    expect(r.result).toEqual({ docId: doc.id, at: NOW.toISOString() });
  });

  it("같은 자료를 다시 읽어도 이미 만든 프로젝트는 다시 만들지 않는다", () => {
    const doc = txt("새_경력기술서.txt", BODY);
    const first = readDocument(dara, doc, NOW);
    const again = readDocument({ ...dara, projects: [...first.projects, ...dara.projects] }, doc, NOW);
    expect(again.projects).toEqual([]);
  });

  it("자격증 파일은 프로젝트를 만들지 않는다", () => {
    const r = readDocument(dara, { ...txt("SQLD_합격증.png", ""), kind: "자격증", extractedText: undefined }, NOW);
    expect(r.projects).toEqual([]);
  });

  it("같은 이름·크기 파일은 중복으로 찾는다", () => {
    const docs = DOCUMENTS.filter((d) => d.userId === "dara");
    const a = docs[0];
    expect(findDuplicate(docs, a.name, a.size)?.id).toBe(a.id);
    expect(findDuplicate(docs, a.name, a.size + 1)).toBeUndefined();
    expect(findDuplicate(docs, "없는.pdf", 1)).toBeUndefined();
  });

  it("추천 직무는 많아야 세 개다", () => {
    expect(topRecommended(dara.projects).length).toBeLessThanOrEqual(3);
    expect(topRecommended([])).toEqual([]);
  });
});

const EMPTY: ReadAi["profile"] = { totalYears: 0, currentCompany: "", currentRole: "", skills: [], certificates: [], languages: [], awards: [] };
const found = (more: Partial<ReadAi["projects"][number]> = {}): ReadAi["projects"][number] => ({
  name: "구독 해지 방어 캠페인", org: "", start: "2024-01", end: "2024-06", purpose: "해지율 낮추기", problem: "", process: "", role: "", outcome: "고객 분류와 혜택 발송을 통해 해지율 12%에서 8%로 감소",
  quantitative: ["해지율 12% → 8%"], tools: ["SQL"], roles: [{ kind: "문제 해결", text: "해지 위험 고객 분류" }], knowledge: ["고객 세분화"], same: -1, ...more });
const ai = (...projects: ReadAi["projects"]): ReadAi => ({ projects, profile: EMPTY });
const blank = { ...dara, projects: [] };

describe("자료를 나중에 더 넣으면", () => {
  it("새 자료와 바뀌었을지 모르는 링크만 저절로 읽는다", () => {
    const at = NOW.getTime(), ago = (minutes: number) => new Date(at - minutes * 60_000).toISOString();
    const file = { ...txt("이력서.pdf", "글"), status: "원본 보관" as const };
    const link = { ...txt("https://github.com/x", ""), status: "링크" as const, url: "https://github.com/x", extractedText: undefined };
    const readFile = { ...file, status: "분석 완료" as const, format: READ_FORMAT, checkedAt: ago(600) }, readLink = { ...link, readAt: ago(600), format: READ_FORMAT };
    const due = (doc: CareerDocument) => isDue(doc, at);
    expect([file, link, { ...readFile, format: undefined, checkedAt: undefined }, { ...readLink, checkedAt: ago(61) }, { ...link, failed: "막힘", checkedAt: ago(61) }, { ...file, status: "분석 중" as const, uploadedAt: ago(6) }].map(due)).toEqual(Array(6).fill(true));
    expect([readFile, { ...readLink, checkedAt: ago(59) }, { ...link, failed: "막힘", checkedAt: ago(59) }, { ...link, simulated: true }, { ...file, inUse: false }, { ...file, extractedText: undefined, failed: "글자가 없음" },
      { ...file, extractedText: undefined, name: "사진.png", mime: "image/png" }, { ...file, status: "분석 중" as const, uploadedAt: ago(1) }, { ...link, url: "https://me.example.com", failed: "막힘" }].map(due)).toEqual(Array(9).fill(false));
    // AI가 막혀 덜 읽은 자료는 5분 뒤에 이어서 읽고, 세 번 안 되면 한 시간에 한 번만 해 본다
    const part = (tries: number, minutes: number) => due({ ...readFile, failed: "일부", tries, checkedAt: ago(minutes) });
    expect([part(1, 4), part(1, 6), part(2, 6), part(3, 6), part(3, 61)]).toEqual([false, true, true, false, true]);
    // 깃허브가 막은 링크는 깃허브가 알려 준 때가 지나면 바로 읽는다
    expect([-5, 1].map((minutes) => due({ ...link, failed: "막힘", checkedAt: ago(20), waitUntil: ago(minutes) }))).toEqual([false, true]);
  });

  it("한 부분이 막히면 반으로 나눠 바로 다시 읽고, 오늘 횟수를 다 썼으면 멈춘다", async () => {
    const long = Array.from({ length: 40 }, (_, i) => `${i}번째로 한 일을 적은 줄 ${"가".repeat(60)}`).join("\n"), sent: number[] = [];
    const slow = async (text: string) => { sent.push(text.length); if (text.length > 2000) throw new BackendError(502, "늦음"); return ai(found({ name: `경험 ${sent.length}` })); };
    expect((await readPart(long, slow))?.projects).toHaveLength(2);
    expect(sent).toHaveLength(3);
    let calls = 0;
    await expect(readPart(long, async () => { calls++; throw new BackendError(429, "오늘 횟수를 다 썼어요."); })).rejects.toThrow("오늘 횟수");
    expect(calls).toBe(1);
    await expect(readPart("짧은 글", async () => { calls++; throw new BackendError(502, "막힘"); }, 2, 0)).rejects.toThrow("막힘");
    expect(calls).toBe(4);
  });

  it("막힌 부분만 쉬었다가 하나씩 다시 읽어서 한 번에 끝낸다", async () => {
    let down = true, together = 0, most = 0;
    const sent: string[] = [], seen: [number, boolean][] = [];
    const read = async (part: string) => {
      sent.push(part); together++; if (!down) most = Math.max(most, together);
      await Promise.resolve(); together--;
      if (down && part !== "가") throw new BackendError(502, "막힘");
      return part;
    };
    const got = await readAll(["가", "나", "다"], read, { onDone: (n, slow) => seen.push([n, slow]), go: () => true, ready: async () => { down = false; }, rests: [0, 0] });
    expect(got).toEqual(["가", "나", "다"].map((value) => ({ ok: true, value })));
    expect([sent.length, most, seen.at(-1)]).toEqual([5, 1, [3, true]]);
    // 아직도 막혀 있으면 하나만 해 보고 더 쉰다. 오늘 횟수를 다 썼으면 다시 하지 않는다
    let calls = 0;
    const no = (status: number) => async () => { calls++; throw new BackendError(status, "막힘"); };
    await readAll(["가", "나"], no(502), { onDone: () => {}, go: () => true, ready: async () => {}, rests: [0, 0] });
    expect(calls).toBe(4);
    calls = 0;
    await readAll(["가", "나"], no(429), { onDone: () => {}, go: () => true, ready: async () => {}, rests: [0, 0] });
    expect(calls).toBe(2);
  });

  it("같은 자료를 다시 읽으면 AI가 쓴 칸은 새 글로 바꾸고, 내가 고친 칸은 그대로 둔다", () => {
    const doc = txt("a.pdf", "글"), [first] = readDocument(blank, doc, NOW, ai(found())).projects;
    const richer = ai(found({ outcome: "해지 고객을 세 무리로 나눠 혜택을 달리 보내 해지율 12%에서 8%로 감소\n재가입 상담 시간 30% 단축", roles: [{ kind: "문제 해결", text: "SQL로 해지 위험 고객을 세 무리로 분류" }] }));
    const [renewed] = readDocument({ ...blank, projects: [first] }, doc, NOW, richer).merged;
    expect([renewed.outcome.split("\n").length, renewed.roles]).toEqual([2, [{ kind: "문제 해결", text: "SQL로 해지 위험 고객을 세 무리로 분류" }]]);
    const [mine] = readDocument({ ...blank, projects: [{ ...first, outcome: "내가 고친 성과" }] }, doc, NOW, richer).merged;
    expect([mine.outcome, mine.roles?.[0].text]).toEqual(["내가 고친 성과", "SQL로 해지 위험 고객을 세 무리로 분류"]);
    expect(readDocument({ ...blank, projects: [mine] }, doc, NOW, richer).merged[0].outcome).toBe("내가 고친 성과"); // 몇 번을 읽어도
    // 표시가 생기기 전에 만든 프로젝트는 읽은 뒤 저장한 적이 있는지로 가른다
    const old = { ...first, ai: undefined }, readResults = [{ at: first.updatedAt }] as never;
    expect(readDocument({ ...blank, readResults, projects: [old] }, doc, NOW, richer).merged[0].outcome).toContain("재가입");
    expect(readDocument({ ...blank, readResults, projects: [{ ...old, updatedAt: "2026-12-26" }] }, doc, NOW, richer).merged[0].outcome).toBe(first.outcome);
  });

  it("한 경험이 두 부분에 걸쳐 있어도 뒷부분이 앞부분을 지우지 않는다", () => {
    const both = ai(found({ outcome: "해지율 4%p 감소" }), found({ outcome: "상담 시간 30% 단축", roles: [{ kind: "의사소통", text: "CS팀과 혜택 기준 조율" }] }));
    const check = (p: { outcome: string; roles?: unknown[] }) => expect([p.outcome, p.roles?.length]).toEqual(["해지율 4%p 감소\n상담 시간 30% 단축", 2]);
    const r = readDocument(blank, txt("a.pdf", "글"), NOW, both);
    expect(r.projects).toHaveLength(1); check(r.projects[0]);
    check(readDocument({ ...blank, projects: r.projects }, txt("a.pdf", "글"), NOW, both).merged[0]);
  });

  it("다른 자료에 같은 경험이 있으면 또 만들지 않고 빈 칸만 채운다", () => {
    const first = readDocument(blank, txt("이력서.pdf", "글"), NOW, ai(found({ org: "", knowledge: [] }))).projects;
    expect(first[0]).toMatchObject({ fresh: true, role: "해지 위험 고객 분류", roles: [{ kind: "문제 해결", text: "해지 위험 고객 분류" }] });
    const mine = { ...first[0], outcome: "내가 고친 성과" };
    const again = readDocument({ ...blank, projects: [mine] }, txt("경력기술서.pdf", "글"), NOW, ai(found({ name: "해지 방어를 위한 구독 고객 캠페인", org: "가상미디어", tools: ["SQL", "Braze"] })));
    expect(again.projects).toEqual([]);
    expect(again.merged[0]).toMatchObject({ id: mine.id, name: mine.name, outcome: "내가 고친 성과", org: "가상미디어", tools: ["SQL", "Braze"], knowledge: ["고객 세분화"], evidence: ["d-이력서.pdf", "d-경력기술서.pdf"] });
  });

  it("새 자료에만 있는 숫자와 한 일은 덧붙이고, 같은 자료를 다시 읽으면 덧붙이지 않는다", () => {
    const base = readDocument(blank, txt("이력서.pdf", "글"), NOW, ai(found({ process: "혜택 메시지를 보냈다." }))).projects[0];
    const richer = ai(found({ process: "SQL로 이탈 기록 5,000건을 분류하고 CS팀과 기준을 맞췄다.", quantitative: ["해지율 12%에서 8%로 하락", "발송 시간 35% 단축"], roles: [{ kind: "문제 해결", text: "해지 위험 고객 분류" }, { kind: "의사소통", text: "CS팀과 혜택 기준 조율" }] }));
    const [p] = readDocument({ ...blank, projects: [base] }, txt("노션", "글"), NOW, richer).merged;
    expect(p.quantitative).toEqual(["해지율 12% → 8%", "발송 시간 35% 단축"]);
    expect(p.process).toBe("혜택 메시지를 보냈다.\nSQL로 이탈 기록 5,000건을 분류하고 CS팀과 기준을 맞췄다.");
    expect(p.roles).toEqual([{ kind: "문제 해결", text: "해지 위험 고객 분류" }, { kind: "의사소통", text: "CS팀과 혜택 기준 조율" }]);
    const mine = { ...p, quantitative: ["해지율 12% → 8%"], process: "내가 줄인 글" };
    expect(readDocument({ ...blank, projects: [mine] }, txt("노션", "글"), NOW, richer).merged[0]).toMatchObject({ quantitative: mine.quantitative, process: "내가 줄인 글", roles: p.roles });
  });

  it("AI가 같은 경험이라고 알려 주면 이름이 달라도 합친다", () => {
    const old = readDocument(blank, txt("a.pdf", "글"), NOW, ai(found({ name: "이탈 막기", quantitative: [], start: "" }))).projects[0];
    const r = readDocument({ ...blank, projects: [old] }, txt("b.pdf", "글"), NOW, ai(found({ sameId: old.id })));
    expect([r.projects.length, r.merged[0].period.start, r.merged[0].quantitative]).toEqual([0, "2024-01", ["해지율 12% → 8%"]]);
  });

  it("형식이 생기기 전에 만든 초안은 다시 분석하면 새 형식이 된다", () => {
    const old = { ...readDocument(blank, txt("a.pdf", "글"), NOW, ai(found({ roles: [], role: "기획", outcome: "해지율 12% → 8%" }))).projects[0], roles: undefined };
    expect(old.aiTags).toContain(DRAFT_TAG);
    const r = readDocument({ ...blank, projects: [old] }, txt("a.pdf", "글"), NOW, ai(found()));
    expect(r.merged[0]).toMatchObject({ outcome: "고객 분류와 혜택 발송을 통해 해지율 12%에서 8%로 감소", roles: [{ kind: "문제 해결" }] });
  });

  it("비슷해 보여도 다른 경험은 합치지 않는다", () => {
    const [a, b] = readDocument(blank, txt("a.pdf", "글"), NOW, ai(found(), found({ name: "파트너 정산 자동화", start: "2023-03", end: "2023-08", quantitative: ["시간 70% 단축"] }))).projects;
    expect(sameProject(a, b)).toBe(false);
    expect(sameProject(a, { ...b, quantitative: a.quantitative })).toBe(false); // 숫자만 우연히 같은 것
    expect(sameProject(a, { ...a, name: "구독 해지 방어 캠페인 (2차)", period: { start: "2025-01", end: "2025-02" }, quantitative: [] })).toBe(true);
  });

  it("긴 자료는 문단에서 나눠 보내고 결과를 하나로 모은다", () => {
    const parts = splitText(`${"가".repeat(700)}\n\n${"나".repeat(700)}\n\n${"다".repeat(700)}`, 1000);
    expect(parts.map((p) => p[0])).toEqual(["가", "나", "다"]);
    expect(splitText("짧은 글")).toEqual(["짧은 글"]);
    // 소제목 앞에서 나누고, 뒷부분에는 어느 회사의 일인지 큰 제목을 붙인다
    const project = (n: number) => `## 프로젝트 ${n}\n기간: 2024.0${n} ~ 2024.0${n + 1}\n${"한 일을 자세히 적은 줄\n".repeat(30)}`;
    const cut = splitText(`# 가상회사\n${[1, 2, 3].map(project).join("\n")}`, 700);
    expect(cut.map((part) => part.match(/## 프로젝트 \d/g))).toEqual([["## 프로젝트 1"], ["## 프로젝트 2"], ["## 프로젝트 3"]]);
    expect(cut[1].startsWith("(앞 제목: 가상회사)\n## 프로젝트 2")).toBe(true);
    expect(joinAi([{ kind: "기타", projects: [], profile: EMPTY }, { kind: "이력서", projects: [], profile: EMPTY }]).kind).toBe("이력서");
    const part = (kind: ReadAi["kind"], strengths?: string[]): ReadAi => ({ kind, projects: [], profile: { ...EMPTY, ...(strengths && { strengths }) } });
    expect(joinAi([part("이력서"), part("교육 자료"), part("교육 자료")]).kind).toBe("교육 자료");
    expect(joinAi([part("이력서", ["협업: 일정 조율"]), part("이력서", ["분석: SQL"])]).profile.strengths).toEqual(["협업: 일정 조율", "분석: SQL"]);
    expect("strengths" in joinAi([part("교육 자료")]).profile).toBe(false); // 예전 서버의 답은 못 찾은 것이 아니라 아직 모르는 것
  });

  it("교육 자료라고 직접 고른 자료는 프로젝트를 만들지 않는다. AI가 고른 것이면 팀 프로젝트를 살린다", () => {
    const course = txt("데이터 과정.txt", "팀 프로젝트로 해지율 12% → 8%", "교육 자료"), team = { ...ai(found({})), kind: "교육 자료" as const }, none = { ...dara, projects: [] };
    expect(readDocument(none, course, NOW, team).projects).toHaveLength(1);
    expect(readDocument(none, { ...course, kindByMe: true }, NOW, team).projects).toHaveLength(0);
    const joined = joinAi([{ projects: [found()], profile: { ...EMPTY, skills: ["SQL"] } }, { projects: [], profile: { ...EMPTY, totalYears: 5, skills: ["SQL", "Figma"] } }]);
    expect([joined.projects.length, joined.profile.totalYears, joined.profile.skills]).toEqual([1, 5, ["SQL", "Figma"]]);
  });
});
