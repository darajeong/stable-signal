import { afterEach, describe, expect, it, vi } from "vitest";
import { boldParts, contextFromPath, fromServer } from "@/features/ai-chat";
import { matchJob, parseJD } from "@/features/analysis";
import { compareRows, fitSummary } from "@/features/fit";
import { buildSeedState } from "@/features/agent/seed";
import type { RagAnswer, RagEvidence, RagMatch } from "@/features/rag/client";
import { askDocs, careerDocs, trim, type RagDoc } from "@/features/rag/docs";
import { applyRagMatch, matchBody, matchKey } from "@/features/rag/match";
import type { UserData } from "@/stores/data";

const s = buildSeedState("dara");
const data = { ...s, jobHistory: [], favoriteJobs: ["lg-tvod"], calendar: [], resumes: [{ id: "r1", kind: "경력기술서", jobId: "lg-tvod", title: "LG", html: "<h3>요약</h3><p>제휴를 맡았습니다.</p>" }] } as unknown as UserData;
const VET = "[회사] 가나다펫푸드\n[포지션] 고객 경험 매니저\n자격 요건\n- 수의사 면허를 가지신 분\n- 구매 후 불편을 듣고 서비스를 고친 경험\n- SQLD 자격증\n우대 사항\n- 동물병원 근무 경험\n- ADsP 자격증";
const first = () => { const p = parseJD(VET); return matchJob({ jobId: "custom", userId: "dara", roleKey: p.roleKey, version: p, projects: s.projects, profile: s.profile }); };
const ev = (doc_id: string, title: string, text: string, kind: RagEvidence["kind"] = "경력"): RagEvidence => ({ ref: `${doc_id}#1`, doc_id, kind, title, text });

describe("화면의 1차 결과", () => {
  it("역량 사전에 없는 요건과 없는 자격은 충족으로 세지 않는다", () => {
    const m = first();
    expect(m.required.map((r) => r.status)).toEqual(["확인 필요", "확인 필요", "확인 필요"]);
    expect(m.preferred.map((r) => r.status)).toEqual(["확인 필요", "충족"]); // ADsP는 프로필에 있다
    expect(m.requiredMet).toBe(0);
    const rows = compareRows(m, s.projects, s.profile);
    expect(rows[0].lack).toContain("낱말만으로는");
    expect(fitSummary(rows, { companyName: "가나다", responsibilities: [], yearsGap: 0 }).verdict.text).not.toContain("지원 권장");
  });
});

describe("서버 판단 덮어쓰기", () => {
  const p = parseJD(VET);
  const result: RagMatch = { ai: true, searched: 90, items: [
    { id: "r0", status: "근거 없음", reason: "면허가 적혀 있지 않아요.", evidence: [] },
    { id: "r1", status: "충족", reason: "문의를 줄였어요.", evidence: [ev("p-voc", "VOC 기반 고객 경험 개선", "성과: 문의 감소")] },
    { id: "p1", status: "충족", reason: "자격증이 있어요.", evidence: [ev("profile", "내 프로필", "자격증: ADsP", "프로필")] },
  ] };
  it("판단·근거·개수·TOP 5를 모두 서버 결과로 바꾸고, 답이 없는 요건은 확인 필요로 둔다", () => {
    const m = applyRagMatch(first(), result, s.projects);
    expect(m.required.map((r) => r.status)).toEqual(["미충족", "충족", "확인 필요"]);
    expect([m.requiredMet, m.requiredTotal, m.judgedBy]).toEqual([1, 3, "ai"]);
    expect(m.gaps).toEqual(["수의사 면허를 가지신 분"]);
    expect(m.topProjects.map((t) => t.project.id)).toEqual(["p-voc"]);
    const rows = compareRows(m, s.projects, s.profile);
    expect(rows[1].quotes).toEqual([{ title: "VOC 기반 고객 경험 개선", text: "성과: 문의 감소" }]);
    const sum = fitSummary(rows, { companyName: "가나다", responsibilities: [], yearsGap: 0 });
    expect(sum.verdict.text).toBe("핵심 요건 보완 필요");
    expect(sum.strengths).toHaveLength(1); // 프로필 한 줄은 '강점 프로젝트'로 쓰지 않는다
  });
  it("경험이 바뀌면 다시 묻는다", () => {
    const a = matchBody(p, s.projects, s.profile);
    expect(a.requirements).toHaveLength(5);
    expect(matchKey(a)).toBe(matchKey(matchBody(p, s.projects, s.profile)));
    expect(matchKey(a)).not.toBe(matchKey(matchBody(p, s.projects.slice(1), s.profile)));
  });
});

describe("서버로 보낼 글", () => {
  const ids = (docs: RagDoc[]) => docs.map((d) => d.id);
  it("제외한 프로젝트와 생년월일·전화번호·연봉은 보내지 않는다", () => {
    const docs = careerDocs(s.projects.map((p, i) => (i ? p : { ...p, archived: true })), { ...s.profile, phone: "010-1234-5678", birthDate: "1993-05-05", resumeBirth: "1993-05-05", gender: "여성", strengths: ["CRM 활용"] });
    expect(ids(docs)).not.toContain(s.projects[0].id);
    const all = JSON.stringify(docs);
    for (const secret of ["010-1234", "1993", String(s.profile.currentSalary), "여성"]) expect(all).not.toContain(secret);
    expect(all).toContain("CRM 활용");
  });
  it("질문에 나온 회사의 공고와 기업 글을 넣는다", () => {
    const docs = askDocs("무신사 공고에서 필수 요건이 뭐야?", contextFromPath("/dashboard"), data, "/dashboard");
    expect(ids(docs)).toContain("company:musinsa");
    expect(docs.filter((d) => d.kind === "공고" && d.title.includes("무신사"))).toHaveLength(3);
  });
  it("보고 있는 공고, 쓰고 있는 지원서를 고정해서 보낸다", () => {
    const job = askDocs("부족한 역량은 뭐야?", contextFromPath("/jobs/kakao-dmkt"), data, "/jobs/kakao-dmkt");
    expect(job.find((d) => d.pin && d.kind === "공고")?.id).toBe("job:kakao-dmkt");
    const studio = askDocs("이 문장의 근거를 보여줘", contextFromPath("/studio/resume"), data, "/studio/resume", "?job=toss-pm");
    expect(studio.filter((d) => d.pin).map((d) => d.id)).toEqual(["job:toss-pm", "resume"]);
    expect(studio.find((d) => d.id === "resume")!.text).toBe("요약\n제휴를 맡았습니다.");
  });
  it("경력기술서를 물으면 어느 화면에서나 그 글을 넣고, 회사 이름을 대면 그 회사에 낸 것을 고른다", () => {
    const two = { ...data, resumes: [...data.resumes, { ...data.resumes[0], id: "r2", jobId: "toss-pm", title: "토스 제출본" }] } as UserData;
    const pick = (q: string, path = "/dashboard") => askDocs(q, contextFromPath(path), two, path).find((d) => d.id === "resume")?.title;
    expect(pick("내 경력기술서에서 고칠 점은?")).toBe("지금 쓰는 지원서: LG");
    expect(pick("토스에 낸 경력 기술서는 어때?", "/companies/lg")).toBe("지금 쓰는 지원서: 토스 제출본");
    expect(pick("협상한 경험 있어?")).toBeUndefined();
  });
  it("서버가 받는 형식을 지킨다", () => {
    for (const q of ["안녕", "LG전자 공고 뭐가 바뀌었어?", "지원 일정 알려줘"]) {
      const docs = askDocs(q, contextFromPath("/companies/lg"), data, "/companies/lg");
      expect(docs.length).toBeLessThanOrEqual(60);
      expect(new Set(ids(docs)).size).toBe(docs.length);
      for (const d of docs) { expect(d.id).toMatch(/^[\w.:-]{1,80}$/); expect(d.text.length).toBeGreaterThan(0); expect(d.text.length).toBeLessThanOrEqual(6000); }
      expect(docs.reduce((n, d) => n + d.text.length, 0)).toBeLessThan(60_000);
    }
  });
  it("길면 덜 중요한 글부터 빼고 보고 있는 글은 남긴다", () => {
    const d = (id: string, n: number, pin = false): RagDoc => ({ id, kind: "경력", title: id, text: "가".repeat(n), pin });
    expect(ids(trim([d("a", 40), d("b", 40), d("c", 40, true)], 90))).toEqual(["a", "c"]);
  });
});

describe("AI 매니저 답", () => {
  const base: RagAnswer = { ai: true, answer: "있어요.", rewrite: "", found: true, refs: [ev("p-ott", "OTT 제휴", "한 일: 협상"), ev("job:lg-tvod", "LG전자 · TVOD", "필수 요건: 제휴", "공고")], unverified: [] };
  const ctx = contextFromPath("/studio/resume");
  it("출처 문장과 원문으로 가는 길을 함께 보여 준다", () => {
    const m = fromServer(base, ctx);
    expect(m.sources?.map((x) => x.href)).toEqual(["/career/experience", "/jobs/lg-tvod"]);
    expect(m.actions).toBeUndefined();
  });
  it("별표로 감싼 글은 굵게 나누고, 문서에 넣을 문장에서는 별표를 뺀다", () => {
    expect(boldParts("성과는 **OTT 제휴**이고 **38%** 늘었어요")).toEqual(["성과는 ", "OTT 제휴", "이고 ", "38%", " 늘었어요"]);
    for (const plain of ["별표 없음", "짝이 ** 없어요", "2 ** 3 ** 4"]) expect(boldParts(plain)).toEqual([plain]);
    expect(fromServer({ ...base, rewrite: "**협상**을 맡았습니다." }, ctx).actions?.[0].payload).toBe("협상을 맡았습니다.");
  });
  it("지원서 문장은 자료에 없는 숫자가 없을 때만 문서에 넣을 수 있다", () => {
    expect(fromServer({ ...base, rewrite: "협상을 맡았습니다." }, ctx).actions?.[0].payload).toBe("협상을 맡았습니다.");
    const risky = fromServer({ ...base, rewrite: "52% 늘렸습니다.", unverified: ["52"] }, ctx);
    expect(risky.actions).toBeUndefined();
    const made = fromServer({ ...base, rewrite: "항공권 제휴를 이끌었습니다.", unsupported: ["항공권 제휴"] }, ctx);
    expect(made.actions).toBeUndefined();
    expect(made.text).toContain("확인하지 못한 내용이 있어 문서에 바로 넣지 않아요: 항공권 제휴");
    expect(risky.text).toContain("확인하지 못한 숫자가 있어요: 52");
  });
  it("AI가 답을 쓰지 못하면 찾은 자료만 보여 준다고 말한다", () => {
    expect(fromServer({ ...base, ai: false, answer: null }, ctx).text).toContain("자료만 찾아");
  });
});

describe("서버 부르기", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("서버가 자고 있으면 깨운 뒤 한 번 더 부른다", async () => {
    const store = new Map([["ss-backend-session", "s1"]]);
    const localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) };
    vi.stubGlobal("window", { localStorage, location: { hash: "" }, dispatchEvent: () => true });
    const calls: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      calls.push(url);
      if (url.endsWith("health")) return Response.json({ ok: true });
      return calls.filter((c) => c.endsWith("rag/ask")).length === 1 ? Response.json({ detail: "자는 중" }, { status: 502 }) : Response.json(base2);
    }));
    const base2 = { ai: true, answer: "네", rewrite: "", found: true, refs: [], unverified: [] };
    const { ragAsk } = await import("@/features/rag/client");
    expect((await ragAsk({ question: "q", documents: [], history: [], screen: "" })).answer).toBe("네");
    expect(calls.map((c) => c.split("/").pop())).toEqual(["ask", "health", "ask"]);
  });
});
