/** 채용 사이트가 보낸 알림 메일에서 고른 공고 소식 (backend/app/alert_mails.py). 로그인한 사람이 따로 켰을 때만 읽는다 */
import { seoulDay, seoulDaysBetween } from "@/lib/schedule";
import { api, LAST_MAILS_KEY, wakeBackend } from "./client";
import { call } from "./reminders";

export interface MailNews {
  kind: "바뀜" | "마감 임박" | "새 공고"; company: string; title: string;
  /** 메일에 적힌 달라진 점이나 마감일. 메일에 없으면 빈 글 */
  change: string;
  /** 마감 날짜(YYYY-MM-DD). 메일에서 알 수 없으면 null */
  day?: string | null;
  /** 채용 사이트의 공고 주소. 메일에서 공고 번호를 찾지 못하면 null */
  link: string | null;
  /** 회사 채용 목록에서 찾은 같은 공고. 시그가 직접 지켜볼 수 있다 */
  found: { url: string; title: string } | null;
  source: string; received_at: string;
  /** 그 메일을 여는 주소. 네이버는 메일함을 연다(mailLabel) */
  mail: string;
}
/** 메일에 든 공고 하나. 지역·경력·마감은 메일에 적혀 있을 때만 있다 */
export interface MailPosting {
  company: string; title: string; place: string; career: string; deadline: string;
  /** 마감 날짜(YYYY-MM-DD). 날짜로 읽을 수 없으면 null */
  day: string | null;
  link: string | null; found: { url: string; title: string } | null;
  /** 고르지 않은 이유 */
  why?: string;
}
/** 공고가 든 메일 한 통과 그 안의 공고 모두 */
export interface MailGroup { source: string; received_at: string; /** 그 메일을 여는 주소. 네이버는 메일함을 연다(mailLabel) */ mail: string; postings: MailPosting[] }
/** 메일 한 통을 내 경력과 비교한 결과 (backend/app/mail_pick.py) */
export interface MailPick {
  id: string; source: string; received_at: string; /** 메일에 든 공고 수 */ total: number;
  decision: "고름" | "조용히" | "실패";
  /** 슬랙: null이면 보내지 않음, "보냄", "보내는 중", "보내지 못함(…)" */
  slack: string | null;
  best: MailPosting | null;
  /** from: 근거가 된 내 경험 이름. 희망 직무가 근거면 null */
  reasons: { from: string | null; text: string }[];
  checks: string[]; others: MailPosting[];
  /** 조용히 넘긴 이유 */
  why: string; mail: string;
}
/** 시험 알림(backend/app/mail_pick.py SAMPLE)의 단추를 누르면 보이는 예시. 회사와 공고는 모두 지어냈다 */
export const SAMPLE_PICK: MailPick = {
  id: "sample", source: "링크드인", received_at: "2027-01-04T00:00:00+09:00", total: 5, decision: "고름", slack: "보냄", why: "", mail: "",
  best: { company: "가상상점", title: "서비스 기획자", place: "서울", career: "경력 3년 이상", deadline: "1월 15일 마감", day: null, link: null, found: null },
  reasons: [{ from: null, text: "희망 직무로 고른 '서비스 기획'에 맞는 일이에요." }, { from: "멤버십 앱 개편", text: "가입 화면을 다시 기획한 경험이 앱 화면을 설계하는 이 일과 이어져요." }],
  checks: ["메일에는 자격 요건이 없어요. 공고 글을 넣으면 내 경력과 자세히 비교해 드려요."],
  others: [["가상무역", "해외 영업 담당자", "영업 직무예요."], ["가상은행", "서비스 기획 리드", "경력 10년 이상을 찾아요."], ["가상물류", "물류 기획", "희망 지역이 아니에요(부산)."], ["가상병원", "2027 상반기 채용", "제목만으로는 하는 일을 알 수 없어요."]]
    .map(([company, title, why]) => ({ company, title, why, place: "", career: "", deadline: "", day: null, link: null, found: null })),
};
export interface MailPicks { ready: boolean; /** 내가 동의하고 켰는지 */ on: boolean; saved_at: string | null; /** 아직 비교하는 중 */ working: boolean; /** 내 슬랙을 연결했는지 */ slack: boolean; picks: MailPick[]; quiet: MailPick[]; /** 공고가 들어 있지 않던 메일 수 */ empty: number }
/** 지원한 회사가 보낸 메일에서 고른 것 (backend/app/apply_mails.py). 메일에 적힌 글자 그대로이고, 없으면 빈 글 */
export interface ApplyMail {
  id: string; kind: "결과" | "면접" | "답장 필요" | "제출 필요" | "입사 안내" | "제안"; company: string; role: string;
  when: string; place: string; bring: string[]; due: string;
  /** 날짜(YYYY-MM-DD). 알 수 없으면 null */
  when_day: string | null; due_day: string | null;
  /** 메일에서 직접 확인할 것 */
  note: string; received_at: string; slack: string | null; mail: string;
}
export interface ApplyMails { ready: boolean; /** 내가 동의하고 켰는지 */ on: boolean; /** 내 슬랙을 연결했는지 */ slack: boolean; items: ApplyMail[] }
/** 이어 둔 메일함. email은 읽는 주소, error는 다시 이어야 하는 이유 */
export interface MailBox { ready: boolean; on: boolean; email: string | null; error: string | null }
export interface Mails { /** 로그인하지 않은 사람에게 보여 주는 예시 (features/example-home.ts) */ example?: boolean; /** 서버에 켜 두었는지 */ ready: boolean; /** 내가 켰는지 */ on: boolean; /** 메일을 읽는 채용 사이트. 옛 서버에는 없다 */ sites?: string[]; checked_at: string | null; error: string | null; items: MailNews[]; /** 옛 서버에는 없다 */ pick?: MailPicks; /** 옛 서버에는 없다 */ apply?: ApplyMails;
  /** 뒤에서 새 메일을 읽는 중 */ checking?: boolean; /** 최근 2주에 온 메일과 그 안의 공고. 새 메일부터. 옛 서버에는 없다 */ mails?: MailGroup[];
  /** 최근 2주에 읽은 채용 사이트 메일 수 */ read?: number; /** 읽는 주소. 둘이면 쉼표로 잇는다 */ email?: string | null;
  /** 메일함마다의 상태. 옛 서버에는 없다 */ boxes?: { gmail: MailBox; naver: MailBox } }

/** 같은 브라우저에서 다른 계정으로 로그인해도 섞이지 않게 계정 id를 붙인다 */
export const mailsKey = (accountId: string | null) => ["alert-mails", accountId];
export const readMails = (onWaking?: () => void) => call<Mails>("mails", undefined, onWaking);
export const checkMails = () => api<Mails>("mails/check", { method: "POST" });
/** on: 아직 읽는 다른 메일함이 있는지. 없으면 서버가 맡긴 경력 요약도 지웠다 */
export interface Left { ok: boolean; on?: boolean }
export const stopMails = () => call<Left>("mails", { method: "DELETE" });
/** 틀린 비밀번호를 되풀이하지 않게, 먼저 깨우고 한 번만 부른다 */
export async function connectNaver(name: string, password: string) {
  await wakeBackend();
  return api<Mails>("mails/naver", { method: "PUT", body: { name: name.trim(), password: password.trim() } });
}
export const disconnectNaver = () => call<Left>("mails/naver", { method: "DELETE" });
/** 네이버에 묻기 전에 알 수 있는 잘못. 없으면 null */
export function naverProblem(name: string, password: string): string | null {
  if (!/^[a-z0-9][a-z0-9_-]{2,39}(@naver\.com)?$/i.test(name.trim())) return "네이버 아이디를 확인해 주세요. @naver.com 앞부분만 넣으면 돼요.";
  if (!/^[a-z0-9]{8,40}$/i.test(password.replace(/[\s-]/g, ""))) return "앱 비밀번호가 아닌 것 같아요. 평소 쓰는 비밀번호 말고, 네이버가 만들어 준 앱 비밀번호를 넣어 주세요.";
  return null;
}
export const boxesOf = (mails: Mails): { gmail: MailBox; naver: MailBox } => mails.boxes ?? {
  gmail: { ready: mails.ready, on: mails.on, email: mails.email ?? null, error: null }, naver: { ready: false, on: false, email: null, error: null },
};
/** 네이버는 메일 한 통의 주소를 알 수 없어서 메일함을 연다 */
export const mailLabel = (url: string) => (url.startsWith("https://mail.naver.com") ? "네이버 메일 열기" : "메일 보기");
export const readPick = (id: string) => call<MailPick>(`mails/picks/${id}`);
export const sendPick = (id: string) => api<{ slack: string }>(`mails/picks/${id}/slack`, { method: "POST" });

/** 지원한 회사가 보낸 메일도 읽게 켠다. 최근 메일은 서버가 뒤에서 읽는다(checking) */
export async function startApply() {
  await wakeBackend();
  return api<Mails>("mails/apply", { method: "PUT" });
}
export const stopApply = () => call<{ ok: boolean }>("mails/apply", { method: "DELETE" });

export const APPLY_HEADS: Record<ApplyMail["kind"], string> = {
  결과: "지원 결과가 나왔어요", 면접: "면접 안내가 왔어요", "답장 필요": "메일에 답장이 필요해요", "제출 필요": "제출 안내가 왔어요", "입사 안내": "입사 안내가 왔어요", 제안: "제안이 왔어요",
};
/** 일시·장소·기한처럼 이름과 값으로 보여 줄 것. left: 며칠 남았는지, soon: 이틀 안인지 */
export function applyFacts(m: ApplyMail, today = seoulDay()): { name: string; value: string; left?: string; soon?: boolean }[] {
  const dated = (name: string, value: string, day: string | null) => {
    const left = day ? seoulDaysBetween(today, day) : -1;
    return { name, value, ...(left >= 0 && { left: left ? `D-${left}` : "오늘", soon: left <= 2 }) };
  };
  return [
    dated(m.kind === "입사 안내" ? "입사일" : "일시", m.when, m.when_day), { name: "장소", value: m.place }, { name: "준비할 것", value: m.bring.join(", ") },
    dated(m.kind === "제출 필요" ? "제출 기한" : "답장 기한", m.due, m.due_day),
  ].filter((fact) => fact.value);
}

const WORKING_MS = 4_000, IDLE_MS = 5 * 60_000;
/** 읽거나 비교하는 동안에는 자주, 아니면 5분마다 다시 묻는다. 화면을 보고 있을 때만 묻는다 */
export const askAgainIn = (mails?: Mails) => (mails?.checking || mails?.pick?.working ? WORKING_MS : mails?.on ? IDLE_MS : false);

const KEPT_MAILS = 10;
/** 지난번에 본 목록을 이 브라우저에 둔다. 홈을 열자마자 보여 주려는 것이고, 로그아웃하면 지운다(client.ts의 dropAccount) */
export function keepMails(account: string, mails: Mails) {
  const kept: Mails = { ...mails, checking: false, mails: mails.mails?.slice(0, KEPT_MAILS), pick: mails.pick && { ...mails.pick, working: false } };
  try { window.localStorage.setItem(LAST_MAILS_KEY, JSON.stringify({ account, mails: kept })); } catch { /* 자리가 없으면 다음에 열 때 기다렸다 보여 준다 */ }
}
export function lastMails(account: string): Mails | undefined {
  try {
    const kept = JSON.parse(window.localStorage.getItem(LAST_MAILS_KEY) ?? "null") as { account: string; mails: Mails } | null;
    return kept?.account === account ? kept.mails : undefined;
  } catch { return undefined; }
}

/** 메일에서 찾은 것이 없을 때, 왜 없는지 */
export function whyEmpty(mails: Mails): string {
  const { checked_at, checking, read, email } = mails, { naver } = boxesOf(mails);
  if (!checked_at) return checking ? "메일을 처음 확인하고 있어요. 1~2분쯤 걸려요." : "아직 메일을 확인하기 전이에요.";
  if (read) return `최근 2주 동안 온 채용 사이트 메일 ${read}통을 읽었는데, 그 안에 공고가 없었어요.`;
  return `${email ?? "연결한 메일함"}에는 최근에 채용 사이트가 보낸 메일이 없어요. ${naver.ready && !naver.on ? "공고 알림을 네이버로 받고 있다면 네이버 메일도 연결해 주세요." : "공고 알림을 어느 주소로 받고 있는지 확인해 주세요."}`;
}

/** 홈의 '마감 임박': 오늘부터 3일 뒤까지 마감되는 관심 공고 */
export const DUE_DAYS = 3;
const recent = (a: MailNews, b: MailNews) => Date.parse(b.received_at) - Date.parse(a.received_at);
/** 마감이 빠른 것부터. 지난 마감은 빼고, 메일에 날짜가 없으면 받은 지 3일까지만 둔다 */
export function dueSoon(items: MailNews[], today = seoulDay()): MailNews[] {
  const near = (item: MailNews) => {
    const left = item.day ? seoulDaysBetween(today, item.day) : DUE_DAYS + seoulDaysBetween(today, item.received_at);
    return left >= 0 && left <= DUE_DAYS;
  };
  return items.filter((item) => item.kind === "마감 임박" && near(item)).sort((a, b) => (a.day ?? "9999").localeCompare(b.day ?? "9999") || recent(a, b));
}
/** 내용이 바뀐 관심 공고. 마감이 지난 것은 뺀다 */
export const changedOf = (items: MailNews[], today = seoulDay()) => items.filter((item) => item.kind === "바뀜" && !(item.day && item.day < today)).sort(recent);

/** 소식 앞에 붙는 말. 날짜를 알면 며칠 남았는지 */
export function newsBadge(news: MailNews, today = seoulDay()): string {
  const left = news.kind === "마감 임박" && news.day ? seoulDaysBetween(today, news.day) : -1;
  return left < 0 ? news.kind : left ? `D-${left}` : "오늘 마감";
}
const dateText = (day: string) => `${Number(day.slice(5, 7))}월 ${Number(day.slice(8, 10))}일`;
/** 소식 아래에 붙는 한 줄 */
export function newsNote(news: MailNews): string {
  if (news.kind === "마감 임박") return news.day ? `${dateText(news.day)}에 마감돼요.` : news.change || "마감이 가까워요. 날짜는 메일에 없어서 공고에서 확인해 주세요.";
  return news.change || "무엇이 바뀌었는지는 메일에 없어요. 공고를 열어 확인해 주세요.";
}

/** 메일 여러 통에 든 공고를 한데 모은 것. 같은 공고가 여러 번 왔으면 가장 최근 메일의 것 하나만 둔다 */
export interface FoundPosting { posting: MailPosting; source: string; received_at: string; mail: string }
export function allPostings(groups: MailGroup[]): FoundPosting[] {
  const seen = new Map<string, FoundPosting>();
  for (const { postings, ...from } of groups) for (const posting of postings) {
    const key = posting.link ?? `${from.source} ${posting.company} ${posting.title}`.replace(/\s+/g, "");
    if (!seen.has(key)) seen.set(key, { ...from, posting });
  }
  return [...seen.values()];
}
/** 회사, 제목, 지역, 경력에서 찾는다. 낱말이 여럿이면 모두 든 것만. 마감이 지난 공고는 뒤로 보낸다 */
export function findPostings(all: FoundPosting[], q: string, source = "", today = seoulDay()): FoundPosting[] {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const over = ({ posting: { day } }: FoundPosting) => Number(!!day && day < today);
  return all.filter((x) => {
    const text = [x.posting.company, x.posting.title, x.posting.place, x.posting.career, x.source].join(" ").toLowerCase(), joined = text.replace(/\s+/g, "");
    return (!source || x.source === source) && words.every((w) => text.includes(w) || joined.includes(w));
  }).sort((a, b) => over(a) - over(b));
}

/** 둘러보기의 예시 공고는 이 사이트 안의 화면으로 이어진다 */
export const inSite = (link: string | null | undefined): link is string => !!link?.startsWith("/");
export const nameOf = (p: { company: string; title: string }) => [p.company, p.title].filter(Boolean).join(" · ");
/** 메일에 적혀 있던 지역·경력·마감만 */
export const factsOf = (p: MailPosting) => [p.place, p.career, p.deadline].filter(Boolean).join(" · ");
/** 슬랙으로 보냈는지 배지로. 보내지 않았으면 null */
export function slackState(slack: string | null): { label: string; tone: "success" | "warning" | "neutral"; done: boolean } | null {
  if (!slack) return null;
  if (slack === "보냄") return { label: "슬랙으로 보냄", tone: "success", done: true };
  return slack === "보내는 중" ? { label: "슬랙으로 보내는 중", tone: "neutral", done: false } : { label: "슬랙으로 못 보냄", tone: "warning", done: false };
}
