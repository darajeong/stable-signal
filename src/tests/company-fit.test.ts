import { expect, it } from "vitest";
import { fitQuestions, fitRows, type FitFacts } from "@/features/company-fit";
import { NO_YEAR } from "@/features/dart/data";

const year = (y: number, revenue: number, operatingIncome: number) => ({ ...NO_YEAR, year: y, revenue, operatingIncome, totalLiabilities: 50, equity: 100 });
const facts: FitFacts = { employees: { year: 2025, count: 1200, salary: 9000 }, address: "서울특별시 강남구 테헤란로 1", years: [year(2023, 100, 5), year(2024, 110, 6), year(2025, 132, 8)] };
const wish = { companySize: ["대기업"], locations: ["서울"], workStyle: ["하이브리드"], desiredSalary: 8000 };
const fits = (...args: Parameters<typeof fitRows>) => Object.fromEntries(fitRows(...args).map((r) => [r.topic, r.fit]));

it("공시된 숫자와 내 조건을 비교한다", () => {
  expect(fits(wish, ["안정성", "성장"], facts)).toEqual({ "기업 규모": "맞아요", 연봉: "맞아요", "근무 지역": "맞아요", 안정성: "맞아요", "회사의 성장": "맞아요" });
  expect(fits({ ...wish, companySize: ["스타트업"], locations: ["부산"], desiredSalary: 12000 }, [], { ...facts, years: [year(2024, 100, 5), year(2025, 80, -3)] })).toEqual({ "기업 규모": "달라요", 연봉: "확인 필요", "근무 지역": "확인 필요", 안정성: "참고", "회사의 성장": "참고" });
  expect(fits(wish, ["안정성", "성장"], { ...facts, years: [year(2024, 100, 5), year(2025, 80, -3)] })).toMatchObject({ 안정성: "달라요", "회사의 성장": "달라요" });
});
it("공시에 없거나 내가 정하지 않은 것은 단정하지 않는다", () => {
  expect(fits(wish, [], { employees: null, address: "", years: [] })).toEqual({ "기업 규모": "확인 필요", 연봉: "확인 필요", "근무 지역": "확인 필요" });
  expect(fits({ companySize: ["유니콘"], locations: [], workStyle: [], desiredSalary: 0 }, [], facts)).toMatchObject({ "기업 규모": "확인 필요", 연봉: "참고", "근무 지역": "참고" });
  expect(fitRows({ ...wish, locations: ["경기 성남시"] }, [], { ...facts, address: "경기도 성남시 분당구" })[2]).toMatchObject({ company: "본사 경기 성남시", fit: "맞아요" });
});
it("공시로 알 수 없는 것은 내 가치관에 맞춘 질문으로 준다", () => {
  expect(fitQuestions(wish, ["자율성"])).toEqual(["이 팀도 하이브리드 근무를 할 수 있나요?", "일의 방법이나 우선순위를 담당자가 어디까지 정할 수 있나요?"]);
  expect(fitQuestions({ ...wish, workStyle: [] }, []).length).toBe(3);
});
