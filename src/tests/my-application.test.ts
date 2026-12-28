import { describe, expect, it } from "vitest";
import { applicationDeadline } from "@/features/application-status";
import { upcomingDeadlines } from "@/features/agent/preparation";
import { alertWatch } from "@/features/backend/alerts";
import { contextFromPath } from "@/features/ai-chat";
import { homeTiles } from "@/features/home-now";
import type { JobRecord } from "@/features/job-history";
import { cleanUrl, companyIdOf, companyPage, dropApplication, findApplication, inputOf, makeApplication, moveStage, recordFor } from "@/features/my-application";
import { statusDoc } from "@/features/rag/docs";
import { todayItems } from "@/features/today";
import { workspaceFavorites } from "@/features/workspace-navigation";
import { appInfo } from "@/lib/lookup";
import { ensureSeed, useData, type UserData } from "@/stores/data";


const FAKE_NOW = "2026-12-28T10:00:00+09:00";
const NOW = new Date(FAKE_NOW);
const record: JobRecord = { id: "c-1", kind: "custom", companyName: "페이오니아 코리아", title: "제휴 매니저", roleKey: "partner-mkt", text: "[회사] 페이오니아 코리아\n주요 업무\n- 제휴사 발굴\n자격 요건\n- 협상 경험", segment: "경력", source: { source: "링크드인", url: "https://example.com/1" }, at: "2026-12-28T00:00:00Z", saved: true, requiredMet: 0, requiredTotal: 1 };

function mine(): UserData {
  useData.setState({ currentUserId: "me-test-real", isGuest: false });
  ensureSeed();
  return useData.getState().byUser["me-test-real"];
}

describe("로그인한 사람의 실제 지원 건", () => {
  it("예시 공고가 없어도 회사와 제목을 보여 준다", () => {
    const d = mine(), app = makeApplication(d, inputOf(record));
    expect(appInfo(app).label).toBe("페이오니아 코리아 · 제휴 매니저");
    expect([app.companyId, companyPage(app.companyId), app.deadline]).toEqual(["custom:페이오니아 코리아", undefined, ""]);
    expect(companyPage(companyIdOf(d, "(주)LG전자"))).toBe("/companies/lg");
    expect(companyPage(companyIdOf(d, "크래프톤"))).toBe("/companies/00760971");
    expect(cleanUrl("javascript:alert(1)")).toBeUndefined();
  });
  it("같은 공고를 두 번 넣지 않고, 공고 글을 나중에 넣어도 이어진다", () => {
    const d = mine(), app = makeApplication(d, { company: "페이오니아코리아", title: "제휴  매니저" });
    expect(findApplication([app], inputOf(record))).toBe(app);
    expect(findApplication([app], { company: "페이오니아 코리아", title: "세일즈" })).toBeUndefined();
    expect(recordFor([{ ...record, id: "c-brief", brief: { picks: [] } }, record], app)?.id).toBe("c-1");
  });
  it("단계를 옮기면 이력만 남고 시그의 작업을 꾸며 내지 않는다", () => {
    const d = mine(), app = makeApplication(d, inputOf(record));
    useData.getState().update(() => ({ applications: [app] }));
    expect(useData.getState().moveApplication(app.id, "서류 합격")).toBeNull();
    const after = useData.getState().byUser["me-test-real"];
    expect([after.applications[0].stage, after.applications[0].history.length, after.approvals.length, after.runs.length]).toEqual(["서류 합격", 2, d.approvals.length, d.runs.length]);
    expect(moveStage(app, app.stage)).toBe(app);
  });
  it("마감일을 모르는 공고가 있어도 홈, 오늘 할 일, 시그, 알림이 멈추지 않는다", () => {
    const base = mine(), none = makeApplication(base, { ...inputOf(record), stage: "지원 준비" }), day = new Date(NOW.getTime() + 2 * 86_400_000).toISOString().slice(0, 10);
    const soon = { ...makeApplication(base, { company: "새회사", title: "영업", deadline: day, stage: "지원 준비" }), starred: true };
    const d = { ...base, applications: [none, soon], jobHistory: [record] };
    expect(applicationDeadline(none, NOW)).toBe("마감일 모름");
    expect(upcomingDeadlines(d.applications, d.userId, FAKE_NOW, undefined).map((x) => x.application.id)).toEqual([soon.id]);
    expect(homeTiles(d, NOW)[0]).toMatchObject({ sub: "새회사 · 영업", href: `/applications/${soon.id}` });
    expect(todayItems(d, NOW).some((x) => x.title === "새회사 · 영업")).toBe(true);
    expect(statusDoc(d).text).toContain("페이오니아 코리아 제휴 매니저 · 지원 준비");
    expect(workspaceFavorites(d).at(-1)?.label).toBe("지원 건 · 새회사 · 영업");
    expect(contextFromPath(`/applications/${soon.id}`, d).label).toBe("새회사 · 영업");
    expect(alertWatch(d, "", FAKE_NOW.slice(0, 10)).deadlines).toEqual([{ company: "새회사", title: "영업", date: day, ref: soon.id }]);
  });
  it("면접 일정을 누르면 그 지원 건의 면접 준비로 간다", () => {
    const base = mine(), app = makeApplication(base, inputOf(record)), date = new Date(NOW.getTime() + 86_400_000).toISOString().slice(0, 10);
    const d = { ...base, applications: [app], calendar: [{ id: "cal_1", userId: base.userId, title: "1차 면접", date, kind: "면접" as const, applicationId: app.id }] };
    expect(homeTiles(d, NOW)[1].href).toBe(`/interview?app=${app.id}&event=cal_1`);
    expect(todayItems(d, NOW)[0].href).toBe(`/interview?app=${app.id}&event=cal_1`);
  });
  it("지우면 일정은 남기고 연결만 푼다", () => {
    const base = mine(), app = makeApplication(base, inputOf(record));
    const left = dropApplication({ applications: [app], calendar: [{ id: "c", userId: base.userId, title: "면접", date: "2026-12-30", kind: "면접", applicationId: app.id }], offers: [] }, app.id);
    expect(left.applications).toEqual([]);
    expect(left.calendar[0].applicationId).toBeUndefined();
  });
});

