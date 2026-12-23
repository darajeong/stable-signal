import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { latestVersion, makeEvent } from "@/features/agent/engine";
import { seoulDay } from "@/lib/schedule";
import type { UserData } from "@/stores/data";

/** 작업표 32: 화면이 쓰는 저장소를 그대로 열어, 브라우저 저장 공간까지 포함해 두 공고의 흐름을 확인한다 */
const KEY = "ss-data-v1";
const JOB_IDS = ["lg-tvod", "samsung-gbs"] as const;
const USER_IDS = ["dara", "hyungjun", "jihoon", "seoyun"] as const;

class Browser {
  data = new Map<string, string>();
  getItem = (key: string) => this.data.get(key) ?? null;
  setItem = (key: string, value: string) => void this.data.set(key, value);
  removeItem = (key: string) => void this.data.delete(key);
}

/** 그 브라우저에서 새 탭을 연 것과 같다(새로고침도 같음). 저장소 모듈을 새로 읽어 저장된 값에서 복원한다 */
async function openTab(browser: Browser) {
  vi.resetModules();
  vi.stubGlobal("localStorage", browser);
  const { useData, syncFromOtherTab } = await import("@/stores/data");
  const run = <T,>(fn: (s: ReturnType<typeof useData.getState>) => T) => { vi.stubGlobal("localStorage", browser); return fn(useData.getState()); };
  return {
    run,
    data: (): UserData => { const s = useData.getState(); return s.byUser[s.currentUserId]; },
    all: () => useData.getState().byUser,
    receive: () => { vi.stubGlobal("localStorage", browser); syncFromOtherTab({ key: KEY, newValue: browser.getItem(KEY) }); },
  };
}
type Tab = Awaited<ReturnType<typeof openTab>>;
const request = (tab: Tab, jobId: string) => tab.data().approvals.find((a) => a.jobId === jobId && a.kind !== "면접 준비 자료")!;
const sent = (tab: Tab, id: string) => tab.data().outbox.filter((o) => o.approvalId === id);
const correct = (tab: Tab, jobId: string) => {
  const previous = latestVersion(tab.data(), jobId);
  const version = previous.version + 1;
  return tab.run((s) => s.ingest(makeEvent("dara", "JOB_UPDATED", jobId, version, { version: { ...previous, id: `${jobId}-v${version}`, version, changeNote: "[정정] 요건 문구 변경" } })));
};

beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date("2026-12-22T10:00:00+09:00")); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe.each(JOB_IDS)("%s", (jobId) => {
  it("승인을 여러 번 눌러도 모의 발송은 1건이고 새로고침 뒤에도 그대로다", async () => {
    const browser = new Browser();
    const tab = await openTab(browser);
    tab.run((s) => s.login("dara", true));
    const { id } = request(tab, jobId);
    expect(tab.run((s) => s.approveRequest(id)).outboxCreated).toBe(true);
    for (let i = 0; i < 3; i++) expect(tab.run((s) => s.approveRequest(id)).outboxCreated).toBe(false);
    expect(sent(tab, id)).toHaveLength(1);

    const reloaded = await openTab(browser);
    expect(reloaded.data()).toEqual(tab.data());
    expect(reloaded.run((s) => s.approveRequest(id)).code).toBe("ALREADY_DECIDED");
    expect(sent(reloaded, id)).toHaveLength(1);
  });

  it("거절한 요청은 새로고침 뒤에도 승인되지 않는다", async () => {
    const browser = new Browser();
    const tab = await openTab(browser);
    tab.run((s) => s.login("dara", true));
    const { id } = request(tab, jobId);
    expect(tab.run((s) => s.rejectRequest(id))).toBe(true);
    const reloaded = await openTab(browser);
    expect(reloaded.run((s) => s.approveRequest(id)).code).toBe("REJECTED_FINAL");
    expect(sent(reloaded, id)).toHaveLength(0);
  });

  it("정정되면 이전 승인은 막히고, 같은 정정이 또 와도 알림과 요청이 늘지 않는다", async () => {
    const browser = new Browser();
    const tab = await openTab(browser);
    tab.run((s) => s.login("dara", true));
    const old = request(tab, jobId);
    const first = correct(tab, jobId);
    expect(first.invalidated).toContain(old.id);
    expect(tab.run((s) => s.approveRequest(old.id)).code).toBe("INVALIDATED_BY_NEW_VERSION");
    expect(sent(tab, old.id)).toHaveLength(0);

    const { notifications, approvals } = tab.data();
    const version = latestVersion(tab.data(), jobId);
    const again = tab.run((s) => s.ingest(makeEvent("dara", "JOB_UPDATED", jobId, version.version, { version })));
    expect([again.decision, again.reasonCode]).toEqual(["SILENT", "DUPLICATE_EVENT"]);
    expect(tab.data().notifications).toEqual(notifications);
    expect(tab.data().approvals).toEqual(approvals);

    const reloaded = await openTab(browser);
    expect(latestVersion(reloaded.data(), jobId).version).toBe(version.version);
    expect(reloaded.run((s) => s.approveRequest(old.id)).code).toBe("INVALIDATED_BY_NEW_VERSION");
  });

  it("다른 탭에서 거절하면 이 탭의 옛 화면에서 승인할 수 없다", async () => {
    const browser = new Browser();
    const first = await openTab(browser);
    first.run((s) => s.login("dara", true));
    const second = await openTab(browser);
    const { id } = request(first, jobId);
    first.run((s) => s.rejectRequest(id));
    second.receive();
    expect(second.run((s) => s.approveRequest(id)).code).toBe("REJECTED_FINAL");
    expect(sent(second, id)).toHaveLength(0);
  });

  it("마감일은 한국 자정에 바뀌고 마감 다음 날에는 알리지 않는다", async () => {
    const tab = await openTab(new Browser());
    tab.run((s) => s.login("dara", true));
    const deadline = seoulDay(latestVersion(tab.data(), jobId).deadline);
    const at = (clock: string) => { vi.setSystemTime(new Date(clock)); return tab.run((s) => s.ingest(makeEvent("dara", "DEADLINE_CHECK", jobId, latestVersion(tab.data(), jobId).version))); };
    const nextDay = new Date(Date.parse(`${deadline}T00:00:00+09:00`) + 86_400_000).toISOString();
    expect(at(nextDay).reasonCode).toBe("DEADLINE_WATCH_OUTSIDE");
    expect(at(new Date(Date.parse(nextDay) - 1000).toISOString()).reasonCode).toBe("DEADLINE_WATCH_READY");
    expect(at(new Date(Date.parse(nextDay) - 1000).toISOString()).reasonCode).toBe("DUPLICATE_EVENT");
  });
});

it("두 탭에서 각각 승인해도 앞선 기록이 지워지지 않는다", async () => {
  const browser = new Browser();
  const first = await openTab(browser);
  first.run((s) => s.login("dara", true));
  const second = await openTab(browser);
  const ids = JOB_IDS.map((jobId) => request(first, jobId).id);
  first.run((s) => s.approveRequest(ids[0]));
  second.receive();
  second.run((s) => s.approveRequest(ids[1]));
  first.receive();
  for (const tab of [first, second]) for (const id of ids) expect(sent(tab, id)).toHaveLength(1);
});

it("다른 탭이 초기화하면 이 탭의 늦은 응답이 새 작업 공간에 쓰이지 않는다", async () => {
  const browser = new Browser();
  const first = await openTab(browser);
  first.run((s) => s.login("dara", true));
  const second = await openTab(browser);
  const late = second.run((s) => s.update);
  first.run((s) => s.resetUser());
  second.receive();
  second.run(() => late(() => ({ personalityInput: "초기화 전 응답" })));
  expect(second.data().personalityInput).toBe("");
});

it("독립 게스트 두 명의 승인·거절·초기화가 섞이지 않는다", async () => {
  const [a, b] = [new Browser(), new Browser()];
  const guestA = await openTab(a);
  guestA.run((s) => s.login("dara", true));
  const guestB = await openTab(b);
  guestB.run((s) => s.login("dara", true));
  expect(guestA.data().workspaceId).not.toBe(guestB.data().workspaceId);
  const before = structuredClone(guestB.data());
  const id = request(guestA, "lg-tvod").id;
  guestA.run((s) => s.approveRequest(id));
  correct(guestA, "samsung-gbs");
  expect((await openTab(b)).data()).toEqual(before);
  expect(guestB.run((s) => s.approveRequest(id)).code).toBe("NOT_FOUND");
  guestB.run((s) => s.rejectRequest(request(guestB, "lg-tvod").id));
  guestB.run((s) => s.resetAll());
  expect(sent(await openTab(a), id)).toHaveLength(1);
});

it("한 사용자 초기화는 그 사용자만, 전체 초기화는 네 사용자 모두 되돌린다", async () => {
  const browser = new Browser();
  const tab = await openTab(browser);
  for (const id of USER_IDS) {
    tab.run((s) => s.login(id, true));
    tab.run((s) => s.update(() => ({ personalityInput: `${id} 메모` })));
  }
  tab.run((s) => s.resetUser("dara"));
  const reloaded = await openTab(browser);
  expect(USER_IDS.map((id) => reloaded.all()[id].personalityInput)).toEqual(["", "hyungjun 메모", "jihoon 메모", "seoyun 메모"]);
  reloaded.run((s) => s.resetAll());
  for (const id of USER_IDS) {
    reloaded.run((s) => s.switchUser(id));
    expect(reloaded.data().personalityInput).toBe("");
    expect(reloaded.data().outbox).toEqual([]);
  }
});

it("이미 지원한 사람에게는 정정이 와도 지원할지 묻지 않고, 요건이 바뀌면 면접 준비로 이어간다", async () => {
  const tab = await openTab(new Browser());
  tab.run((s) => s.login("hyungjun", true));
  const change = (jobId: string, patch: object) => {
    const previous = latestVersion(tab.data(), jobId);
    const version = previous.version + 1;
    return tab.run((s) => s.ingest(makeEvent("hyungjun", "JOB_UPDATED", jobId, version, { version: { ...previous, id: `${jobId}-v${version}`, version, ...patch } })));
  };
  const required = latestVersion(tab.data(), "lg-tvod").required.map((r, i) => (i ? r : { ...r, text: `${r.text} (2년 이상)` }));
  const lg = change("lg-tvod", { required, changeNote: "[정정] 필수 요건 변경" });
  expect([lg.decision, lg.reasonCode, lg.approval?.kind]).toEqual(["ACTION", "APPLIED_POSTING_CHANGED", "면접 준비 자료"]);
  expect(JSON.stringify(lg.approval)).not.toMatch(/고객 데이터 분석|KAIST/);
  expect(lg.run.reason).not.toContain("희망 연봉");
  const samsung = change("samsung-gbs", { deadline: "2027-01-21T09:00:00+09:00", changeNote: "지원 마감 연장" });
  expect([samsung.decision, samsung.run.notified]).toEqual(["SILENT", false]);
});

it("LG전자 공고는 발표일에 접수 중이고, 예전 마감일을 저장한 브라우저도 기록을 잃지 않고 새 날짜로 바뀐다", async () => {
  vi.setSystemTime(new Date("2026-12-24T15:00:00+09:00"));
  const browser = new Browser();
  const tab = await openTab(browser);
  tab.run((s) => s.login("dara", true));
  const { id } = request(tab, "lg-tvod");
  tab.run((s) => s.approveRequest(id));
  const expected = structuredClone(tab.data());
  expect(seoulDay(latestVersion(expected, "lg-tvod").deadline)).toBe("2026-12-31");
  const saved = browser.getItem(KEY)!;
  browser.setItem(KEY, saved.replaceAll("2026-12-31T00:00:00.000Z", "2026-12-23T00:00:00.000Z").replaceAll('"date":"2026-12-31"', '"date":"2026-12-23"'));
  expect(browser.getItem(KEY)).not.toBe(saved);
  const lgOf = (d: UserData) => [d.jobVersions["lg-tvod"], d.applications.filter((a) => a.jobId === "lg-tvod"), d.calendar.filter((c) => c.applicationId === "app-dara-lg-tvod"), d.approvals, d.outbox];
  const reopened = await openTab(browser);
  expect(lgOf(reopened.data())).toEqual(lgOf(expected));
  expect(sent(reopened, id)).toHaveLength(1);
});

/** 12/22 실제 사이트: 탭 2개를 열어 두니 예약한 알림 카드가 다시 '예약하기'로 돌아가 두 번 예약됐다. 따라가던 탭이 옛 내용을 되써서 생긴 일 */
it("다른 탭을 따라갈 때는 저장 공간에 다시 쓰지 않는다", async () => {
  const browser = new Browser();
  const first = await openTab(browser);
  first.run((s) => s.login("dara", true));
  const second = await openTab(browser);
  first.run((s) => s.update(() => ({ chat: [{ id: "m1", role: "assistant", text: "예약했어요", at: "2026-12-22T01:00:00.000Z" }] }) as Partial<UserData>));

  const write = vi.spyOn(browser, "setItem");
  second.receive();
  expect(second.data().chat.map((m) => m.id)).toEqual(["m1"]);
  expect(write).not.toHaveBeenCalled();
});
