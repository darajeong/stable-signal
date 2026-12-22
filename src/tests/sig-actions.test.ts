import { describe, expect, it, vi } from "vitest";
import { actHere, closeReminder, mayChange, targetsOf, toneKey } from "@/features/sig-actions";
import type { ChatMessage, UserData } from "@/stores/data";

const now = new Date("2026-12-22T07:00:00Z"); // 화요일
const data = (over: Partial<UserData> = {}) => ({ chat: [], reminders: [], calendar: [], notifications: [], approvals: [], settings: { aiTone: "기본(상황별)" }, ...over }) as unknown as UserData;
const say = (text: string, d = data()) => actHere(text, d, () => undefined, now)?.text;
const event = (title: string, date: string, time?: string) => ({ id: title, userId: "u", title, date, time, kind: "면접" as const });

describe("시그에게 바로 부탁하기", () => {
  it("이번 주 일정에 캘린더와 예약한 알림을 함께 보여 준다", () => {
    const d = data({ calendar: [event("카카오 면접", "2026-12-24", "14:00"), event("지난 면접", "2026-12-21"), event("다음 주 면접", "2026-12-29")], reminders: [{ id: "r", title: "LG전자 제출", at: "2026-12-23T04:00:00Z" }] });
    const text = say("이번 주 일정 알려줘", d)!;
    expect(text).toContain("2건"); expect(text.indexOf("LG전자 제출")).toBeLessThan(text.indexOf("카카오 면접"));
    expect(text).toContain("13:00"); expect(text).not.toContain("다음 주 면접"); expect(text).not.toContain("지난 면접");
    expect(say("다음 주 일정 알려줘", d)).toContain("다음 주 면접");
    expect(say("내일 일정 있어?", data({ calendar: [event("카카오 면접", "2026-12-24")] }))).toContain("가장 가까운 일정");
  });
  it("일정에 넣어 달라는 말은 보여 주기가 아니다", () => expect(say("내일 3시 면접 일정 추가해줘")).toBeUndefined());
  it("새 소식은 안 읽은 알림과 승인 대기", () => {
    const d = data({ notifications: [{ id: "n", userId: "u", at: "", title: "카카오 서류 합격", body: "면접을 준비했어요.", read: false, kind: "ACTION" }] as UserData["notifications"] });
    expect(say("새 소식 있어?", d)).toContain("카카오 서류 합격");
    expect(say("새 소식 있어?")).toContain("없어요");
    expect(say("LG전자 새 소식 있어?", d)).toBeUndefined();
  });
  it("말투를 말로 바꾼다", () => {
    const update = vi.fn();
    expect(actHere("말투 직설적으로 바꿔줘", data(), update, now)?.text).toContain("직설적인 코치");
    expect(update.mock.calls[0][0](data()).settings.aiTone).toBe("직설적인 코치");
    expect(toneKey("직설적인 코치")).toBe("direct"); expect(toneKey("기본(상황별)")).toBe("");
  });
  it.each(["그거 3시로 바꿔줘", "그 알림 취소해줘", "슬랙으로 보내줘", "30분만 미뤄줘", "취소해줘"])("예약한 것이 있으면 바꾸는 말로 본다: %s", (t) => expect(mayChange(t, true)).toBe(true));
  it.each(["지원서 문장 좀 바꿔줘", "내 강점을 면접 답변으로 바꿔줘", "공고 변경 요약해줘"])("다른 부탁은 그대로 둔다: %s", (t) => expect(mayChange(t, true)).toBe(false));
  it("'그거'는 방금 보여 준 카드, 그다음 최근 예약 순서", () => {
    const card = (state: "확인" | "취소") => [{ id: "m", role: "assistant", text: "", at: "", reminder: { title: "카드", at: "2026-12-23T04:00:00Z", channels: [], state } }] as ChatMessage[];
    const reminders = [{ id: "1", title: "먼저", at: "2026-12-23T04:00:00Z" }, { id: "2", title: "나중", at: "2026-12-23T05:00:00Z" }, { id: "3", title: "지난 것", at: "2026-12-21T05:00:00Z" }];
    expect(targetsOf({ chat: card("확인"), reminders }, now.getTime()).map((t) => t.title)).toEqual(["카드", "나중", "먼저"]);
    expect(targetsOf({ chat: card("취소"), reminders }, now.getTime()).map((t) => t.title)).toEqual(["나중", "먼저"]);
  });
  it("취소하면 예약과 카드에 함께 남는다", () => {
    const d = data({ reminders: [{ id: "r", title: "a", at: "2026-12-23T04:00:00Z" }], chat: [{ id: "m", role: "assistant", text: "", at: "", reminder: { title: "a", at: "", channels: [], state: "예약", reminderId: "r" } }] });
    const next = closeReminder(d, "r", "취소했어요");
    expect(next.reminders).toEqual([]); expect(next.chat?.[0].reminder).toMatchObject({ state: "취소", note: "취소했어요" });
  });
});
