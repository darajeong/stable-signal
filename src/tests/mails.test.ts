import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { dropAccount, LAST_MAILS_KEY } from "@/features/backend/client";
import { askAgainIn, boxesOf, factsOf, keepMails, lastMails, mailLabel, mailsKey, nameOf, naverProblem, newsNote, slackState, sortNews, whyEmpty, type MailGroup, type MailNews, type Mails } from "@/features/backend/mails";
import { askedMail } from "@/features/backend/reminders";

const news = (kind: MailNews["kind"], received_at: string, more: Partial<MailNews> = {}): MailNews => ({ kind, company: "가상회사", title: "데이터 분석가", change: "", link: null, found: null, source: "사람인", received_at, mail: "https://mail.google.com/mail/#all/m1", ...more });

describe("메일로 온 공고 소식", () => {
  it("바뀐 것부터, 같은 종류는 최근 메일부터 보여 준다", () => {
    const rows = sortNews([news("새 공고", "2026-12-25T00:00:00Z"), news("바뀜", "2026-12-23T00:00:00Z"), news("마감 임박", "2026-12-25T00:00:00Z"), news("바뀜", "2026-12-24T00:00:00Z")]);
    expect(rows.map((r) => `${r.kind} ${r.received_at.slice(8, 10)}`)).toEqual(["바뀜 24", "바뀜 23", "마감 임박 25", "새 공고 25"]);
  });
  it("무엇이 바뀌었는지 메일에 없으면 없다고 말한다", () => {
    expect(newsNote(news("바뀜", "2026-12-25T00:00:00Z", { change: "마감일 12/31 → 1/10" }))).toBe("마감일 12/31 → 1/10");
    expect(newsNote(news("바뀜", "2026-12-25T00:00:00Z"))).toContain("메일에 없어요");
  });
  it("계정마다 따로 기억한다", () => expect(mailsKey("a")).not.toEqual(mailsKey("b")));
});

describe("메일 읽기를 켜고 돌아왔는지", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("한 번만 알려 준다", () => {
    const kept = new Map([["ss-google-mail", "1"]]);
    vi.stubGlobal("window", { sessionStorage: { getItem: (k: string) => kept.get(k) ?? null, removeItem: (k: string) => kept.delete(k) } });
    expect([askedMail(), askedMail()]).toEqual([true, false]);
  });
});

describe("지난번에 본 목록", () => {
  const kept = new Map<string, string>();
  const group = (n: number): MailGroup => ({ source: "링크드인", received_at: "2026-12-27T04:00:00Z", mail: `https://mail.google.com/mail/#all/m${n}`, postings: [] });
  const mails: Mails = { ready: true, on: true, checked_at: "2026-12-27T04:00:00Z", error: null, items: [], checking: true, mails: Array.from({ length: 12 }, (_, n) => group(n)), read: 12, email: "me@example.com" };
  beforeEach(() => {
    kept.clear();
    vi.stubGlobal("window", { dispatchEvent: () => true, localStorage: { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) } });
  });
  afterEach(() => vi.unstubAllGlobals());
  it("같은 계정으로 다시 열면 바로 보여 주고, 읽는 중이라는 표시는 남기지 않는다", () => {
    keepMails("a", mails);
    const again = lastMails("a")!;
    expect([again.on, again.checking, again.mails!.length, again.read]).toEqual([true, false, 10, 12]);
    expect(lastMails("b")).toBeUndefined();
  });
  it("로그아웃하면 지운다", () => {
    keepMails("a", mails);
    dropAccount();
    expect(kept.has(LAST_MAILS_KEY)).toBe(false);
  });
  it("망가졌거나 자리가 없어도 화면은 열린다", () => {
    kept.set(LAST_MAILS_KEY, "{");
    expect(lastMails("a")).toBeUndefined();
    vi.stubGlobal("window", { localStorage: { setItem: () => { throw new Error("QuotaExceededError"); } } });
    expect(() => keepMails("a", mails)).not.toThrow();
  });
  it("비었으면 왜 비었는지 말한다", () => {
    expect(whyEmpty({ ...mails, read: 0 })).toContain("me@example.com에는");
    expect(whyEmpty({ ...mails, read: 3 })).toContain("3통을 읽었는데");
    expect(whyEmpty({ ...mails, checked_at: null })).toContain("처음 확인하고 있어요");
    expect(whyEmpty({ ...mails, checked_at: null, checking: false })).toContain("확인하기 전");
  });
  it("새 메일을 읽는 동안에는 자주 묻는다", () => expect(askAgainIn(mails)!).toBeLessThan(askAgainIn({ ...mails, checking: false }) as number));
});

describe("네이버 메일", () => {
  const off = { ready: true, on: false, email: null, error: null }, gmail = { ready: true, on: true, email: "me@example.com", error: null };
  const mails: Mails = { ready: true, on: true, checked_at: "2026-12-28T04:00:00Z", error: null, items: [], read: 0, email: "me@example.com" };
  it("평소 비밀번호나 다른 메일 주소는 보내기 전에 막는다", () => {
    expect(naverProblem("sample_user", "ABCD1234EFGH")).toBeNull();
    expect(naverProblem(" Sample_User@naver.com ", "ABCD 1234 EFGH")).toBeNull();
    expect(naverProblem("sample_user@gmail.com", "ABCD1234EFGH")).toContain("네이버 아이디");
    expect(naverProblem("sample_user", "my-Secret!23")).toContain("평소 쓰는 비밀번호 말고");
  });
  it("Gmail에 메일이 없으면 네이버도 연결할 수 있다고 알려 준다", () => {
    expect(whyEmpty({ ...mails, boxes: { gmail, naver: off } })).toContain("네이버 메일도 연결해 주세요");
    expect(whyEmpty({ ...mails, boxes: { gmail, naver: { ...gmail, email: "sample_user@naver.com" } } })).not.toContain("네이버");
    expect(whyEmpty(mails)).not.toContain("네이버"); // 옛 서버에는 네이버가 없다
  });
  it("옛 서버의 답은 Gmail만 이은 것으로 본다", () => expect(boxesOf(mails)).toMatchObject({ gmail: { on: true, email: "me@example.com" }, naver: { ready: false, on: false } }));
  it("네이버는 메일 한 통이 아니라 메일함을 연다고 적는다", () => expect([mailLabel("https://mail.naver.com/"), mailLabel("https://mail.google.com/mail/?authuser=me%40example.com#all/m1")]).toEqual(["네이버 메일 열기", "메일 보기"]));
});

describe("고른 공고", () => {
  const posting = { company: "가상회사", title: "서비스 기획", place: "서울", career: "", deadline: "1월 9일 마감", day: "2027-01-09", link: null, found: null };
  it("메일에 적힌 것만 보여 준다", () => {
    expect(factsOf(posting)).toBe("서울 · 1월 9일 마감");
    expect(nameOf({ company: "", title: "서비스 기획" })).toBe("서비스 기획");
  });
  it("비교하는 동안에는 자주, 켜 두었으면 가끔, 꺼져 있으면 묻지 않는다", () => {
    const mails = (on: boolean, working: boolean) => ({ on, pick: { working } }) as Mails;
    expect([askAgainIn(mails(true, true)), askAgainIn(mails(true, false)), askAgainIn(mails(false, false)), askAgainIn()]).toEqual([4_000, 300_000, false, false]);
  });
  it("보냈을 때만 다시 보내기를 감춘다", () => {
    expect([null, "보냄", "보내는 중", "보내지 못함(슬랙이 받지 않음)"].map((s) => slackState(s)?.done ?? null)).toEqual([null, true, false, false]);
  });
});

describe("서버로 넘기는 길", () => {
  const PICK = "mails/picks/2fbca3f2-5165-4a6d-a603-d951d56c0143";
  afterEach(() => vi.unstubAllGlobals());
  it.each([["GET", "mails"], ["POST", "mails/check"], ["DELETE", "mails"], ["PUT", "mails/profile"], ["DELETE", "mails/profile"], ["GET", PICK], ["POST", `${PICK}/slack`], ["PUT", "slack/link"], ["DELETE", "slack/link"], ["GET", "notion/link"], ["PUT", "notion/link"], ["DELETE", "notion/link"], ["POST", "notion/read"]] as const)("%s %s를 막지 않는다", async (method, path) => {
    const asked = vi.fn(async () => Response.json({ ok: true }));
    vi.stubGlobal("fetch", asked);
    const { NextRequest } = await import("next/server");
    const route = await import("@/app/api/backend/[...path]/route");
    const answer = await route[method](new NextRequest(`http://localhost:3000/api/backend/${path}`, { method, body: method === "POST" || method === "PUT" ? "{}" : undefined }), { params: Promise.resolve({ path: path.split("/") }) });
    expect(answer.status).toBe(200);
    expect(asked).toHaveBeenCalledOnce();
  });
  it.each(["mails/picks/me", "mails/picks/../profile", "slack/other", "notion/other"])("%s는 막는다", async (path) => {
    const asked = vi.fn();
    vi.stubGlobal("fetch", asked);
    const { NextRequest } = await import("next/server");
    const { GET } = await import("@/app/api/backend/[...path]/route");
    const answer = await GET(new NextRequest(`http://localhost:3000/api/backend/${path}`), { params: Promise.resolve({ path: path.split("/") }) });
    expect(answer.status).toBe(404);
    expect(asked).not.toHaveBeenCalled();
  });
});
