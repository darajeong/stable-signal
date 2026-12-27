import { describe, expect, it } from "vitest";
import { bookReminder, dropReplaced } from "@/features/sig-actions";
import { useData } from "@/stores/data";
import { asksList, bookedRows, calendarLink, splitRows, fromInput, listReply, mayBeReminder, parsedReply, toInput } from "@/features/backend/reminders";

describe("말로 예약하는 알림", () => {
  it.each([
    "내일 LG전자 자소서 제출해야해. 오후 1시에 알림 오도록 설정해줘.",
    "내일 오후 1시에 자소서 제출 알려줘", "30분 뒤에 알려줘", "캘린더에 카카오 면접 넣어줘", "모레 아침에 깨워줘",
    "지금 슬랙으로 발표 연습 시작하라고 보내줘", "슬랙으로 팀에게 회의 시작한다고 알려 줘", "발표 연습 시작하라고 알려줘",
  ])("부탁으로 본다: %s", (text) => expect(mayBeReminder(text)).toBe(true));
  it.each(["내 강점을 면접 답변으로 바꿔줘", "이 공고 변경 요약해줘", "저장한 공고 마감 알려줘", "나와의 적합도 알려줘", "오늘 해야 할 일 정리해줘", "슬랙이라는 회사가 뭐 하는 곳이야?"])("부탁이 아니다: %s", (text) => expect(mayBeReminder(text)).toBe(false));
  it("예약 목록을 묻는 말은 따로 본다", () => {
    expect(asksList("예약한 알림 보여줘")).toBe(true);
    expect(asksList("내일 오후 1시에 알림 예약해줘")).toBe(false);
  });
  it("한국 시각으로 보여 주고 다시 읽는다", () => {
    expect(toInput("2026-12-23T04:00:00.000Z")).toBe("2026-12-23T13:00");
    expect(fromInput("2026-12-23T13:00")).toBe("2026-12-23T04:00:00.000Z");
    expect(fromInput("")).toBeNull();
  });
  it("구글 캘린더 주소에 시각과 할 일을 담는다", () => {
    const url = new URL(calendarLink("LG전자 자기소개서 제출", "2026-12-23T13:00:00+09:00"));
    expect(url.searchParams.get("dates")).toBe("20261223T040000Z/20261223T043000Z");
    expect(url.searchParams.get("text")).toBe("LG전자 자기소개서 제출");
  });
  it("시각을 알면 확인 카드, 모르면 되묻는다", () => {
    expect(parsedReply({ wants: true, action: "new", targets: [], title: "제출", at: "2026-12-23T13:00:00+09:00", channels: [], ask: null }).reminder?.state).toBe("확인");
    expect(parsedReply({ wants: true, action: "new", targets: [], title: "제출", at: null, channels: [], ask: "언제 알려 드릴까요?" })).toMatchObject({ asksTime: true, text: "언제 알려 드릴까요?" });
  });
  it("두 시간 앞당겼으면 그렇다고 말한다", () => {
    const parsed = { wants: true, action: "new" as const, targets: [], title: "면접 준비", at: "2026-12-23T13:00:00+09:00", channels: [], ask: null };
    expect(parsedReply({ ...parsed, early: true }).text).toContain("2시간 전");
    expect(parsedReply(parsed).text).toBe("이렇게 예약할까요?");
  });
  it("앞으로 올 알림만 목록에 넣는다", () => {
    const now = Date.parse("2026-12-22T00:00:00Z");
    const text = listReply([{ id: "a", title: "지난 것", at: "2026-12-21T00:00:00Z" }, { id: "b", title: "올 것", at: "2026-12-23T04:00:00Z" }], now).text;
    expect(text).toContain("1건"); expect(text).toContain("올 것"); expect(text).not.toContain("지난 것");
  });
});

describe("환경설정의 예약한 알림", () => {
  const server = (id: string, at: string, status = "예약됨", results = {}) => ({ id, title: id, at, channels: ["gmail" as const, "slack" as const], results, status });
  it("서버에 맡긴 것과 이 브라우저의 것을 겹치지 않게 모으고, 올 것은 가까운 순서로 지난 것과 나눈다", () => {
    const rows = bookedRows(
      [server("내일", "2026-12-24T04:00:00+00:00"), server("보낸 것", "2026-12-22T04:00:00+00:00", "일부만 보냄", { slack: "보냄", gmail: "보내지 못함" }), server("취소", "2026-12-24T05:00:00+00:00", "취소함")],
      [{ id: "a", title: "사이트만", at: "2026-12-23T10:00:00.000Z" }, { id: "b", title: "내일", at: "2026-12-24T04:00:00.000Z", serverId: "내일" }, { id: "c", title: "뜬 것", at: "2026-12-22T10:00:00.000Z", shown: true }],
    );
    expect(rows.map((r) => r.title)).toEqual(["내일", "사이트만", "보낸 것"]);
    expect(rows[0]).toMatchObject({ where: "Gmail, 슬랙", server: true });
    expect(rows[2].failed).toBe("보내지 못함");
    const { waiting, past } = splitRows(rows);
    expect([waiting.map((r) => r.title), past.map((r) => r.title)]).toEqual([["사이트만", "내일"], ["보낸 것"]]);
  });
  it("바꾸면 새 알림만 남고, 대화에 있던 예전 카드도 닫힌다", async () => {
    const mine = () => { const s = useData.getState(); return s.byUser[s.currentUserId]; };
    const at = (hours: number) => new Date(Date.now() + hours * 3_600_000).toISOString();
    const old = (await bookReminder("예전 알림", at(1), []))!;
    useData.getState().update(() => ({ chat: [
      { id: "m1", role: "assistant", text: "", at: at(0), reminder: { title: old.title, at: old.at, channels: [], state: "예약", reminderId: old.id } },
      { id: "m2", role: "assistant", text: "", at: at(0), reminder: { title: old.title, at: at(3), channels: [], state: "확인", replaces: old.id } },
    ] }));
    const made = (await bookReminder("바꾼 알림", at(2), []))!;
    expect(await dropReplaced({ id: old.id })).toBeNull();
    const ids = mine().reminders!.map((r) => r.id);
    expect(ids).toContain(made.id); expect(ids).not.toContain(old.id);
    expect(mine().chat.map((m) => [m.reminder?.state, m.reminder?.note])).toEqual([["취소", "새 내용으로 바꿨어요"], ["취소", "바꾸지 않았어요"]]);
  });
});
