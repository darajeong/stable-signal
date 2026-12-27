import { describe, expect, it } from "vitest";
import { boxOf, marksOf, mergeBoxes, putBox, sameMarks, type CareerBox } from "@/features/backend/career-box";
import { canAnalyze, isDue } from "@/features/ingest";
import { emptyProfile } from "@/lib/my-workspace";
import type { UserData } from "@/stores/data";
import type { CareerDocument, Project } from "@/types";

const ME = "me-11111111-1111-4111-8111-111111111111";
const project = (id: string, name: string, over: Partial<Project> = {}): Project => ({
  id, userId: ME, name, originalName: "", period: { start: "2025-01", end: "2025-03" }, org: "", purpose: "", problem: "", process: "", role: "", outcome: "", quantitative: [], qualitative: [],
  tools: [], competencies: [], industries: [], evidence: [], aiTags: [], updatedAt: "2026-12-01T00:00:00.000Z", ...over,
});
const file = (id: string, name = "이력서.pdf", over: Partial<CareerDocument> = {}): CareerDocument => ({
  id, userId: ME, name, kind: "이력서", size: 1000, mime: "application/pdf", uploadedAt: "2026-12-01T00:00:00.000Z", status: "분석 완료", inUse: true, simulated: false, format: 9,
  extractedText: "비밀 본문", marks: [1], ...over,
});
type Mine = Pick<UserData, "userId" | "projects" | "documents" | "profile" | "careerSheets" | "filledFacts">;
const data = (over: Partial<Mine> = {}): Mine => ({ userId: ME, projects: [], documents: [], profile: emptyProfile(ME), ...over });
/** 두 기기와 계정: 서버가 하는 일(그대로 보관)과 화면이 하는 일(받아서 합치고 저장)을 흉내 낸다 */
function world() {
  let account: CareerBox | null = null;
  const device = (start: Partial<Mine> = {}) => {
    let d = data(start), base: ReturnType<typeof marksOf> | null = null;
    const self = {
      get d() { return d; }, change: (fn: (d: Mine) => Partial<Mine>) => { d = { ...d, ...fn(d) }; return self; },
      sync: () => {
        if (account) { d = { ...d, ...putBox(d, mergeBoxes(boxOf(d), structuredClone(account), base)) }; }
        account = JSON.parse(JSON.stringify(boxOf(d))); base = marksOf(boxOf(d)); return self;
      },
      names: () => d.projects.filter((p) => !p.archived).map((p) => p.name).sort(),
    };
    return self;
  };
  return { device, account: () => account! };
}

describe("계정에 보내는 것", () => {
  it("생년월일, 성별, 연봉, 전화번호와 자료의 본문은 넣지 않는다", () => {
    const box = boxOf(data({
      profile: { ...emptyProfile(ME), name: "김가상", birthDate: "1990-01-02", resumeBirth: "1990-01-02", birthTime: "09:30", birthYear: 1990, gender: "여성", phone: "010-0000-0000", desiredSalary: 5000, currentSalary: 4000, skills: ["SQL"] },
      documents: [file("d1"), file("d2", "올리는 중.pdf", { status: "분석 중" })], filledFacts: ["skills", "resumeBirth", "gender"],
    }));
    expect(box.profile).toEqual({ name: "김가상", skills: ["SQL"] });
    expect(box.documents).toHaveLength(1);
    expect(box.filled).toEqual(["skills"]);
    expect(JSON.stringify(box)).not.toMatch(/비밀 본문|1990|여성|010|5000|4000/);
  });
  it("서버에 다녀와도 같은 내용이면 바뀌지 않은 것으로 본다", () => {
    const box = boxOf(data({ projects: [project("a", "가")], documents: [file("d1")] }));
    expect(sameMarks(marksOf(box), marksOf(JSON.parse(JSON.stringify(box))))).toBe(true);
  });
});

describe("두 기기 맞추기", () => {
  const computer = () => data({ projects: [project("a", "가입 화면", { evidence: ["d1"] }), project("b", "상담 챗봇")], documents: [file("d1")], profile: { ...emptyProfile(ME), name: "김가상", skills: ["SQL"], resumeBirth: "1990-01-02" } });

  it("빈 휴대폰에서도 그대로 보이고, 원본이 없는 자료를 다시 읽으려 하지 않는다", () => {
    const w = world(), pc = w.device(computer()).sync(), phone = w.device().sync();
    expect(phone.names()).toEqual(["가입 화면", "상담 챗봇"]);
    expect(phone.d.profile).toMatchObject({ name: "김가상", skills: ["SQL"] });
    expect(phone.d.profile.resumeBirth).toBeUndefined();
    expect(phone.d.documents[0]).toMatchObject({ away: true, name: "이력서.pdf" });
    expect([canAnalyze(phone.d.documents[0]), isDue(phone.d.documents[0])]).toEqual([false, false]);
    pc.sync();
    expect(pc.d.documents[0]).toMatchObject({ extractedText: "비밀 본문", marks: [1] }); // 컴퓨터의 본문은 그대로다
    expect(pc.d.documents[0].away).toBeUndefined();
    expect(pc.d.profile.resumeBirth).toBe("1990-01-02");
  });

  it("고친 것, 새로 만든 것, 지운 것, 숨긴 것이 반대쪽에도 간다", () => {
    const w = world(), pc = w.device(computer()).sync(), phone = w.device().sync();
    phone.change((d) => ({ projects: [project("c", "휴대폰에서 추가"), ...d.projects.filter((p) => p.id !== "b").map((p) => ({ ...p, archived: true }))] })).sync();
    pc.sync();
    expect(pc.names()).toEqual(["휴대폰에서 추가"]);
    expect(pc.d.projects.map((p) => p.id).sort()).toEqual(["a", "c"]);
    phone.sync();
    expect(phone.d.projects.map((p) => p.id).sort()).toEqual(["a", "c"]); // 지운 것이 되살아나지 않는다
  });

  it("서로 다른 것을 고쳤으면 둘 다 남고, 같은 프로젝트를 고쳤으면 나중에 고친 것이 남는다", () => {
    const w = world(), pc = w.device(computer()).sync(), phone = w.device().sync();
    pc.change((d) => ({ projects: d.projects.map((p) => (p.id === "a" ? { ...p, name: "컴퓨터에서 고침", updatedAt: "2026-12-05T00:00:00.000Z" } : p)), profile: { ...d.profile, skills: ["SQL", "Python"] } }));
    phone.change((d) => ({ projects: d.projects.map((p) => (p.id === "a" ? { ...p, name: "휴대폰에서 고침", updatedAt: "2026-12-03T00:00:00.000Z" } : { ...p, name: "챗봇 이름 고침" })), profile: { ...d.profile, awards: ["가상 공모전"] } }));
    phone.sync(); pc.sync(); phone.sync();
    for (const x of [pc, phone]) {
      expect(x.names()).toEqual(["챗봇 이름 고침", "컴퓨터에서 고침"]);
      expect(x.d.profile).toMatchObject({ skills: ["SQL", "Python"], awards: ["가상 공모전"] });
    }
  });

  it("한쪽에서 지운 것을 다른 쪽에서 고쳤으면 고친 것을 남기고, 비운 칸은 비운다", () => {
    const w = world(), pc = w.device(computer()).sync(), phone = w.device().sync();
    pc.change((d) => ({ projects: d.projects.filter((p) => p.id !== "a"), profile: { ...d.profile, skills: [] } }));
    phone.change((d) => ({ projects: d.projects.map((p) => (p.id === "a" ? { ...p, outcome: "새로 적음" } : p)) }));
    pc.sync(); phone.sync(); pc.sync();
    expect(pc.names()).toEqual(["가입 화면", "상담 챗봇"]);
    expect([pc.d.profile.skills, phone.d.profile.skills]).toEqual([[], []]);
  });

  it("같은 이력서를 양쪽에 올렸어도 두 개씩 보이지 않고, 지우지는 않는다", () => {
    const w = world(); w.device(computer()).sync();
    const phone = w.device({ projects: [project("x", "가입  화면", { evidence: ["p1"] }), project("y", "휴대폰에만 있는 일", { evidence: ["p1"] })], documents: [file("p1")], profile: { ...emptyProfile(ME), name: "아이디", awards: ["가상 공모전"] } }).sync();
    expect(phone.names()).toEqual(["가입 화면", "상담 챗봇", "휴대폰에만 있는 일"]);
    expect(phone.d.projects.find((p) => p.id === "x")).toMatchObject({ archived: true, evidence: ["d1"] });
    expect(phone.d.documents).toHaveLength(1);
    expect(phone.d.documents[0]).toMatchObject({ id: "d1", extractedText: "비밀 본문" });
    expect(phone.d.documents[0].away).toBeUndefined();
    expect(phone.d.profile).toMatchObject({ name: "김가상", awards: ["가상 공모전"] });
  });

  it("같은 링크를 양쪽에 넣었으면 한 기기만 다시 읽는다", () => {
    const link = (id: string) => file(id, "https://github.com/sample", { url: "https://github.com/sample", size: 0, kind: "GitHub 링크", status: "링크", readAt: "2026-12-01T00:00:00.000Z" });
    const w = world(); w.device({ documents: [link("g1")] }).sync();
    const phone = w.device({ documents: [link("g2")] }).sync();
    expect(phone.d.documents.map((x) => [x.id, x.away])).toEqual([["g1", true]]);
  });

  it("읽는 중인 자료는 합칠 때 사라지지 않는다", () => {
    const w = world(); w.device(computer()).sync();
    const phone = w.device({ documents: [file("n1", "새 자료.pdf", { status: "분석 중" })] }).sync();
    expect(phone.d.documents.map((x) => x.id).sort()).toEqual(["d1", "n1"]);
    expect(w.account().documents.map((x) => x.id)).toEqual(["d1"]);
  });
});
