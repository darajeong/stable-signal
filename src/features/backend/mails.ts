/** 채용 사이트가 보낸 알림 메일에서 고른 공고 소식 (backend/app/alert_mails.py). 로그인한 사람이 따로 켰을 때만 읽는다 */
import { api, LAST_MAILS_KEY, wakeBackend } from "./client";
import { call } from "./reminders";

export interface MailNews {
  kind: "바뀜" | "마감 임박" | "새 공고"; company: string; title: string;
  /** 메일에 적힌 달라진 점이나 마감일. 메일에 없으면 빈 글 */
  change: string;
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
export interface MailPicks { ready: boolean; /** 내가 동의하고 켰는지 */ on: boolean; saved_at: string | null; /** 아직 비교하는 중 */ working: boolean; /** 내 슬랙을 연결했는지 */ slack: boolean; picks: MailPick[]; quiet: MailPick[]; /** 공고가 들어 있지 않던 메일 수 */ empty: number }
/** 이어 둔 메일함. email은 읽는 주소, error는 다시 이어야 하는 이유 */
export interface MailBox { ready: boolean; on: boolean; email: string | null; error: string | null }
export interface Mails { /** 서버에 켜 두었는지 */ ready: boolean; /** 내가 켰는지 */ on: boolean; /** 메일을 읽는 채용 사이트. 옛 서버에는 없다 */ sites?: string[]; checked_at: string | null; error: string | null; items: MailNews[]; /** 옛 서버에는 없다 */ pick?: MailPicks;
  /** 뒤에서 새 메일을 읽는 중 */ checking?: boolean; /** 최근 2주에 온 메일과 그 안의 공고. 새 메일부터. 옛 서버에는 없다 */ mails?: MailGroup[];
  /** 최근 2주에 읽은 채용 사이트 메일 수 */ read?: number; /** 읽는 주소. 둘이면 쉼표로 잇는다 */ email?: string | null;
  /** 메일함마다의 상태. 옛 서버에는 없다 */ boxes?: { gmail: MailBox; naver: MailBox } }

/** 같은 브라우저에서 다른 계정으로 로그인해도 섞이지 않게 계정 id를 붙인다 */
export const mailsKey = (accountId: string | null) => ["alert-mails", accountId];
export const readMails = () => call<Mails>("mails");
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

const ORDER: MailNews["kind"][] = ["바뀜", "마감 임박", "새 공고"];
/** 바뀐 것, 마감, 새 공고 순서로. 같은 종류는 최근 메일부터 */
export const sortNews = (items: MailNews[]) =>
  [...items].sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) || Date.parse(b.received_at) - Date.parse(a.received_at));

/** 소식 아래에 붙는 한 줄 */
export function newsNote(news: MailNews): string {
  if (news.change) return news.change;
  if (news.kind === "바뀜") return "무엇이 바뀌었는지는 메일에 없어요. 공고를 열어 확인해 주세요.";
  return news.kind === "마감 임박" ? "마감이 가까워요." : "관심 기업이나 저장한 조건에 맞는 새 공고예요.";
}

export const nameOf = (p: { company: string; title: string }) => [p.company, p.title].filter(Boolean).join(" · ");
/** 메일에 적혀 있던 지역·경력·마감만 */
export const factsOf = (p: MailPosting) => [p.place, p.career, p.deadline].filter(Boolean).join(" · ");
/** 슬랙으로 보냈는지 배지로. 보내지 않았으면 null */
export function slackState(slack: string | null): { label: string; tone: "success" | "warning" | "neutral"; done: boolean } | null {
  if (!slack) return null;
  if (slack === "보냄") return { label: "슬랙으로 보냄", tone: "success", done: true };
  return slack === "보내는 중" ? { label: "슬랙으로 보내는 중", tone: "neutral", done: false } : { label: "슬랙으로 못 보냄", tone: "warning", done: false };
}
