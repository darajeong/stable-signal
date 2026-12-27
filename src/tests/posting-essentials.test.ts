import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { JobGlance, shortNeed, Tasks } from "@/components/jobs/posting-sections";
import { analyzeVersion, parseJD } from "@/features/analysis";
import { dartInfo, findCompany } from "@/features/company-match";
import { postingOf, type GlanceAi, type NeedsAi, type WorksAi } from "@/features/site-ai/client";
import { together, type SiteAi } from "@/features/site-ai/use-site-ai";

const POST = `[Coupang] [쿠팡] 고객 상담 기획 (경력 5년 이상)

회사 소개
고객의 하루를 편하게 만드는 회사입니다.
팀 소개
상담 운영을 분석하고 고치는 팀입니다.
업무 내용
- 상담 기록 분석
- 상담 절차 개선
자격 요건
- 3년 이상 서비스 기획 경험이 있으신 분
- SQL 필수
우대 사항
- 상담 시스템 구축 경험이 있으신 분
전형 절차 및 안내 사항
전형절차
- 서류전형 - 실무 면접 - 최종 합격
참고사항
- 취업 보호 대상자는 관련 법률에 따라 채용우대를 받을 수 있습니다.
개인정보 처리방침
- 지원자 개인정보를 처리방침에 따라 처리합니다.
서류 반환 정책
- 제출한 채용서류의 반환을 청구할 수 있습니다.`;

describe("공고를 업무·필수·우대로 나누기", () => {
  it("회사 소개는 업무에, 전형 절차와 개인정보 안내는 우대 사항에 섞이지 않는다", () => {
    const p = parseJD(POST);
    expect(p.responsibilities).toEqual(["상담 기록 분석", "상담 절차 개선"]);
    expect(p.required.map((r) => r.text)).toEqual(["3년 이상 서비스 기획 경험이 있으신 분", "SQL 필수"]);
    expect(p.preferred.map((r) => r.text)).toEqual(["상담 시스템 구축 경험이 있으신 분"]);
    expect(p.intro).toEqual(["고객의 하루를 편하게 만드는 회사입니다.", "상담 운영을 분석하고 고치는 팀입니다."]);
  });
  it("영어로 적힌 회사 이름도 알아보고, 제목에 되풀이된 회사 이름은 뺀다", () => {
    expect(parseJD(POST)).toMatchObject({ companyName: "쿠팡", title: "고객 상담 기획 (경력 5년 이상)" });
    expect(parseJD("Company: Gana Commerce\nPosition: Partnership Manager\nRequirements\n- 3+ years of marketing")).toMatchObject({ companyName: "Gana Commerce", title: "Partnership Manager" });
    expect(parseJD("회사 소개\n동네 빵집입니다.\n담당 업무\n- 신제품 소개\n- 혜택").companyName).toBeUndefined();
    expect(parseJD("회사 소개\n동네 빵집입니다.\n담당 업무\n- 신제품 소개\n- 매장 혜택 안내").responsibilities).toEqual(["신제품 소개", "매장 혜택 안내"]);
  });
  it("제목이 없는 공고는 적힌 글을 그대로 업무로 읽는다", () => {
    expect(parseJD("[가나다] 매장 관리자\n매장을 열고 닫습니다.\n재고를 셉니다.").responsibilities).toEqual(["매장을 열고 닫습니다.", "재고를 셉니다."]);
  });
});

it("회사 이름은 똑같은 회사만 잇는다", () => {
  expect(["Coupang", "쿠팡(주)", "주식회사 쿠팡", "비바리퍼블리카", "우아한형제들", "LG Electronics Inc."].map((x) => findCompany(x)?.id)).toEqual(["coupang", "coupang", "coupang", "toss", "baemin", "lg"]);
  expect(["쿠팡이츠", "카카오뱅크", "네이버클라우드", "가나다", "", undefined].map((x) => findCompany(x))).toEqual(Array(6).fill(undefined));
});

it("직접 넣은 공고에는 예시 회사 자료가 아니라 DART 자료를 보낸다", () => {
  const p = parseJD(POST);
  const info = postingOf({ companyName: "쿠팡", title: p.title, version: p, companyId: "coupang", companyInfo: dartInfo("coupang"), text: POST }).company_info;
  expect(info).toContain("금융감독원 DART");
  expect(info).toContain("비상장 기업 · 2025년 매출"); // 직원 수가 공시에 없는 회사
  expect(dartInfo("lg")).toContain("상장 대기업 · 직원 34,144명");
  expect(info).not.toMatch(/모의|가상/);
  expect(postingOf({ companyName: "가나다", title: "직무", version: p, companyInfo: dartInfo(undefined) }).company_info).toBe("");
});

it("요건의 끝말을 떼어 짧게 보여 준다", () => {
  expect(["SQL 분석 경험이 있으신 분", "기획 경력을 3 ~ 5년 보유하신 분", "경력이 3년 이상이신 분", "운전면허", "꼼꼼하신 분"].map(shortNeed))
    .toEqual(["SQL 분석 경험", "기획 경력을 3 ~ 5년", "경력이 3년 이상", "운전면허", "꼼꼼하신 분"]);
});

describe("공고 분석 화면", () => {
  const p = parseJD(POST);
  const base = { roleKey: p.roleKey, companyName: "가나다", counts: { req: 2, pref: 1, met: 0, total: 2 }, competencies: [], required: p.required.map((r) => r.text), preferred: p.preferred.map((r) => r.text) };
  const need = { name: "상담 데이터 분석", numbers: [0], why: "원인을 찾을 때 써요.", prepare: "사례를 적어 두세요.", start: "공개 자료로 연습해 보세요." };
  const ai: GlanceAi & NeedsAi & WorksAi = { overview: "", why: "이유", tasks: [], competencies: [], skills: [], tools: [], must: [need], plus: [], short: ["서비스 기획 3년 이상", "", "상담 시스템 구축"], works: [{ name: "불만의 원인 찾기", numbers: [0], scene: "예를 들어, 문의가 늘면 기록을 봐요.", result: "원인 보고서" }], about: { industry: "고객 상담", form: "", services: "상담 대행", customers: "온라인 쇼핑몰", team: "", terms: "정규직 · 서울", steps: "" } };
  const glance = (props: object) => renderToStaticMarkup(createElement(JobGlance, { ...base, ...props }));
  it("AI가 읽으면 준비할 것을 앞에 두고, 원문은 접어 둔다", () => {
    const html = glance({ ai, needs: ai });
    for (const text of ["지원 전에 이것부터 준비하세요", need.name, need.prepare, need.start, "산업 분야", "고객 상담", "상담 대행", "온라인 쇼핑몰", "정규직 · 서울", "서비스 기획 3년 이상", "기업 검색에 없는 회사"]) expect(html).toContain(text);
    expect(html).not.toContain("조직 형태"); // 공고에 없는 칸은 만들지 않는다
    expect(html).toContain("SQL 필수"); // 줄인 이름이 비면 원문을 쓴다
    expect(html).not.toContain("있으신 분");
  });
  it("준비할 것은 꼭 필요한 것 셋, 있으면 유리한 것 셋까지만 나란히 놓는다", () => {
    const four = (names: string) => [...names].map((x) => ({ ...need, name: `준비 ${x}` }));
    const html = glance({ ai, needs: { must: four("가나다라"), plus: four("마바사아") } });
    for (const x of "가나다마바사") expect(html).toContain(`준비 ${x}`);
    for (const x of "라아") expect(html).not.toContain(`준비 ${x}`);
  });
  it("나눠 부른 것 중 먼저 끝난 것부터 보여 준다", () => {
    const html = glance({ ai, needs: "wait" });
    expect(html).toContain("이유");
    expect(html).toContain("skeleton");
    expect(html).not.toContain("이것부터 준비하세요");
    expect(glance({ ai: null, needs: ai })).toContain(need.name); // 한눈에 보기만 못 써도 준비할 것은 남는다
  });
  it("나눠 부른 상태는 못 쓴 것을 먼저 알리고, 다시 시도는 못 쓴 것만 부른다", () => {
    const calls: string[] = [];
    const part = (name: string, state: SiteAi<unknown>["state"]): SiteAi<unknown> => ({ state, data: null, loading: state.status === "loading", retry: () => { calls.push(name); } });
    const done = part("끝", { status: "done", data: {} }), wait = part("중", { status: "loading", waking: false }), off = (name: string) => part(name, { status: "off", message: name });
    expect(together(done, wait, done).state.status).toBe("loading");
    expect(together(done, done).state.status).toBe("done");
    const mixed = together(done, off("가"), wait, off("나"));
    expect(mixed.state).toEqual({ status: "off", message: "가" });
    mixed.retry();
    expect(calls).toEqual(["가", "나"]);
  });
  it("AI가 꺼져 있으면 요건을 짧게 줄여 보여 주고 공고의 회사 소개를 쓴다", () => {
    const html = glance({ ai: null, intro: p.intro });
    expect(html).toContain("상담 시스템 구축 경험");
    expect(html).toContain(p.intro[0]);
    expect(html).not.toContain("이것부터 준비하세요");
    expect(glance({ ai: null })).toContain("이 공고에는 회사 소개가 없어요");
  });
  it("업무는 상황으로 풀어 주고, 묶이지 않은 업무도 남긴다", () => {
    const a = analyzeVersion(p.roleKey, p, "가나다", p.title);
    const html = renderToStaticMarkup(createElement(Tasks, { a, works: ai.works, meaning: "ai" }));
    for (const text of ["불만의 원인 찾기", "문의가 늘면 기록을 봐요.", "원인 보고서", "상담 기록 분석", "그 밖에 적힌 업무", "상담 절차 개선"]) expect(html).toContain(text);
  });
});
