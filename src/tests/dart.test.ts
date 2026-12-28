import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { companyCards, matchCompany, rememberCompany } from "@/features/dart/cards";
import { companyFrom, DART_INDEX, isCorpCode, loadDart, mainStatement, NAMED, NO_NOTE, pctText, quoteText, ratios, shortWon, type DartCompany, type DartYear } from "@/features/dart/data";
import { buildReport, projectFor, reportLines, type RPage } from "@/features/report";
import { COMPANIES } from "@/mocks/companies";
import { PROJECTS } from "@/mocks/users";

const DIR = "src/data/dart";
const near = (a: number, b: number) => Math.abs(a - b) <= Math.max(1, Math.abs(b) * 0.001);

describe("DART에서 받아 저장한 기업 자료", () => {
  it("예제 공고가 있는 12곳과 많이 찾는 회사가 모두 있고 목록 숫자는 상세 숫자와 같다", async () => {
    expect(DART_INDEX.map((x) => x.id).sort()).toEqual([...COMPANIES.map((c) => c.id), ...Object.keys(NAMED)].sort());
    for (const row of DART_INDEX) {
      const full = await loadDart(row.id);
      expect(full.id).toBe(row.id);
      const { years } = mainStatement(full.finance);
      expect(row.years.map((y) => [y.year, y.revenue, y.operatingIncome])).toEqual(years.map((y) => [y.year, y.revenue, y.operatingIncome]));
    }
  });

  it.each(COMPANIES.map((c) => c.id))("%s: 재무는 이어진 연도이고 자산 = 부채 + 자본, 공시마다 접수번호가 있다", async (id) => {
    const d = await loadDart(id);
    for (const basis of ["연결", "별도"] as const) {
      const years = d.finance[basis].years;
      expect(years.map((y) => y.year)).toEqual([2021, 2022, 2023, 2024, 2025]);
      for (const y of years) {
        expect(y.revenue).toBeGreaterThan(0);
        expect(near(y.totalLiabilities + y.equity, y.totalAssets), `${id} ${basis} ${y.year}`).toBe(true);
        if (y.grossProfit !== null && y.cogs !== null) expect(near(y.revenue - y.cogs, y.grossProfit), `${id} ${basis} ${y.year} 매출총이익`).toBe(true);
      }
      expect(d.finance[basis].sources.every((s) => /^\d{14}$/.test(s.no))).toBe(true);
    }
    expect(d.disclosures.length).toBeGreaterThan(0);
    expect(d.disclosures.every((x) => /^\d{14}$/.test(x.no) && /^\d{4}-\d{2}-\d{2}$/.test(x.date))).toBe(true);
    expect(d.report.no).toMatch(/^\d{14}$/);
  });

  it.each(COMPANIES.map((c) => c.id))("%s: 사업부 매출을 더하면 재무제표 매출과 맞는다", async (id) => {
    const d = await loadDart(id);
    if (!d.segments) return;
    d.segments.years.forEach((year, k) => {
      const sum = d.segments!.rows.reduce((total, r) => total + r.values[k], 0);
      const revenue = d.finance["연결"].years.find((y) => y.year === year)!.revenue;
      expect(Math.abs(sum - revenue) / revenue, `${id} ${year}`).toBeLessThan(0.03);
    });
  });

  it.each(COMPANIES.map((c) => c.id))("%s: AI가 쓴 줄마다 근거 원문이 있고 빈 글이 없다", async (id) => {
    const { note, filings, disclosures } = await loadDart(id);
    expect(note.summary.length).toBeGreaterThan(10);
    const points = [note.strengths, note.weaknesses, note.opportunities, note.threats, note.strategy, note.risks, ...Object.values(filings).map((f) => f.points)].flat();
    expect(points.length).toBeGreaterThan(8);
    expect([...points, ...note.hiring].every((x) => x.quote.trim().length >= 8)).toBe(true);
    expect(note.hiring.length).toBeGreaterThan(0);
    expect(Object.keys(filings).every((no) => disclosures.some((x) => x.no === no))).toBe(true);
  });

  it.each(Object.entries(NAMED))("%s %o: 다른 회사와 똑같이 5년 숫자와 근거 있는 글이 있다", async (id) => {
    const d = await loadDart(id), { years } = mainStatement(d.finance);
    expect(years.map((y) => y.year)).toEqual([2021, 2022, 2023, 2024, 2025]);
    expect(years.every((y) => y.revenue > 0 && near(y.totalLiabilities + y.equity, y.totalAssets))).toBe(true);
    const points = [d.note.strengths, d.note.weaknesses, d.note.opportunities, d.note.threats, d.note.strategy, d.note.risks].flat();
    expect(d.note.summary.length).toBeGreaterThan(10);
    expect(points.length).toBeGreaterThan(8);
    expect(points.every((x) => x.quote.trim().length >= 8)).toBe(true);
    expect(d.report.no).toMatch(/^\d{14}$/);
  });

  it("저장한 파일에 DART 인증키나 요청 주소가 없다", () => {
    for (const name of readdirSync(DIR)) expect(readFileSync(`${DIR}/${name}`, "utf8"), name).not.toMatch(/crtfc_key|(?<![0-9a-f])[0-9a-f]{40}(?![0-9a-f])/i);
  });
});

describe("기업 검색 목록", () => {
  const profile = { corpName: "가상스튜디오(주)", stockCode: "", market: "비상장", ceo: "", address: "", homepage: "", founded: "2019-01-01", fiscalMonth: 12, industry: "게임" };
  const year = { year: 2025, revenue: 200, operatingIncome: 20, netIncome: 10, totalAssets: 100, totalLiabilities: 40, equity: 60 } as DartYear;
  const empty = { basis: "연결" as const, years: [], quarters: [], sources: [] };
  const opened = (id: string, note = NO_NOTE): DartCompany => ({ id, fetchedAt: "2026-12-28", profile, employees: null, disclosures: [], report: null, finance: { "연결": empty, "별도": { ...empty, basis: "별도", years: [year] } }, rnd: [], segments: null, note, filings: {} });
  const none = { favoriteCompanies: [] as string[] };

  it("갖춰 둔 회사와 찾아서 연 회사가 같은 모양의 카드로 나오고, 별표한 회사와 최근에 연 회사가 앞에 온다", () => {
    const c = companyFrom("90000001", profile);
    const found = rememberCompany(rememberCompany({}, c, opened("90000001"), "2026-12-27"), { ...c, id: "90000002", name: "둘째회사" }, opened("90000002"), "2026-12-28");
    const cards = companyCards({ favoriteCompanies: ["naver", "90000009", "없는회사"], companyNames: { "90000009": "아직안연회사" }, foundCompanies: found });
    expect(cards.slice(0, 4).map((x) => x.name)).toEqual(["네이버", "아직안연회사", "둘째회사", "가상스튜디오"]);
    expect(cards.find((x) => x.id === "90000001")).toMatchObject({ industry: "게임", dart: { market: "비상장", years: [{ year: 2025, revenue: 200 }] } });
    expect(cards.find((x) => x.id === "90000009")?.dart).toBeUndefined();
    expect(new Set(cards.map((x) => x.id)).size).toBe(cards.length);
    expect(companyCards(none).map((x) => x.name)).toEqual(expect.arrayContaining(["LG전자", "크래프톤", "삼성SDS"]));
  });
  it("띄어쓰기와 대소문자를 가리지 않고 이름, 영어 이름, 제품으로 찾는다", () => {
    const cards = companyCards(none), find = (q: string) => cards.filter((c) => matchCompany(c, q)).map((c) => c.name);
    expect([find("lg cns"), find("삼성 sds")]).toEqual([["LG CNS"], ["삼성SDS"]]);
    expect(find("")).toHaveLength(cards.length);
  });
  it("같은 내용이면 다시 적지 않고, AI 글이 늦게 와도 소개를 채운다", () => {
    const c = companyFrom("90000001", profile), first = rememberCompany({}, c, opened("90000001"), "1");
    expect(rememberCompany(first, c, opened("90000001"), "2")).toBe(first);
    const read = rememberCompany(first, c, opened("90000001", { ...NO_NOTE, summary: "게임을 만들어요." }), "3");
    expect(read["90000001"].dart.summary).toBe("게임을 만들어요.");
    expect(Object.keys(Array.from({ length: 40 }, (_, n) => String(10_000_000 + n)).reduce((all, id) => rememberCompany(all, { ...c, id }, opened(id), id), {}))).toHaveLength(24);
  });
});

describe("비율과 표시", () => {
  const year = { year: 2025, revenue: 200, operatingIncome: 20, netIncome: null, totalAssets: 100, totalLiabilities: 40, equity: 60, cfo: 30, capex: 10 } as DartYear;
  it("DART에 없는 값은 계산하지 않고 '-'로 보여 준다", () => {
    const r = ratios(year, { ...year, year: 2024, revenue: 160 });
    expect([r.growth, r.opMargin, r.netMargin, r.fcf, r.currentRatio]).toEqual([25, 10, null, 20, null]);
    expect([pctText(r.netMargin), pctText(r.growth, 1, true), ratios(year).growth]).toEqual(["-", "+25.0%", null]);
  });
  it("1조가 넘으면 조, 아니면 억으로 줄여 쓰고 근거의 칸 구분선은 가운뎃점으로 바꾼다", () => {
    expect([shortWon(892_009), shortWon(2_707), shortWon(-12_000)]).toEqual(["89.2조", "2,707억", "-1.2조"]);
    expect(quoteText("매출액 | 713,778 | 100.0")).toBe("매출액 · 713,778 · 100.0");
  });
});

/** 노션에 넣는 글. 화면의 표와 글이 모두 들어 있다 */
const textOf = (pages: RPage[]) => reportLines(pages).map((line) => line.text).join("\n");

describe("기업 리포트", () => {
  it.each(COMPANIES.map((c) => c.id))("%s: 노션에 넣을 줄은 서버가 받는 모양이고 빠진 쪽이 없다", async (id) => {
    const pages = buildReport(COMPANIES.find((x) => x.id === id)!, await loadDart(id), PROJECTS), lines = reportLines(pages);
    expect(lines.filter((x) => x.tag === "h2").map((x) => x.text)).toEqual(pages.slice(1).map((p) => p.title));
    expect(lines.length).toBeLessThan(2000);
    expect(lines.every((x) => ["h2", "h3", "p", "li"].includes(x.tag) && x.text.trim() && x.text.length < 6000)).toBe(true);
  });
  it("표는 노션에서 한 줄씩 읽히게 풀어 쓴다", () => {
    const page = (blocks: RPage["blocks"]): RPage => ({ id: "s1", no: 2, section: "", title: "쪽", blocks });
    expect(reportLines([page([
      { t: "chart", kind: "revenue" }, { t: "table", head: ["연도", "매출액(억원)", "순이익(억원)"], rows: [["2025", 12345, "-"]] },
      { t: "table", head: ["항목", "내용"], rows: [["본사", "서울"]] }, { t: "table", head: ["내용", "근거 (공시 원문)"], rows: [["수출이 늘었어요", "수출 증가"]] }, { t: "p", v: "약점" },
    ])])).toEqual([
      { tag: "h2", text: "쪽" }, { tag: "li", text: "2025: 매출액(억원) 12,345 · 순이익(억원) -" }, { tag: "li", text: "본사: 서울" },
      { tag: "li", text: "수출이 늘었어요 (근거: 수출 증가)" }, { tag: "h3", text: "약점" },
    ]);
  });
  it("DART 숫자와 출처 주소를 쓰고 '가상'이라는 말이 없다", async () => {
    const c = COMPANIES.find((x) => x.id === "lg")!;
    const dart = await loadDart("lg");
    const pages = buildReport(c, dart, PROJECTS);
    const text = textOf(pages);
    expect(pages.map((p) => p.no)).toEqual(pages.map((_, i) => i + 1));
    expect(text).toContain(Math.round(dart.finance["연결"].years.at(-1)!.revenue).toLocaleString());
    expect(text).toContain(`https://dart.fss.or.kr/dsaf001/main.do?rcpNo=${dart.report.no}`);
    expect(text).not.toMatch(/가상|undefined|null|NaN/);
  });
  it.each(COMPANIES.map((c) => c.id))("%s: DART에 없는 자료의 쪽은 만들지 않는다", async (id) => {
    const c = COMPANIES.find((x) => x.id === id)!;
    const dart = await loadDart(id);
    const pages = buildReport(c, dart, []);
    expect(pages.some((p) => p.id === "s5c")).toBe(!!dart.segments);
    expect(pages.some((p) => p.id === "s5d")).toBe(dart.rnd.length > 0);
    expect(pages.every((p) => p.blocks.length > 0)).toBe(true);
    expect(textOf(pages)).not.toMatch(/undefined|null|NaN/);
  });
  it("필요한 역량과 겹치는 낱말이 없으면 내 경험을 억지로 잇지 않는다", () => {
    expect(projectFor("반도체 공정 설계", PROJECTS.filter((p) => !p.name.includes("반도체")).slice(0, 1))).toBeUndefined();
  });
});

describe("기업 검색에서 찾은 다른 회사", () => {
  const profile = { corpName: "(주)가상게임즈", stockCode: "", market: "비상장", ceo: "김가상", address: "서울", homepage: "", founded: "2015-03-02", fiscalMonth: 12, nameEn: "GASANG GAMES", industry: "게임" };
  const empty = (basis: "연결" | "별도") => ({ basis, years: [], quarters: [], sources: [] });
  const outside = async (over: Partial<DartCompany>): Promise<DartCompany> => {
    const { finance } = await loadDart("lg");
    return { id: "90000001", fetchedAt: "2026-12-28", profile, employees: null, disclosures: [], finance: { 연결: empty("연결"), 별도: finance["별도"] }, report: { no: "20260301000001", title: "감사보고서 (2025.12)", date: "2026-03-01" },
      noted: true, note: { ...NO_NOTE, summary: "게임을 만들어요.", interview: ["새 게임을 말해요"], questions: ["팀은 어떻게 일하나요?"] }, segments: null, rnd: [], filings: {}, ...over };
  };
  it("고유번호로 열고, DART에 없는 것은 비워 둔다", () => {
    expect([isCorpCode("90000001"), isCorpCode("lg"), isCorpCode("123")]).toEqual([true, false, false]);
    expect(companyFrom("90000001", profile)).toMatchObject({ name: "가상게임즈", nameEn: "GASANG GAMES", industry: "게임", competitors: [], hiringThemes: [], summary: "" });
  });
  it("연결 재무제표가 없는 회사는 별도 재무제표로 리포트를 만든다", async () => {
    const dart = await outside({});
    expect(mainStatement(dart.finance).basis).toBe("별도");
    // 연결을 더 만들지 않는 회사는 더 새것인 별도를 먼저 보여 준다
    const old = { ...dart.finance["별도"], basis: "연결" as const, years: dart.finance["별도"].years.slice(0, -2) };
    expect(mainStatement({ 연결: old, 별도: dart.finance["별도"] }).basis).toBe("별도");
    expect(mainStatement({ 연결: { ...dart.finance["별도"], basis: "연결" as const }, 별도: dart.finance["별도"] }).basis).toBe("연결");
    const c = companyFrom(dart.id, profile), pages = buildReport(c, dart, PROJECTS), text = textOf(pages);
    expect(text).toContain("별도 기준");
    expect(pages.some((p) => p.id === "s11" || p.id === "x4" || p.id === "s7")).toBe(false); // 예시 공고와 비교 회사가 없다
    expect(text).not.toMatch(/undefined|null|NaN|예제 공고/);
  });
  it("재무제표 숫자가 하나도 없으면 숫자를 쓰는 쪽을 만들지 않는다", async () => {
    const dart = await outside({ finance: { 연결: empty("연결"), 별도: empty("별도") } });
    const c = companyFrom(dart.id, profile), pages = buildReport(c, dart, []);
    expect(pages.some((p) => p.id.startsWith("s5"))).toBe(false);
    expect(textOf(pages)).not.toMatch(/undefined|null|NaN|0년|매출액/);
  });
});
