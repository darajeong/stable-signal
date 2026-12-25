import { afterEach, describe, expect, it, vi } from "vitest";
import { mailsKey, newsNote, sortNews, type MailNews } from "@/features/backend/mails";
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

describe("서버로 넘기는 길", () => {
  afterEach(() => vi.unstubAllGlobals());
  it.each([["GET", "mails"], ["POST", "mails/check"], ["DELETE", "mails"]] as const)("%s %s를 막지 않는다", async (method, path) => {
    const asked = vi.fn(async () => Response.json({ ok: true }));
    vi.stubGlobal("fetch", asked);
    const { NextRequest } = await import("next/server");
    const route = await import("@/app/api/backend/[...path]/route");
    const answer = await route[method](new NextRequest(`http://localhost:3000/api/backend/${path}`, { method, body: method === "POST" ? "" : undefined }), { params: Promise.resolve({ path: path.split("/") }) });
    expect(answer.status).toBe(200);
    expect(asked).toHaveBeenCalledOnce();
  });
});
