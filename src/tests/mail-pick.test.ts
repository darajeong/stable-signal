import { afterEach, describe, expect, it, vi } from "vitest";
import { canPick, forgetProfile, keptProfile, pickProfile, yearsOf } from "@/features/backend/mail-pick";
import type { MailPosting } from "@/features/backend/mails";
import { slackAppLink } from "@/features/backend/reminders";
import type { JobRecord } from "@/features/job-history";
import { emptyProfile } from "@/lib/my-workspace";
import { briefRecord, myPostingFor, postingLabel, putRecord, recordOf, withRecord } from "@/features/my-posting";
import { applyMatch, EMPTY_PLAN, sheetTargets, withBrief } from "@/features/career-sheet";
import type { Project } from "@/types";

const project = (more: Partial<Project> = {}): Project => ({
  id: "p1", userId: "me", name: "멤버십 앱 개편", originalName: "", period: { start: "2023-01", end: "2023-06" }, org: "비밀회사", purpose: "가입 이탈 줄이기", problem: "", process: "", role: "기획",
  outcome: "이탈을 30% 줄임. 문의 010-1234-5678, me@example.com", quantitative: [], qualitative: [], tools: ["Figma"], competencies: [], industries: [], evidence: [], aiTags: [], updatedAt: "2026-12-27", ...more,
});

describe("서버에 맡기는 경력 요약", () => {
  const profile = { ...emptyProfile("me"), name: "홍길동", desiredRoles: [" 서비스 기획 ", ""], totalYears: 4.8, locations: ["서울"], skills: ["Figma"], currentCompany: "비밀회사", currentSalary: 9999, desiredSalary: 8888 };
  const got = pickProfile({ profile, projects: [project(), project({ id: "p2", name: "보관한 일", archived: true })] });

  it("비교에 필요한 것만 담는다", () => {
    expect(got).toMatchObject({ roles: ["서비스 기획"], years: 4, places: ["서울"], skills: ["Figma"] });
    expect(got.experiences.map((e) => e.title)).toEqual(["멤버십 앱 개편"]);
    expect(got.experiences[0].text).toContain("30%");
  });
  it("이름, 연락처, 연봉, 다닌 회사는 담지 않는다", () => {
    const sent = JSON.stringify(got);
    for (const word of ["홍길동", "비밀회사", "010-1234", "me@example.com", "9999", "8888"]) expect(sent).not.toContain(word);
  });
  it("경험은 800자까지", () => expect(pickProfile({ profile, projects: [project({ process: "가".repeat(3000) })] }).experiences[0].text.length).toBeLessThanOrEqual(800));
  it("총 경력을 적지 않았으면 0년이 아니라 모름으로 보낸다", () => {
    const years = (more: Partial<typeof profile>) => yearsOf({ ...profile, ...more });
    expect([years({ totalYears: 0 }), years({ totalYears: 0, segment: "경력" }), years({ totalYears: 0, segment: "신입" }), years({ totalYears: 0.5 }), years({ totalYears: 99 })]).toEqual([null, null, 0, 0, 60]);
  });
  it("희망 조건 없이 경험만 있어도 비교할 수 있다", () => expect(canPick(pickProfile({ profile: emptyProfile("me"), projects: [project()] }))).toBe(true));
  it("희망 직무도 경험도 없으면 비교할 수 없다", () => {
    expect(canPick(got)).toBe(true);
    expect(canPick(pickProfile({ profile: emptyProfile("me"), projects: [] }))).toBe(false);
  });
});

describe("켠 브라우저라는 표시", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("다른 계정이면 없는 것으로 본다", () => {
    const kept = new Map([["ss-mail-pick", JSON.stringify({ account: "a", sent: "요약" })]]);
    vi.stubGlobal("window", { localStorage: { getItem: (k: string) => kept.get(k) ?? null, removeItem: (k: string) => kept.delete(k) } });
    expect([keptProfile("a"), keptProfile("b")]).toEqual(["요약", null]);
    forgetProfile();
    expect(keptProfile("a")).toBeNull();
  });
});

describe("슬랙 앱 만들기 링크", () => {
  const manifest = (origin: string) => JSON.parse(new URL(slackAppLink(origin)).searchParams.get("manifest_json")!);
  it("글을 보내는 권한 하나만 부탁한다", () => {
    expect(slackAppLink("https://stable-signal.vercel.app")).toMatch(/^https:\/\/api\.slack\.com\/apps\?new_app=1&/);
    expect(manifest("https://stable-signal.vercel.app").oauth_config.scopes).toEqual({ bot: ["incoming-webhook"] });
  });
  it("내 컴퓨터에서 열어도 슬랙이 닿는 주소를 적는다", () => {
    expect(manifest("http://localhost:3000").settings.interactivity.request_url).toBe("https://stable-signal.vercel.app/api/slack");
    expect(manifest("https://preview.example.com").settings.interactivity.request_url).toBe("https://preview.example.com/api/slack");
  });
});

describe("직접 넣은 공고로 이어 가기", () => {
  const record: JobRecord = { id: "c-1", kind: "custom", companyName: "가상상점", title: "서비스 기획자", roleKey: "service-planning" as JobRecord["roleKey"], text: "주요 업무\n- 가입 화면 기획\n자격 요건\n- 기획 경력 3년 이상", segment: "경력", at: "2026-12-27T00:00:00Z", saved: true, requiredMet: 0, requiredTotal: 1 };
  const posting: MailPosting = { company: "가상 상점", title: "서비스기획자", place: "", career: "", deadline: "", day: null, link: null, found: null };

  it("분석 기록에서 회사와 공고를 찾는다", () => {
    const d = { jobHistory: [record, { ...record, id: "k", kind: "catalog" as const }], coverLetters: [], resumes: [] };
    expect(myPostingFor(d, "c-1")).toMatchObject({ companyId: "custom:가상상점", record: { id: "c-1" } });
    expect([myPostingFor(d, "k"), myPostingFor(d, "없음"), myPostingFor(d, null)]).toEqual([undefined, undefined, undefined]);
  });
  it("메일에서 고른 공고를 이미 분석했는지 안다", () => {
    expect(recordOf([record], posting)?.id).toBe("c-1"); // 띄어쓰기만 다르다
    expect(recordOf([record], { ...posting, title: "마케터" })).toBeUndefined();
    expect(recordOf([{ ...record, title: "다른 이름", source: { source: "greenhouse", url: "https://job.example/1" } }], { ...posting, link: "https://job.example/1" })?.id).toBe("c-1");
    expect(recordOf(undefined, posting)).toBeUndefined();
  });
  it("주소와 이름표를 만든다", () => {
    expect([withRecord("/studio/resume", "c-1"), withRecord("/studio/resume?doc=a", "c-1")]).toEqual(["/studio/resume?record=c-1", "/studio/resume?doc=a&record=c-1"]);
    expect(postingLabel({ company: "", title: "기획자" })).toBe("[포지션] 기획자");
  });
});

describe("공고 글 없이 경력기술서부터 시작하기", () => {
  const posting: MailPosting = { company: "가상상점", title: "서비스 기획자", place: "서울", career: "경력 3년 이상", deadline: "", day: null, link: "https://job.example/1", found: null };
  const d = { userId: "me", profile: emptyProfile("me"), projects: [project(), project({ id: "p2", name: "정산 화면 개선" }), project({ id: "p3", name: "숨긴 일", archived: true })] };
  const reasons = [{ from: null, text: "희망 직무예요." }, { from: "정산 화면 개선", text: "화면을 다시 기획했어요." }, { from: "정산 화면 개선", text: "문의를 줄였어요." }, { from: "숨긴 일", text: "숨겼어요." }];
  const brief = briefRecord(d, posting, "사람인", reasons);

  it("메일에 적힌 것과 맞았던 내 프로젝트만 담는다", () => {
    expect(brief).toMatchObject({ companyName: "가상상점", title: "서비스 기획자", source: { source: "사람인", url: "https://job.example/1" }, brief: { picks: [{ id: "p2", why: "화면을 다시 기획했어요." }] } });
    expect(brief.text).toBe("[회사] 가상상점\n[포지션] 서비스 기획자\n근무 지역: 서울\n경력: 경력 3년 이상");
  });
  it("맞았던 프로젝트를 맨 앞에 넣고, 공고가 찾는 것은 아는 척하지 않는다", () => {
    const ai = { points: [{ label: "기획", quote: "", projects: ["p1"] }], kpis: ["전환율"], picks: [{ id: "p1", why: "앱을 개편했어요." }, { id: "p2", why: "또 골랐어요." }] };
    const got = withBrief(ai, brief.brief)!;
    expect(got).toEqual({ points: [], kpis: ["전환율"], picks: [{ id: "p2", why: "화면을 다시 기획했어요." }, { id: "p1", why: "앱을 개편했어요." }] });
    expect(applyMatch(EMPTY_PLAN, got, ["p1", "p2", "p4"], "2026-12-28", true)).toMatchObject({ excluded: ["p4"], order: ["p2", "p1", "p4"] });
    expect(withBrief(null, brief.brief)!.picks.map((p) => p.id)).toEqual(["p2"]); // AI가 쉬고 있어도
    expect([withBrief(ai, undefined), withBrief(null, { picks: [] })]).toEqual([ai, null]);
  });
  it("공고 글을 넣으면 그 공고로 바뀌고, 써 둔 글은 그대로 옮긴다", () => {
    const key = `record:${brief.id}`, plan = { ...EMPTY_PLAN, items: { p2: {} as never }, match: { points: [], kpis: [], picks: [], seen: [], at: "" } };
    const first = { ...putRecord({}, brief), careerSheets: { none: EMPTY_PLAN, [key]: plan }, careerTarget: key };
    const full = { ...brief, brief: undefined, id: "c-full", title: "서비스 기획", text: "주요 업무\n- 가입 화면 기획" }; // 주소가 같으면 같은 공고
    const got = putRecord(first, full);
    expect(got.jobHistory!.map((r) => r.id)).toEqual(["c-full"]);
    expect(got).toMatchObject({ careerTarget: "record:c-full", careerSheets: { none: EMPTY_PLAN, "record:c-full": { items: { p2: {} }, match: undefined } } });
    expect(Object.keys(got.careerSheets!)).not.toContain(key);
    expect(putRecord({ jobHistory: first.jobHistory }, { ...full, companyName: "다른 회사", source: undefined })).toMatchObject({ jobHistory: [{ id: "c-full" }, { id: brief.id }] });
  });
  it("경력기술서가 고를 수 있는 공고이고, 공고 글까지 넣은 기록을 먼저 찾는다", () => {
    const { jobHistory } = putRecord({}, brief);
    expect(sheetTargets({ jobHistory, applications: [], jobVersions: {}, knownVersions: {} })[0]).toMatchObject({ key: `record:${brief.id}`, label: "가상상점 · 서비스 기획자", record: { brief: { picks: [{ id: "p2" }] } } });
    const full = { ...brief, id: "c-full", saved: false, brief: undefined };
    expect([recordOf([...jobHistory!, full], posting)?.id, recordOf(jobHistory, posting)?.id]).toEqual(["c-full", brief.id]);
  });
});

describe("슬랙 단추 신호", () => {
  it("빈 200으로 답한다", async () => {
    const { POST } = await import("@/app/api/slack/route");
    const answer = POST();
    expect([answer.status, await answer.text()]).toEqual([200, ""]);
  });
});
