import { expect, it } from "vitest";
import type { RealJob } from "@/features/real-jobs/boards";
import { judgeReal, recommendReal, type JobWish } from "@/features/real-jobs/recommend";

const job = (id: string, company: string, title: string, more: Partial<RealJob> = {}): RealJob => ({ id, company, slug: "", industry: "", color: "#000", title, url: `https://x.test/${id}`, importUrl: "", place: "서울", on: "2026-12-27T00:00:00Z", source: "Greenhouse", ...more });
const wish = (more: Partial<JobWish> = {}): JobWish => ({ desiredRoles: ["백엔드 개발"], interestCompanies: [], locations: [], workStyle: [], totalYears: 5, segment: "경력", ...more });
const ids = (p: JobWish, jobs: RealJob[], hidden?: string[]) => recommendReal(p, jobs, hidden).map((x) => x.job.id);

it("희망 직무는 영어 제목과도 맞추고, 이름까지 맞는 공고를 같은 분야보다 앞에 둔다", () => {
  const jobs = [job("a", "가", "안드로이드 개발자"), job("b", "나", "Senior Back-end Engineer"), job("c", "다", "마케팅 매니저"), job("d", "나", "백엔드 개발자")];
  expect(ids(wish(), jobs)).toEqual(["b", "d", "a"]);
  expect(judgeReal(wish(), jobs)[2].miss).toBe("직무");
});

it("희망 직무가 없으면 아무것도 고르지 않는다", () => {
  expect(ids(wish({ desiredRoles: [] }), [job("a", "가", "백엔드 개발자")])).toEqual([]);
});

it("적힌 조건이 다를 때만 빼고, 적혀 있지 않은 것으로는 빼지 않는다", () => {
  const t = "백엔드 개발자", p = wish({ locations: ["전남광주"], workStyle: ["원격"] });
  const miss = (more: Partial<RealJob>) => judgeReal(p, [job("a", "가", t, more)])[0].miss;
  expect([miss({ place: "광주" }), miss({ place: "전남" }), miss({ place: "한국" }), miss({ place: "서울" })]).toEqual([undefined, undefined, undefined, "지역"]);
  expect([miss({ place: "광주", remote: "출근" }), miss({ place: "광주", remote: "원격" }), miss({ place: "광주", years: 6 }), miss({ place: "광주", years: 5 })]).toEqual(["근무 형태", undefined, "경력", undefined]);
  expect(judgeReal(wish({ totalYears: 0, segment: "" }), [job("a", "가", t, { years: 10 })])[0].miss).toBeUndefined(); // 총 경력을 모르면 경력으로 빼지 않는다
});

it("신입에게는 신입 공고를, 경력 3년부터는 신입·인턴 공고를 빼고 보여 준다", () => {
  const jobs = [job("new", "가", "백엔드 개발자", { entry: true }), job("old", "나", "백엔드 개발자", { years: 3 })];
  expect(ids(wish({ totalYears: 0, segment: "신입" }), jobs)).toEqual(["new"]);
  expect(ids(wish(), jobs)).toEqual(["old"]);
});

it("관심 기업은 지역이 달라도 맨 앞에 두고, 추천에서 뺀 공고는 다시 나오지 않는다", () => {
  const jobs = [job("a", "가", "백엔드 개발자"), job("t", "토스", "서버 개발자", { place: "부산" })];
  expect(ids(wish({ locations: ["서울"], interestCompanies: ["name:토스"] }), jobs)).toEqual(["t", "a"]);
  expect(ids(wish(), jobs, ["a"])).toEqual(["t"]);
});
