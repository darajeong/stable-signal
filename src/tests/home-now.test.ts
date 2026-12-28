import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { homeTiles } from "@/features/home-now";
import type { UserData } from "@/stores/data";

const now = new Date("2026-12-28T01:00:00Z"); // 한국 시각 12월 28일 10:00
const app = (id: string, deadline: string, stage = "지원 준비") => ({ id, userId: "u", jobId: "lg-tvod", companyId: "lg", stage, deadline });
const event = (id: string, kind: string, date: string, time?: string, applicationId?: string) => ({ id, userId: "u", title: id, date, time, kind, applicationId });
const data = (over: object = {}) => ({ applications: [], calendar: [], projects: [], documents: [], coverLetters: [], resumes: [], ...over }) as unknown as UserData;
const tiles = (over?: object) => Object.fromEntries(homeTiles(data(over), now).map((x) => [x.id, x]));

describe("홈의 네 칸", () => {
  it("아무것도 없으면 0건 대신 할 일을 보여 주고, 칸마다 다른 화면으로 간다", () => {
    const all = homeTiles(data(), now);
    expect(all.every((x) => x.empty && !/\d/.test(x.main))).toBe(true);
    expect(new Set(all.map((x) => x.href)).size).toBe(4);
  });

  it("지난 마감과 이미 지원한 곳을 빼고 가장 가까운 마감을 고른다", () => {
    const applications = [app("먼", "2027-01-20T23:59:00+09:00"), app("가까운", "2027-01-02T23:59:00+09:00"), app("지난", "2026-12-20T23:59:00+09:00"), app("지원함", "2026-12-29T23:59:00+09:00", "지원 완료")];
    expect(tiles({ applications }).due).toMatchObject({ main: "D-5", href: "/applications/가까운", empty: false });
    expect(tiles({ applications, calendar: [event("직접 적은 마감", "마감", "2026-12-28")] }).due).toMatchObject({ main: "오늘", sub: "직접 적은 마감" });
  });

  it("끝난 면접과 떨어진 곳의 면접은 다음 면접이 아니다", () => {
    const applications = [app("탈락", "2026-12-20T23:59:00+09:00", "불합격")];
    const calendar = [event("아침 면접", "면접", "2026-12-28", "09:00"), event("탈락한 곳", "면접", "2026-12-29", "10:00", "탈락"), event("카카오 1차", "면접", "2027-01-03", "14:00")];
    expect(tiles({ applications, calendar }).interview).toMatchObject({ main: "D-6", sub: "카카오 1차 · 1월 3일" });
    expect(tiles({ calendar: [event("오후 면접", "면접", "2026-12-28", "15:00")] }).interview.main).toBe("오늘 15:00");
  });

  it("준비하는 공고와 내 경험을 센다. 보관한 프로젝트는 세지 않는다", () => {
    const t = tiles({ applications: [app("a", "2027-01-02T23:59:00+09:00"), app("b", "2027-01-05T23:59:00+09:00")], projects: [{ id: "1" }, { id: "2", archived: true }], documents: [{ id: "d" }] });
    expect(t.preparing.main).toBe("2곳");
    expect(t.preparing.sub).toMatch(/외 1곳$/);
    expect(t.career).toMatchObject({ main: "프로젝트 1개", sub: "넣은 자료 1개" });
  });
});

it("시그 데모는 메뉴, 검색, 아래쪽 정보, 첫 화면에서 열리지 않는다", () => {
  for (const file of ["layout/top-nav.tsx", "layout/command.tsx", "layout/marketing.tsx", "layout/sidebar.tsx", "inbox/backend-inbox.tsx", "inbox/watch-panel.tsx", "inbox/work-trace.tsx"].map((x) => `src/components/${x}`).concat("src/app/(marketing)/page.tsx", "src/app/(app)/inbox/page.tsx"))
    expect(readFileSync(file, "utf8"), file).not.toMatch(/["'`]\/demo/);
});
