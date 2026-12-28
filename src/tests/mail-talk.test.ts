import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { contextFromPath } from "@/features/ai-chat";
import type { MailNews, MailPick, MailPosting, Mails } from "@/features/backend/mails";
import { askedYears, careerYears, asksCheck, asksMail, followsMail, fromMail, mailDocs, mailHere, mailHint, mailPosts, mailTell, MAIL_ASK, newsKey, newsOf, notYet, readPages, useMailTalk, wantsList, wantsPick } from "@/features/mail-talk";
import { knownYears } from "@/features/career-years";
import type { RagAnswer } from "@/features/rag/client";

const PAGE = "https://boards.greenhouse.io/gasang/jobs/1";
const news = (kind: MailNews["kind"], title: string, more: Partial<MailNews> = {}): MailNews => ({ kind, company: "가상테크", title, change: "", link: `https://example.com/${title}`, found: null, source: "사람인", received_at: "2026-12-25T00:00:00Z", mail: "https://mail.google.com/mail/#all/m1", ...more });
const mails = (items: MailNews[], more: Partial<Mails> = {}): Mails => ({ ready: true, on: true, checked_at: "2026-12-26T00:00:00Z", error: null, items, ...more });
const answer = (text: string | null, refs: string[] = []): RagAnswer => ({ ai: true, answer: text, rewrite: "", found: true, unverified: [], refs: refs.map((doc_id) => ({ ref: `${doc_id}#1`, doc_id, kind: "공고", title: "t", text: "x" })) });
const home = contextFromPath("/dashboard");

describe("메일 이야기인지 알아듣기", () => {
  it.each([MAIL_ASK, "메일로 온 공고 알려줘", "메일로 온 공고 소식 있어?", "메일 확인해줘", "지메일에 온 채용공고 정리해줘", "공고 메일 왔어?", "메일로 온 공고 마감 알려줘", "메일함 한번 봐줘", "메일 공고 보여줘"])("맞다: %s", (q) => expect(asksMail(q)).toBe(true));
  it.each(["내일 오후 1시에 메일로 자소서 제출 알려줘", "이 공고 마감 메일로 알려줘", "메일로 온 공고 마감 전날 알려줘", "구글 메일 연결해줘", "메일 읽기 꺼줘", "이메일 마케팅 경험 있어?", "내 경험에 맞는 공고 추천해줘", "새 소식 있어?"])("아니다: %s", (q) => expect(asksMail(q)).toBe(false));
  it("다시 봐 달라는 말과 이어 묻는 말을 가린다", () => {
    expect([asksCheck("메일 지금 확인해줘"), asksCheck(MAIL_ASK)]).toEqual([true, false]);
    expect([followsMail("그중에 첫 번째는 어때?"), followsMail("오늘 해야 할 일 정리해줘")]).toEqual([true, false]);
  });
  it("목록만 보면 되는 말은 AI를 부르지 않고, 고르거나 특정 공고를 물으면 AI에게 맡긴다", () => {
    const posts = mailPosts([news("새 공고", "데이터 분석가")]);
    expect(["메일로 온 공고 보여줘", "메일로 온 공고 뭐 있어?", "메일 확인해줘"].map((q) => wantsList(q, posts))).toEqual([true, true, true]);
    expect([MAIL_ASK, "메일로 온 가상테크 공고 알려줘", "메일로 온 공고 중 바뀐 게 뭐야?"].map((q) => wantsList(q, posts))).toEqual([false, false, false]);
  });
});

it("골라 달라는 말만 공고마다 판정하게 한다", () => {
  const posts = mailPosts([news("새 공고", "데이터 분석가")]);
  expect([MAIL_ASK, "메일로 온 공고 중에 나한테 맞는 거 있어?", "메일 공고 추천해줘", "그중에 제일 좋은 건 뭐야?"].map((q) => wantsPick(q, posts))).toEqual([true, true, true, true]);
  expect(["메일로 온 가상테크 공고 추천할 만해?", "그 공고는 나랑 맞는 거야?", "메일로 온 공고 중에 마감 빠른 거 골라줘", "메일로 온 공고 중 바뀐 게 뭐야?"].map((q) => wantsPick(q, posts))).toEqual([false, false, false, false]);
});

describe("시그가 먼저 하는 말", () => {
  const items = [news("새 공고", "가"), news("바뀜", "나", { change: "근무지 판교 → 강남" }), news("마감 임박", "나"), ...["다", "라", "마"].map((t) => news("새 공고", t))];
  it("같은 공고의 소식은 한 줄로, 바뀐 것부터 4개까지 말한다", () => {
    const all = newsOf(mails(items), "2026-12-26"), m = mailTell(all, mails(items));
    expect(m.text).toContain("모두 5개");
    expect(m.text).toContain("• **바뀜, 마감 임박** 가상테크 · 나\n  근무지 판교 → 강남 / 마감이 가까워요. 날짜는 메일에 없어서 공고에서 확인해 주세요.\n• **새 공고** 가상테크 · 가");
    expect(m.text).toContain("그 밖에 1개는 홈의");
    expect(m.asks).toEqual([MAIL_ASK]);
    expect(m.evidence?.[0]).toEqual({ label: "나", href: "https://example.com/나" });
    expect(mailHint(all)).toBe("가상테크 '나' 공고가 바뀌었어요. 다른 소식도 4개 있어요.");
  });
  it("같은 소식은 한 번만 말하고, 다른 메일로 또 와도 새로 세지 않는다. 달라진 점이 다르면 새 소식이다", () => {
    const [first] = [news("바뀜", "나", { change: "3년 → 5년" })];
    useMailTalk.setState({ told: {}, hinted: {} });
    useMailTalk.getState().tell("me", [first]);
    const told = useMailTalk.getState().told;
    expect(notYet([{ ...first, mail: "https://mail.google.com/mail/#all/m2" }], told.me)).toEqual([]);
    expect(notYet([{ ...first, change: "5년 → 7년" }], told.me)).toHaveLength(1);
    expect(notYet([first], told.other)).toHaveLength(1); // 다른 계정
    expect(newsKey(first)).not.toContain("m1");
  });
});

describe("메일 속 공고 모두", () => {
  const today = "2026-12-28";
  const posting = (title: string, more: Partial<MailPosting> = {}): MailPosting => ({ company: "가상상점", title, place: "", career: "", deadline: "", day: null, link: `https://example.com/${title}`, found: null, ...more });
  const group = (received_at: string, ...postings: MailPosting[]) => ({ source: "링크드인", received_at, mail: "https://mail.google.com/mail/#all/g", postings });
  const inbox = mails([news("새 공고", "가"), news("바뀜", "나", { change: "경력 3년 이상 → 경력 5년 이상" }), news("마감 임박", "다", { day: "2026-12-30" }), news("마감 임박", "먼 마감", { day: "2027-01-20" })], {
    mails: [group("2026-12-27T00:00:00Z", posting("라", { place: "서울", career: "경력 3년-8년", deadline: "D-6", day: "2027-01-02" }), posting("지난 공고", { day: "2026-12-20" })), group("2026-12-26T00:00:00Z", posting("가"), posting("마", { deadline: "D-3" }))],
  });
  it("바뀐 공고, 가까운 마감, 메일 속 공고 순서로 모으고 지난 마감과 먼 마감은 뺀다", () => {
    expect(newsOf(inbox, today).map((n) => [n.kind, n.title])).toEqual([["바뀜", "나"], ["마감 임박", "다"], ["추천 공고", "라"], ["새 공고", "가"], ["추천 공고", "마"]]);
    expect(newsOf(mails([news("새 공고", "가")]), today).map((n) => n.title)).toEqual(["가"]); // 메일별 목록이 없는 옛 서버
  });
  it("지역·경력·마감은 메일에 적힌 것만, 'D-6'은 날짜로 바꿔 말한다", () => {
    const text = mailTell(newsOf(inbox, today), inbox).text;
    expect(text).toContain("• **추천 공고** 가상상점 · 라\n  서울 · 경력 3년-8년 · 1월 2일 마감\n• **새 공고** 가상상점 · 가");
    expect(mailTell(newsOf(inbox, today).filter((n) => n.title === "마"), inbox).text).not.toContain("D-3");
    const docs = mailDocs(mailPosts(newsOf(inbox, today)), new Map(), 2.4);
    expect(docs[2].text).toContain("메일에 적힌 조건: 서울 · 경력 3년-8년 · 1월 2일 마감\n햇수 비교: 공고는 3년 이상, 사용자의 총 경력은 2.4년 → 0.6년 모자람");
    expect(docs[0].text).toContain("공고는 5년 이상");
  });
  it("총 경력을 적지 않았으면 0년으로 보지 않고 견주지 않는다", () => {
    expect([knownYears({ totalYears: 0, segment: "경력" }), knownYears({ totalYears: 0, segment: "신입" }), knownYears({ totalYears: 2.4, segment: "경력" })]).toEqual([null, 0, 2.4]);
    expect(mailDocs(mailPosts(newsOf(inbox, today)), new Map(), null).some((d) => d.text.includes("햇수 비교"))).toBe(false);
  });
  it.each([["경력 3년-8년", 3], ["5~7년", 5], ["경력 3년↑", 3], ["경력 10년 이상", 10], ["신입·경력 3년 이상", null], ["경력무관", null], ["", null]])("경력 칸: %s", (career, years) => expect(careerYears(career)).toBe(years));
  it("이미 골라 둔 공고가 있으면 이유와 함께 먼저 알려 준다", () => {
    const pick = { id: "p1", best: posting("라"), reasons: [{ from: null, text: "희망 직무와 같은 일이에요." }] } as unknown as MailPick;
    const picks = { ready: true, on: true, saved_at: null, working: false, slack: false, picks: [pick], quiet: [], empty: 0 };
    const m = mailTell(newsOf(inbox, today), { ...inbox, pick: picks });
    expect(m.text).toContain("이 중에서 **가상상점 · 라** 공고를 골라 뒀어요. 희망 직무와 같은 일이에요.");
    expect(m.evidence?.[0]).toEqual({ label: "고른 이유 보기", href: "/jobs/mail?pick=p1" });
    expect(mailTell(newsOf(inbox, today).slice(0, 1), { ...inbox, pick: picks }).text).not.toContain("골라 뒀어요");
    const two = mailTell(newsOf(inbox, today), { ...inbox, pick: { ...picks, picks: [pick, { ...pick, id: "p2", best: posting("마") }] } });
    expect(two.text).toContain("이 중에서 2개를 골라 뒀어요. 가장 최근에 고른 공고: **가상상점 · 라**.");
    expect(two.evidence?.slice(0, 2).map((e) => e.href)).toEqual(["/jobs/mail?pick=p1", "/applications/prepare"]);
  });
  it("모두 마감이 지났으면 그렇게 말한다", () => {
    expect(mailHere("메일로 온 공고 보여줘", mails([], { mails: [group("2026-12-20T00:00:00Z", posting("지난 공고", { day: "2020-01-01" }))] }))!.text).toBe("메일로 온 공고는 모두 마감이 지났어요.");
  });
});

describe("AI 없이 하는 답", () => {
  it("꺼져 있거나, 소식이 없거나, 읽지 못했으면 사실대로 말한다", () => {
    expect(mailHere(MAIL_ASK, mails([], { on: false }))).toMatchObject({ evidence: [{ href: "/settings#mails" }] });
    expect(mailHere(MAIL_ASK, mails([]))!.text).toContain("최근에 채용 사이트가 보낸 메일이 없어요");
    expect(mailHere(MAIL_ASK, mails([], { checked_at: null }))!.text).toContain("확인하기 전");
    expect(mailHere(MAIL_ASK, mails([], { error: "구글 연결이 끊겼어요." }))!.text).toBe("구글 연결이 끊겼어요.");
    expect(mailHere(MAIL_ASK, mails([news("새 공고", "가")]))).toBeNull();
    expect(mailHere("메일로 온 공고 보여줘", mails([news("새 공고", "가")]))!.text).toContain("가상테크 · 가");
  });
});

describe("AI에게 물을 때", () => {
  beforeEach(() => vi.stubGlobal("fetch", vi.fn(async (url: string) => (url.includes("broken") ? new Response("", { status: 502 }) : Response.json({ text: "자격 요건\n- 분석 경력 7년 이상" })))));
  afterEach(() => vi.unstubAllGlobals());
  const posts = mailPosts([news("바뀜", "[본사] 데이터 분석가", { change: "3년 → 5년" }), news("새 공고", "Data Analyst", { found: { url: PAGE, title: "Data Analyst" } }), news("새 공고", "QA", { found: { url: `${PAGE}?broken`, title: "QA" } })]);
  it("회사 채용 페이지를 찾은 공고만 글을 읽고, 나머지는 제목만 안다고 적는다", async () => {
    const full = await readPages(posts), docs = mailDocs(posts, full, 6.3, new Date("2026-12-26T03:00:00Z"));
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(docs.map((d) => [d.id, d.pin, d.text.includes("제목만 알고 있음")])).toEqual([["mail:0", true, true], ["mail:1", true, false], ["mail:2", true, true]]);
    expect(docs[0].text).toContain("소식: 바뀜 · 3년 → 5년 (사람인, 12월 25일에 온 메일. 오늘은 12월 26일)");
    expect(docs[1].text).toContain("분석 경력 7년 이상");
    expect(docs[1].text).toContain("공고는 7년 이상, 사용자의 총 경력은 6.3년 → 0.7년 모자람");
    expect(docs[2].text).not.toContain("햇수 비교");
    expect(docs.every((d) => /^[\w.:-]{1,80}$/.test(d.id) && d.text.length <= 6000)).toBe(true);
  });
  it.each([["경력 3년 이상 → 경력 5년 이상", 5], ["자격 요건\n- 분석 경력 3년 이상\n우대 사항\n- 리더 경험 7년 이상", 3], ["5+ years of experience", 5], ["1992년 설립\n경력 무관", null], ["마감일 2027.01.15", null]])("요구 햇수를 읽는다: %s", (text, need) => expect(askedYears(text)).toBe(need));
  it("제목만 보고 말한 공고는 화면이 직접 밝히고, 말한 공고로 가는 길을 붙인다", async () => {
    const full = await readPages(posts);
    const both = fromMail(answer("• 가상테크 · [본사] 데이터 분석가 (메일로 온 공고): 볼 만해요.\n• 가상테크 · Data Analyst: 맞아요."), home, posts, full);
    expect(both.text).toContain("※ '[본사] 데이터 분석가': 제목만 보고 말한 거예요.");
    expect(both.text).not.toContain("(메일로 온 공고)");
    expect(both.evidence?.map((e) => e.href)).toEqual(["https://example.com/[본사] 데이터 분석가", PAGE, "/jobs/analyze"]);
    expect(fromMail(answer("Data Analyst가 먼저고 [본사] 데이터 분석가도 볼 만해요."), home, posts, full).evidence?.map((e) => e.label)).toEqual(["Data Analyst", "[본사] 데이터 분석가", "공고 글 넣기"]);
    expect(fromMail(answer("Data Analyst가 맞아요."), home, posts, full).text).not.toContain("※");
    expect(fromMail(answer("[본사] 데이터 분석가가 볼 만해요."), home, posts, full).text).toContain("※ 제목만 보고");
    expect(fromMail(answer("맞는 공고가 없어요.", ["mail:0"]), home, posts, full).text).not.toContain("※");
    expect(fromMail(answer(null, ["mail:0"]), home, posts, full).evidence?.[0].href).toBe("https://example.com/[본사] 데이터 분석가"); // AI가 답을 못 쓴 때
  });
});
