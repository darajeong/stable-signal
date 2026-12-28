/**
 * AI 매니저 시그가 메일로 온 공고(backend/app/alert_mails.py)를 이야기하고, 내 경력과 맞는지 봐 준다.
 * - 홈의 '메일로 온 공고'와 같은 것을 본다: 바뀐 관심 공고, 3일 안의 마감, 메일 속 공고 모두(newsOf). 마감이 지난 공고는 말하지 않는다.
 * - 새 소식이 있으면 대화창을 열 때 시그가 먼저 말한다. 같은 소식은 한 번만 말한다. 이 말은 AI 없이 여기서 만든다.
 * - '하나만 고르기'(backend/app/mail_pick.py)를 켜서 이미 골라 둔 공고가 있으면 그것부터 알려 준다.
 * - 맞는지 물으면 고른 소식과 내 경험을 서버(backend/app/career_rag.py ask)에 보낸다. 회사 채용 목록에서 같은 공고를 찾은 것만 공고 글을 읽고,
 *   나머지는 제목만 알기 때문에 제목만 보고 말했다고 화면이 직접 적는다.
 */
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { allPostings, changedOf, dueSoon, nameOf, newsNote, whyEmpty, type MailNews, type MailPosting, type Mails } from "@/features/backend/mails";
import { yearsOf } from "@/features/backend/mail-pick";
import { assistant } from "@/features/backend/reminders";
import type { RagAnswer } from "@/features/rag/client";
import type { RagDoc } from "@/features/rag/docs";
import type { ImportedJob } from "@/features/job-import/parse";
import { fromServer, type ChatContext } from "@/features/ai-chat";
import type { ChatMessage } from "@/stores/data";
import type { CareerProfile } from "@/types";
import { seoulDay } from "@/lib/schedule";

export const MAIL_LABEL = "메일로 온 공고";
export const MAIL_ASK = "메일로 온 공고 중에 나랑 맞는 거 골라줘";
/** AI에게 한 번에 보여 줄 공고 수(내 경험 35개·프로필과 합쳐 서버가 받는 60개)와, 그중 공고 글까지 읽을 수 */
const MAX_POSTS = 24, MAX_FULL = 3, SHOWN = 4;

const squash = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
const placeOf = (n: Pick<MailPosting, "company" | "title" | "link" | "found">) => n.found?.url ?? n.link ?? squash(nameOf(n));

/* 1. 메일 이야기인지 ------------------------------------------------------- */

/** 메일로 온 공고를 묻는 말인지. '메일로 알려줘'나 시각이 있는 말은 알림 부탁이라 아니다 */
export function asksMail(text: string): boolean {
  if (/(내일|모레|이따|전날|하루 전|오전|오후|\d+\s*(시|분)).{0,20}(알려|보내|알림)|메일.{0,6}(연결|연동|끄|꺼|켜)/.test(text)) return false;
  return /(메일함?|gmail)(으로|로|에|에서)?\s*(새로\s*)?(온|왔|오는|받은|들어온|도착한)/i.test(text) || /메일\s?(공고|소식)/.test(text)
    || /(공고|소식).{0,10}메일.{0,4}(왔|온)/.test(text) || asksCheck(text);
}
/** 지금 메일함을 다시 봐 달라는 말 */
export const asksCheck = (text: string) => /메일함?(을|를|도|좀)?\s*(지금\s*|다시\s*|새로\s*|한번\s*|좀\s*)*(확인|읽어|봐\s?(줘|주)|체크)/.test(text);
/** 시그가 메일 공고를 말한 바로 뒤에 이어 묻는 말 */
export const followsMail = (text: string) => /(그|이|저)\s?(중|공고|거|건|회사)|(첫|두|세|네)\s?번째|나랑|나한테|내\s?(경력|경험)|맞는|어때/.test(text);
/** 목록만 보면 되는 말. 고르거나 견줘 달라는 말, 특정 공고를 묻는 말은 AI가 답한다 */
export function wantsList(text: string, posts: MailPost[]): boolean {
  if (/맞|추천|골라|고르|어때|어떤\s?게|비교|부족|요건|자격|지원|먼저|마감|바뀌|바뀐|달라|면접|경력|경험|왜|준비/.test(text)) return false;
  return !named(text, posts);
}
/** 맞는 공고를 골라 달라는 말. 서버가 공고마다 하나씩 판정한다 (career_rag.py pick) */
export const wantsPick = (text: string, posts: MailPost[]) =>
  /골라|고르|추천|맞는\s?(거|것|게|건|공고|곳|데)|어울리는|어떤\s?(게|공고가)|(제일|가장)\s?(좋|맞|잘|나은)/.test(text) && !/마감|(그|이|저)\s?(공고|거|건)(는|은|가|이)?\s/.test(text) && !named(text, posts);
const named = (text: string, posts: MailPost[]) => posts.some((p) => [p.company, p.title].some((n) => squash(n).length > 1 && squash(text).includes(squash(n))));

/* 2. 소식을 공고별로 -------------------------------------------------------- */

/** 시그가 말하는 소식 하나. 채용 사이트가 골라 준 공고는 '추천 공고'. 지역·경력·마감은 메일에 적혀 있을 때만 */
export type TalkNews = Omit<MailNews, "kind"> & { kind: MailNews["kind"] | "추천 공고"; place?: string; career?: string; deadline?: string };
export interface MailPost { company: string; title: string; news: TalkNews[]; /** 눌렀을 때 열 곳. 공고 주소가 없으면 받은 메일 */ href: string; /** 공고 글을 읽을 수 있는 회사 채용 페이지 */ page?: string }

/** 홈의 '메일로 온 공고'에 보이는 것 모두. 바뀐 공고, 마감이 가까운 공고, 메일 속 공고(최근 메일부터) 순서 */
export function newsOf(mails: Mails, today = seoulDay()): TalkNews[] {
  const fresh = mails.items.filter((n) => n.kind === "새 공고"), asked = new Set(fresh.map(placeOf));
  const inMails: TalkNews[] = allPostings(mails.mails ?? []).map(({ posting, ...from }) => ({ ...posting, ...from, kind: asked.has(placeOf(posting)) ? "새 공고" : "추천 공고", change: "" }));
  const seen = new Set(inMails.map(placeOf));
  return [...changedOf(mails.items, today), ...dueSoon(mails.items, today), ...inMails, ...fresh.filter((n) => !seen.has(placeOf(n)))].filter((n) => !(n.day && n.day < today));
}

/** 같은 공고의 소식을 하나로 묶는다. 들어온 순서대로 */
export function mailPosts(items: TalkNews[]): MailPost[] {
  const posts = new Map<string, MailPost>();
  for (const n of items) {
    const key = placeOf(n), had = posts.get(key);
    if (had) had.news.push(n);
    else posts.set(key, { company: n.company, title: n.title, news: [n], href: n.found?.url ?? n.link ?? n.mail, page: n.found?.url });
  }
  return [...posts.values()];
}

/* 3. 시그가 먼저 하는 말 ----------------------------------------------------- */

/** 같은 소식인지 알아보는 이름. 같은 공고라도 달라진 점이 다르면 새 소식이다 */
export const newsKey = (n: TalkNews) => `${n.kind}|${placeOf(n)}|${n.change}`;

interface Talk {
  /** 계정별로 시그가 이미 말한 소식 */ told: Record<string, string[]>;
  /** 말풍선으로 한 번 알린 소식 */ hinted: Record<string, string[]>;
  tell: (account: string, items: TalkNews[]) => void;
  hint: (account: string, items: TalkNews[]) => void;
}
const more = (had: string[] | undefined, items: TalkNews[]) => [...new Set([...(had ?? []), ...items.map(newsKey)])].slice(-600);
export const useMailTalk = create<Talk>()(persist((set) => ({
  told: {}, hinted: {},
  tell: (account, items) => set((s) => ({ told: { ...s.told, [account]: more(s.told[account], items) } })),
  hint: (account, items) => set((s) => ({ hinted: { ...s.hinted, [account]: more(s.hinted[account], items) } })),
}), { name: "ss-mail-talk" }));

export const notYet = (items: TalkNews[], known: string[] | undefined) => items.filter((n) => !known?.includes(newsKey(n)));

const inMail = (n: TalkNews) => n.kind === "새 공고" || n.kind === "추천 공고";
/** 메일에 적힌 지역·경력·마감. 'D-6'은 메일이 온 날 기준이라 날짜로 바꿀 수 있을 때만 말한다 */
const facts = (n: TalkNews) => [n.place, n.career, n.day ? `${day(`${n.day}T12:00:00+09:00`)} 마감` : /^D-/i.test(n.deadline ?? "") ? "" : n.deadline].filter(Boolean).join(" · ");
/** 소식 한 줄의 설명 */
const note = (n: TalkNews) => (inMail(n) ? [n.change, facts(n)].filter(Boolean).join(" · ") : newsNote(n as MailNews));
const kindsOf = (p: MailPost) => [...new Set(p.news.map((n) => n.kind))];
const row = (p: MailPost) => { const about = [...new Set(p.news.map(note).filter(Boolean))].join(" / "); return `• **${kindsOf(p).join(", ")}** ${nameOf(p)}${about ? `\n  ${about}` : ""}`; };
const linksOf = (posts: MailPost[]) => posts.filter((p) => p.href).slice(0, 3).map((p) => ({ label: p.title.slice(0, 24), href: p.href }));
const FIRST: Partial<Record<TalkNews["kind"], string>> = { "바뀜": "바뀐 공고부터 확인해 보세요. ", "마감 임박": "마감이 가까운 공고부터 챙겨 보세요. " };

/** '하나만 고르기'로 이미 골라 둔 공고 가운데, 지금 말하는 소식에 있는 것. 최근에 고른 것부터 */
function pickedIn(posts: MailPost[], mails: Mails) {
  const here = new Set(posts.flatMap((p) => p.news.map(placeOf)));
  return mails.pick?.on ? mails.pick.picks.filter((p) => p.best && here.has(placeOf(p.best))) : [];
}
function listed(intro: string, items: TalkNews[], mails: Mails): ChatMessage {
  const posts = mailPosts(items), all = pickedIn(posts, mails), picked = all[0];
  const why = picked?.reasons[0]?.text, best = picked && `**${nameOf(picked.best!)}**`;
  const ask = picked ? `${all.length > 1 ? `이 중에서 ${all.length}개를 골라 뒀어요. 가장 최근에 고른 공고: ${best}.` : `이 중에서 ${best} 공고를 골라 뒀어요.`}${why ? ` ${why}` : ""}\n다른 공고도 내 경력과 맞는지 봐 드릴까요?` : `${FIRST[posts[0].news[0].kind] ?? ""}내 경력과 맞는지도 봐 드릴까요?`;
  return assistant(`${intro}\n\n${posts.slice(0, SHOWN).map(row).join("\n")}${posts.length > SHOWN ? `\n그 밖에 ${posts.length - SHOWN}개는 홈의 '메일로 온 공고'에 있어요.` : ""}\n\n${ask}`,
    { tone: "커리어 매니저", mail: true, asks: [MAIL_ASK], evidence: [...(picked ? [{ label: "고른 이유 보기", href: `/jobs/mail?pick=${picked.id}` }] : []), ...(all.length > 1 ? [{ label: `고른 공고 ${all.length}개 보기`, href: "/applications/prepare" }] : []), ...linksOf(posts)], context: MAIL_LABEL });
}
/** 대화창을 열었을 때 시그가 먼저 하는 말 */
export const mailTell = (items: TalkNews[], mails: Mails) => listed(`메일로 공고 소식이 왔어요${mails.example ? "(예시 메일이에요)" : ""}. 모두 ${mailPosts(items).length}개예요.`, items, mails);

/** 말풍선 한 줄 */
export function mailHint(items: TalkNews[]): string {
  const posts = mailPosts(items), top = posts[0];
  const what = { "바뀜": "공고가 바뀌었어요.", "마감 임박": "공고의 마감이 가까워요.", "새 공고": "새 공고가 올라왔어요.", "추천 공고": "공고가 왔어요." }[top.news[0].kind];
  return `${top.company ? `${top.company} ` : ""}'${top.title.length > 24 ? `${top.title.slice(0, 24)}…` : top.title}' ${what}${posts.length > 1 ? ` 다른 소식도 ${posts.length - 1}개 있어요.` : ""}`;
}

/* 4. 물어봤을 때 ------------------------------------------------------------ */

const toSettings = [{ label: "메일 읽기 켜기", href: "/settings#mails" }];
export const needsLogin = () => assistant("메일로 온 공고는 로그인한 뒤 환경설정에서 메일 읽기를 켜면 볼 수 있어요.", { tone: "커리어 매니저", evidence: [{ label: "로그인", href: "/login" }] });

/** AI를 부르지 않고 답할 수 있으면 그 답. 아니면 null */
export function mailHere(text: string, mails: Mails): ChatMessage | null {
  if (!mails.ready) return assistant("지금은 메일을 읽을 수 없어요.", { tone: "커리어 매니저" });
  if (!mails.on) return assistant("메일 읽기가 꺼져 있어요. 켜면 채용 사이트가 보낸 메일에서 바뀐 공고와 마감, 새 공고를 찾아 드려요.", { tone: "커리어 매니저", evidence: toSettings });
  const items = newsOf(mails), posts = mailPosts(items);
  if (!posts.length) return assistant(mails.error ?? (mails.items.length || mails.mails?.length ? "메일로 온 공고는 모두 마감이 지났어요." : whyEmpty(mails)), { tone: "커리어 매니저" });
  if (!wantsList(text, posts)) return null;
  return listed(`${mails.error ? `${mails.error}\n전에 찾아 둔 소식이에요.` : mails.checking ? "지금 새 메일을 읽고 있어요. 지금까지 찾은 공고예요." : "메일에서 찾은 공고예요."} 최근 2주 동안 ${posts.length}개예요.`, items, mails);
}

const pages = new Map<string, string>();
/** 회사 채용 목록에서 찾은 공고의 글. 읽지 못하면 제목만 아는 공고로 남는다 */
export async function readPages(posts: MailPost[]): Promise<Map<string, string>> {
  await Promise.all(posts.filter((p) => p.page && !pages.has(p.page)).slice(0, MAX_FULL).map(async (p) => {
    try {
      const response = await fetch(`/api/job-import?url=${encodeURIComponent(p.page!)}`);
      if (response.ok) pages.set(p.page!, ((await response.json()) as ImportedJob).text);
    } catch { /* 제목만 알고 답한다 */ }
  }));
  return pages;
}

const day = (at: string | Date) => new Intl.DateTimeFormat("ko-KR", { month: "long", day: "numeric", timeZone: "Asia/Seoul" }).format(new Date(at));

/** 공고가 요구하는 경력 햇수. '3년 이상 → 5년 이상'이면 바뀐 뒤의 5년. 우대 사항의 햇수는 보지 않는다 */
export function askedYears(text: string): number | null {
  const lines = text.split(/\n\s*(?:우대|preferred|nice to have|bonus)/i)[0].split("\n").map((line) => line.split("→").at(-1)!);
  const found = lines.map((line) => line.match(/(\d{1,2})\s*년\s*(?:이상|차)/) ?? line.match(/(\d{1,2})\s*\+?\s*(?:or more\s*)?years/i)).find(Boolean);
  return found ? Number(found[1]) : null;
}
/** 메일의 경력 칸이 찾는 햇수. '경력 3년-8년'이면 3년, 신입도 받으면 없음 */
export function careerYears(career = ""): number | null {
  if (/신입|무관/.test(career)) return null;
  const range = career.match(/(?<![\d.])(\d{1,2})\s*년?\s*[-~–∼〜]\s*\d{1,2}\s*년/);
  return range ? Number(range[1]) : (career.match(/(?<![\d.])(\d{1,2})\s*년\s*↑/)?.slice(1).map(Number)[0] ?? askedYears(career));
}
/** 프로필의 총 경력. 적지 않았으면 0년이 아니라 모르는 것이라 견주지 않는다 */
export const knownYears = (p: Pick<CareerProfile, "totalYears" | "segment">): number | null => (yearsOf(p) === null ? null : p.totalYears);
/** 햇수는 AI가 자주 틀려서 코드가 견준다 */
function yearsLine(need: number | null, years: number | null): string {
  if (!need || years === null) return "";
  return `햇수 비교: 공고는 ${need}년 이상, 사용자의 총 경력은 ${years}년 → ${years >= need ? "채움" : `${Math.round((need - years) * 10) / 10}년 모자람`}`;
}

/** 서버에 보낼 글. 공고마다 하나씩. years는 프로필의 총 경력(모르면 null) */
export function mailDocs(posts: MailPost[], full: Map<string, string>, years: number | null, now = new Date()): RagDoc[] {
  return posts.slice(0, MAX_POSTS).map((p, i) => {
    const text = p.page && full.get(p.page), told = p.news.map((n) => n.change).join("\n");
    const asked = p.news.find((n) => n.career), about = [...new Set(p.news.map(facts).filter(Boolean))].join(" / ");
    return {
      id: `mail:${i}`, kind: "공고", pin: true, title: `${nameOf(p)} (${MAIL_LABEL})`.slice(0, 200),
      text: [...p.news.map((n) => `소식: ${n.kind}${n.change ? ` · ${n.change}` : ""} (${n.source}, ${day(n.received_at)}에 온 메일. 오늘은 ${day(now)})`),
        about && `메일에 적힌 조건: ${about}`,
        yearsLine((text ? askedYears(text) : null) ?? askedYears(told) ?? careerYears(asked?.career), years),
        text ? `공고 글 전체를 읽었음\n${text}` : "공고 글: 제목만 알고 있음. 위에 적힌 것 말고는 자격 요건을 모름"].filter(Boolean).join("\n").slice(0, 5800),
    };
  });
}

/** 서버의 답에 공고로 가는 길과, 제목만 보고 말한 공고라는 안내를 붙인다 */
export function fromMail(a: RagAnswer, ctx: ChatContext, posts: MailPost[], full: Map<string, string>): ChatMessage {
  const said = squash(a.answer ?? ""), cited = new Set(a.refs.map((r) => r.doc_id));
  const talked = posts.slice(0, MAX_POSTS).filter((p, i) => (said ? said.includes(squash(p.title)) : cited.has(`mail:${i}`)))
    .sort((p, q) => said.indexOf(squash(p.title)) - said.indexOf(squash(q.title))); // 답에서 말한 순서대로
  const only = talked.filter((p) => !p.page || !full.has(p.page));
  const base = fromServer({ ...a, answer: a.answer && a.answer.replaceAll(` (${MAIL_LABEL})`, "") }, ctx);
  const note = !only.length ? "" : `\n\n※ ${only.length === talked.length ? "" : `${only.map((p) => `'${p.title}'`).join(", ")}: `}제목만 보고 말한 거예요. 자격 요건까지 견주려면 공고 글을 넣어 주세요.`;
  const cut = posts.length > MAX_POSTS ? `\n\n※ 공고가 많아서 바뀐 공고, 마감이 가까운 공고, 최근에 온 공고 순서로 ${MAX_POSTS}개만 봤어요. 나머지는 홈의 '메일로 온 공고'에 있어요.` : "";
  return { ...base, text: base.text + note + cut, context: MAIL_LABEL, mail: true, evidence: talked.length ? [...linksOf(talked), ...(only.length ? [{ label: "공고 글 넣기", href: "/jobs/analyze" }] : [])] : base.evidence };
}
