import { describe, expect, it } from "vitest";
import { parseJD } from "@/features/analysis";
import { fullPart, pageName, tidyPosting, withoutPrintMarks } from "@/features/job-import/tidy";
import { postingOf, type PostingSortAi } from "@/features/site-ai/client";

const HEAD = "26. 12. 23. 오후 4:05 가나솔루션 채용 - [가나솔루션] LLM 솔루션 개발 채용 | 잡코리아";
const FOOT = "https://www.jobkorea.co.kr/Recruit/GI_Read/1?a=b 1/9";
/** 채용 사이트 화면을 PDF로 저장한 것. 첫 줄은 메뉴다 */
const PRINTED = `JOB 찾기 합격축하금 공채정보 신입·인턴 기업·연봉 콘텐츠 취업톡톡

회원가입/로그인 기업 서비스
직무 백엔드개발자 외 7
${HEAD}

${FOOT}
담당 업무
- 모델 학습
자격 요건
- Python 경력 3년 이상
기업 정보 기업정보 더보기
${HEAD}
${FOOT}`;
const sorted: PostingSortAi = { company: "", title: "다른 제목", positions: [
  { name: "모델 엔지니어", responsibilities: Array.from({ length: 6 }, (_, i) => `모델 업무 ${i + 1}`), required: ["Python 경력 3년 이상"], preferred: ["SQL 사용 경험"] },
  { name: "데이터 엔지니어", responsibilities: Array.from({ length: 6 }, (_, i) => `데이터 업무 ${i + 1}`), required: ["ETL 개발 경험"], preferred: [] },
] };

describe("올린 공고 파일", () => {
  it("메뉴가 아니라 쪽마다 찍힌 페이지 제목에서 회사와 공고 제목을 찾는다", () => {
    const jd = parseJD(PRINTED);
    expect(jd).toMatchObject({ companyName: "가나솔루션", title: "LLM 솔루션 개발 채용", responsibilities: ["모델 학습"] });
    expect(jd.required[0].text).toBe("Python 경력 3년 이상");
    expect(withoutPrintMarks(PRINTED).text).not.toMatch(/오후 4:05|https:/);
    expect(parseJD("기업 정보 기업정보 더보기\n담당 업무\n- 모델 학습").companyName).toBeUndefined();
  });
  it("채용 사이트마다 다른 페이지 제목과 저장한 파일 이름을 읽는다", () => {
    expect(pageName("가나솔루션 채용 - [가나솔루션] LLM 솔루션 개발 채용 _ 잡코리아.pdf")).toEqual({ company: "가나솔루션", title: "LLM 솔루션 개발 채용" });
    expect(pageName("[가나솔루션] 마케팅 매니저(D-10) - 사람인")).toEqual({ company: "가나솔루션", title: "마케팅 매니저" });
    expect(pageName("[신입] 마케팅 매니저 | 원티드")).toEqual({ title: "[신입] 마케팅 매니저" });
    expect(pageName("이력서 최종.pdf")).toBeNull();
  });
  it("AI가 나눈 업무·필수·우대를 위에 적고, 직무가 여럿이면 어느 직무인지 적는다", () => {
    const { text, page } = withoutPrintMarks(PRINTED), tidy = tidyPosting(text, page, sorted), jd = parseJD(tidy);
    expect(jd).toMatchObject({ companyName: "가나솔루션", title: "LLM 솔루션 개발 채용" });
    expect(jd.responsibilities).toHaveLength(12);
    expect(jd.required.map((x) => x.text)).toEqual(["모델 엔지니어: Python 경력 3년 이상", "데이터 엔지니어: ETL 개발 경험"]);
    expect(jd.preferred.map((x) => x.text)).toEqual(["모델 엔지니어: SQL 사용 경험"]);
    expect(fullPart(tidy)).toBe(text);
    expect(postingOf({ companyName: "가나솔루션", title: jd.title, version: jd, text: tidy }).text).toBe(text);
  });
  it("AI를 못 쓰면 회사와 제목만 앞에 붙이고 규칙으로 나눈다", () => {
    const { text, page } = withoutPrintMarks(PRINTED), jd = parseJD(tidyPosting(text, page, null));
    expect(jd).toMatchObject({ companyName: "가나솔루션", title: "LLM 솔루션 개발 채용", responsibilities: ["모델 학습"] });
  });
});
