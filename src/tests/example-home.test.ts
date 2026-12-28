import { expect, it } from "vitest";
import { exampleMails, exampleWatched } from "@/features/example-home";
import { applyFacts, dueSoon, inSite, nameOf } from "@/features/backend/mails";
import { mailHint, mailPosts, mailTell, newsOf } from "@/features/mail-talk";
import { seoulDay } from "@/lib/schedule";
import { JOBS } from "@/mocks/jobs";
import { USERS } from "@/mocks/users";
import { useData } from "@/stores/data";

const at = (userId: string) => { useData.getState().login(userId, true); return useData.getState().byUser[userId]; };
const known = (link: string | null) => JOBS.some((job) => link === `/jobs/${job.id}?tab=match&instant=1`);

it.each(USERS.map((u) => u.id))("예시 사용자 %s의 홈은 로그인한 사람의 홈과 같은 칸이 모두 찬다", (userId) => {
  const d = at(userId), mails = exampleMails(d);
  expect(mails).toMatchObject({ ready: true, on: true, example: true });
  expect(mails.mails!.length).toBe(5);
  expect(mails.pick!.picks.length).toBeGreaterThan(0);
  expect(mails.pick!.quiet.length).toBeGreaterThan(0);
  expect(mails.apply!.items.length).toBeGreaterThan(0);
  expect(dueSoon(mails.items)).toHaveLength(1);
  expect(exampleWatched(d).length).toBeGreaterThan(0);
});

it("예시 공고는 이 사이트의 가상 공고로 이어지고, 이미 지원한 공고나 지난 마감은 섞이지 않는다", () => {
  for (const { id } of USERS) {
    const d = at(id), mails = exampleMails(d), posts = mails.mails!.flatMap((m) => m.postings), applied = d.applications.filter((a) => a.stage !== "관심 기업").map((a) => `/jobs/${a.jobId}?`);
    expect(posts.every((p) => inSite(p.link) && known(p.link))).toBe(true);
    expect(new Set(posts.map((p) => p.link)).size).toBe(posts.length);
    expect(posts.some((p) => applied.some((link) => p.link!.startsWith(link)))).toBe(false);
    expect(posts.every((p) => !p.day || p.day >= seoulDay())).toBe(true);
    // 고른 공고는 그 메일에 들어 있고, 이유로 든 경험은 정말 이 사용자의 것이다
    for (const pick of mails.pick!.picks) {
      expect(mails.mails!.find((m) => m.received_at === pick.received_at)!.postings).toContainEqual(pick.best);
      expect(pick.reasons.every((r) => !r.from || d.projects.some((p) => p.name === r.from))).toBe(true);
    }
  }
});

it("지원한 회사의 예시 메일은 예시 사용자의 일정과 날짜가 같다", () => {
  const d = at("dara"), items = exampleMails(d).apply!.items;
  for (const item of items) expect(d.calendar.some((c) => `ex-${c.id}` === item.id && c.date.slice(0, 10) === (item.when_day ?? item.due_day))).toBe(true);
  expect(items.flatMap((m) => applyFacts(m)).every((f) => !!f.value)).toBe(true);
});

it("지원 단계를 고쳐도 온 메일은 바뀌지 않고, 사용자를 바꾸면 바뀐다", () => {
  const before = exampleMails(at("dara"));
  useData.getState().update((d) => ({ applications: d.applications.map((a) => ({ ...a, starred: !a.starred })) }));
  expect(exampleMails(useData.getState().byUser.dara)).toBe(before);
  expect(exampleMails(at("jihoon"))).not.toBe(before);
});

it("시그는 예시 메일이라고 밝히고, 열 곳이 없는 링크는 붙이지 않는다", () => {
  const mails = exampleMails(at("dara")), news = newsOf(mails), told = mailTell(news, mails);
  expect(told.text).toContain("예시 메일이에요");
  expect(told.evidence!.every((e) => !!e.href)).toBe(true);
  expect(mailHint(news)).toContain(mailPosts(news)[0].title);
  expect(nameOf(mails.items[0])).toContain("가상상점");
});
