import { describe, expect, it } from "vitest";
import { matchJob } from "@/features/analysis";
import { blocksToHtml, buildBaseResumeHtml, generateChanges, htmlToBlocks } from "@/features/resume";
import { companyNameOf, customPosting, focusIndexOf, focusPoints, inDocument, insertProjects, textToBlocks } from "@/features/resume-focus";
import { currentVersion, JOBS } from "@/mocks/jobs";
import { PROFILES, PROJECTS } from "@/mocks/users";

const projects = PROJECTS.filter((p) => p.userId === "dara");
const profile = Object.values(PROFILES).find((p) => p.userId === "dara")!;
const blocks = htmlToBlocks(buildBaseResumeHtml(profile, "정다라", projects));
const JD = "[회사] 가나다전자\n[포지션] 플랫폼 제휴마케팅\n주요 업무\n- 콘텐츠 제휴 프로모션 기획\n자격 요건\n- 제휴마케팅 경력 5년 이상\n- 데이터 분석 경험\n- 수의사 면허 소지";
const changesFor = (job: ReturnType<typeof customPosting>) => {
  const version = currentVersion(job);
  const match = matchJob({ jobId: job.id, userId: "dara", roleKey: job.roleKey, version, projects, profile });
  return { version, changes: generateChanges({ blocks, job, match, projects, version }) };
};

describe("이 공고의 핵심", () => {
  it("모든 공고에서 핵심은 5개 이하이고 공고 원문이 붙는다", () => {
    for (const j of JOBS) {
      const pts = focusPoints({ version: currentVersion(j), blocks, projects });
      expect(pts.length).toBeGreaterThan(0);
      expect(pts.length).toBeLessThanOrEqual(5);
      expect(pts.every((p) => p.quote)).toBe(true);
    }
  });
  it("빈 문서면 '있음'이 없고, 보관함에 있는 경험만 채울 후보로 준다", () => {
    const pts = focusPoints({ version: currentVersion(JOBS[0]), blocks: [], projects });
    expect(pts.every((p) => p.status === "없음")).toBe(true);
    for (const p of pts) for (const id of p.candidateIds) expect(projects.find((x) => x.id === id)!.competencies).toContain(p.comp);
    expect(focusPoints({ version: currentVersion(JOBS[0]), blocks: [], projects: [] }).every((p) => !p.candidateIds.length)).toBe(true);
  });
  it("후보 프로젝트를 문서에 넣으면 근거가 '있음'이 된다", () => {
    const version = currentVersion(JOBS[0]);
    const before = focusPoints({ version, blocks: [], projects })[0];
    const p = projects.find((x) => before.candidateIds.includes(x.id) && x.quantitative.some((q) => /\d/.test(q)))!;
    const after = htmlToBlocks(blocksToHtml(insertProjects([], [p])));
    expect(focusPoints({ version, blocks: after, projects }).find((x) => x.comp === before.comp)!.status).toBe("있음");
  });
  it("제안은 핵심과 이어지고, 빼기 제안에는 꼬리표가 없다", () => {
    for (const j of JOBS) {
      const { version, changes } = changesFor(j);
      const pts = focusPoints({ version, blocks, projects });
      for (const c of changes) {
        const i = focusIndexOf(c, pts, version, projects);
        if (c.type === "삭제") expect(i).toBe(-1); else expect(i).toBeLessThan(pts.length);
      }
    }
  });
});

describe("직접 넣은 공고", () => {
  it("JD 본문의 요건으로 공고를 만들고, 모르는 요건에는 역량을 붙이지 않는다", () => {
    const job = customPosting({ companyName: "가나다전자", jobTitle: "플랫폼 제휴마케팅", jdText: JD });
    expect(companyNameOf(job)).toBe("가나다전자");
    const { version, changes } = changesFor(job);
    expect(version.required.map((r) => r.text)).toContain("데이터 분석 경험");
    expect(version.required.find((r) => r.text.includes("수의사"))!.competencies).toEqual([]);
    expect(changes.length).toBeGreaterThan(0);
    expect(JSON.stringify(changes)).not.toContain("undefined");
  });
  it("JD가 없으면 직무 유형의 일반 요건으로 본다", () => {
    expect(currentVersion(customPosting({ companyName: "가나다", jobTitle: "데이터 분석가" })).required.length).toBeGreaterThan(0);
  });
});

describe("내 자료에서 불러오기", () => {
  it("파일 본문의 글자를 버리지 않고 제목·목록만 알아본다", () => {
    const b = textToBlocks("홍길동 경력기술서\n경력 요약\n제휴 6년 차입니다.\n[경력 사항]\n가나다 (2020.09 ~ 현재)\n- 매출 38% 성장\n• 100곳 제휴\n3년간 운영했습니다\n자격증\nADsP");
    expect(b.map((x) => x.tag)).toEqual(["h1", "h2", "p", "h2", "h3", "li", "li", "p", "h2", "p"]);
    expect(b[1].text).toBe("Professional Summary");
    expect(b[5].text).toBe("매출 38% 성장");
    expect(b[7].text).toBe("3년간 운영했습니다");
  });
  it("프로젝트는 Project Experience 끝에 한 번만 넣는다", () => {
    const missing = projects.filter((p) => !inDocument(blocks, p)).slice(0, 2);
    expect(missing.length).toBeGreaterThan(0);
    const once = htmlToBlocks(blocksToHtml(insertProjects(blocks, missing)));
    for (const p of missing) expect(once.filter((b) => b.tag === "h3" && b.text.startsWith(p.name)).map((b) => b.section)).toEqual(["Project Experience"]);
    expect(insertProjects(once, missing).length).toBe(once.length);
  });
});
