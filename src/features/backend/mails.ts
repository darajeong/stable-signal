/** 채용 사이트가 보낸 알림 메일에서 고른 공고 소식 (backend/app/alert_mails.py). 로그인한 사람이 따로 켰을 때만 읽는다 */
import { api } from "./client";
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
  /** Gmail에서 그 메일을 여는 주소 */
  mail: string;
}
export interface Mails { /** 서버에 켜 두었는지 */ ready: boolean; /** 내가 켰는지 */ on: boolean; /** 메일을 읽는 채용 사이트. 옛 서버에는 없다 */ sites?: string[]; checked_at: string | null; error: string | null; items: MailNews[] }

/** 같은 브라우저에서 다른 계정으로 로그인해도 섞이지 않게 계정 id를 붙인다 */
export const mailsKey = (accountId: string | null) => ["alert-mails", accountId];
export const readMails = () => call<Mails>("mails");
export const checkMails = () => api<Mails>("mails/check", { method: "POST" });
export const stopMails = () => call<{ ok: boolean }>("mails", { method: "DELETE" });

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
