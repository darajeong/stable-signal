"use client";
/**
 * 말로 예약하는 알림 (backend/app/reminders.py)과 연결(구글·슬랙).
 * 사이트 안 알림은 이 브라우저가 띄우고, 캘린더·Gmail·슬랙은 서버가 맡는다. 서버에는 할 일 이름과 시각만 보낸다.
 */
import { uid } from "@/lib/utils";
import { workspaceDestination } from "@/lib/entry-navigation";
import type { ChatMessage, Reminder, ReminderChannel } from "@/stores/data";
import { noteMySlack } from "./alert-way";
import { api, BackendError, demoKey, wakeBackend } from "./client";

export interface Connections { google: { ready: boolean; email: string | null; gmail: boolean; calendar: boolean; /** 알림 메일 읽기(mails.ts). 옛 서버에는 없을 수 있다 */ mail_ready?: boolean; mail?: boolean }; /** 슬랙으로 받을 수 있는지(내 슬랙이나 팀 채널) */ slack: boolean; /** 내가 연결한 내 슬랙. 옛 서버에는 없을 수 있다 */ my_slack?: MySlack }
/** error: 연결했는데 슬랙이 더 받지 않는 이유. alerts: 저절로 오는 알림도 받겠다고 켰는지(옛 서버에는 없을 수 있다) */
export interface MySlack { ready: boolean; on: boolean; error: string | null; since: string | null; alerts?: boolean }
export interface Parsed { wants: boolean; action: "new" | "change" | "cancel" | "none"; /** 보낸 booked의 순서 */ targets: number[]; title: string; at: string | null; /** 할 일의 때만 말해서 두 시간 앞당겼다. 옛 서버에는 없을 수 있다 */ early?: boolean; channels: ReminderChannel[]; ask: string | null }
export interface ServerReminder { id: string; title: string; at: string; channels: ReminderChannel[]; results: Record<string, string>; status: string }

export const CHANNELS: { id: ReminderChannel; label: string }[] = [
  { id: "calendar", label: "구글 캘린더" }, { id: "gmail", label: "Gmail" }, { id: "slack", label: "슬랙" },
];

/** 서버가 자고 있으면 깨운 뒤 한 번 더 부른다. 다시 불러도 괜찮은 요청에만 쓴다 */
export async function call<T>(path: string, init?: Parameters<typeof api>[1], onWaking?: () => void): Promise<T> {
  try {
    return await api<T>(path, init);
  } catch (error) {
    if (!(error instanceof BackendError) || (error.status !== 502 && error.status !== 504)) throw error;
    await wakeBackend(onWaking);
    return api<T>(path, init);
  }
}
export const keyHeader = (): Record<string, string> => { const key = demoKey(); return key ? { "x-demo-key": key } : {}; };

export async function readConnections() {
  const got = await call<Connections>("connections", { headers: keyHeader() });
  noteMySlack(got.my_slack);
  return got;
}
export const parseReminder = (text: string, before: string[], booked: { title: string; at: string; channels: ReminderChannel[] }[], onWaking?: () => void) =>
  call<Parsed>("reminders/parse", { method: "POST", body: { text: text.trim().slice(0, 500), before, booked: booked.map(({ title, at, channels }) => ({ title, at, channels })) } }, onWaking);
export const listReminders = () => call<ServerReminder[]>("reminders");
export async function createReminder(title: string, at: string, channels: ReminderChannel[]) {
  await wakeBackend(); // 두 번 예약되지 않게, 먼저 깨우고 한 번만 부른다
  return api<ServerReminder>("reminders", { method: "POST", body: { title, at, channels }, headers: keyHeader() });
}
export const cancelReminder = (id: string) => api<{ ok: boolean; note: string | null }>(`reminders/${id}`, { method: "DELETE" });

// 구글 연결
const STATE_KEY = "ss-google-state";
const redirectUri = () => `${window.location.origin}/settings/google`;
const BACK_KEY = "ss-google-back";
const MAIL_KEY = "ss-google-mail";
/** back: 연결을 마치고 돌아올 화면. 없으면 환경설정. mail: 메일 읽기까지 허락받는다 */
export async function startGoogle(back?: string, mail = false) {
  if (back) window.sessionStorage.setItem(BACK_KEY, back); else window.sessionStorage.removeItem(BACK_KEY);
  const state = crypto.randomUUID();
  const { url } = await call<{ url: string }>("google/start", { method: "POST", body: { redirect_uri: redirectUri(), state, mail } });
  window.sessionStorage.setItem(STATE_KEY, state);
  if (mail) window.sessionStorage.setItem(MAIL_KEY, "1"); else window.sessionStorage.removeItem(MAIL_KEY);
  window.location.assign(url);
}
/** 연결을 마치고 돌아갈 화면. 한 번 읽으면 지운다 */
export function googleBack(): string {
  const back = workspaceDestination(window.sessionStorage.getItem(BACK_KEY));
  window.sessionStorage.removeItem(BACK_KEY);
  return back ?? "/settings#channels";
}
/** 메일 읽기를 켜려고 다녀온 길인지. 한 번 읽으면 지운다 */
export function askedMail(): boolean {
  const asked = window.sessionStorage.getItem(MAIL_KEY) === "1";
  window.sessionStorage.removeItem(MAIL_KEY);
  return asked;
}
/** 구글에서 돌아온 주소의 code를 한 번만 쓴다. 우리가 시작한 연결이 아니면 받지 않는다 */
export async function finishGoogle(search: string) {
  const query = new URLSearchParams(search);
  const state = window.sessionStorage.getItem(STATE_KEY);
  window.sessionStorage.removeItem(STATE_KEY);
  if (query.get("error")) throw new Error("구글 연결을 취소했어요.");
  const code = query.get("code");
  if (!code || !state || query.get("state") !== state) throw new Error("연결을 확인하지 못했어요. 환경설정에서 다시 눌러 주세요.");
  await wakeBackend();
  return api<Connections["google"]>("google/connect", { method: "POST", body: { code, redirect_uri: redirectUri() } });
}
/** 연결한 내 Gmail에서 메일 하나를 보낸다. 두 번 가지 않게, 먼저 깨우고 한 번만 부른다 */
export async function sendMail(mail: { to: string; subject: string; body: string }) {
  await wakeBackend();
  return api<{ ok: boolean }>("google/send", { method: "POST", body: mail });
}
/** on: 아직 읽는 다른 메일함(네이버)이 있는지 */
export const disconnectGoogle = () => call<{ ok: boolean; on?: boolean }>("google", { method: "DELETE" });

// 내 슬랙 연결 (backend/app/my_slack.py)
/** 확인 메시지가 두 번 가지 않게, 먼저 깨우고 한 번만 부른다 */
export async function connectSlack(url: string) {
  await wakeBackend();
  return api<MySlack>("slack/link", { method: "PUT", body: { url: url.trim() } });
}
/** 내 슬랙으로 시험 알림 하나. 두 번 보내지 않게 다시 부르지 않는다 */
export async function testSlack() {
  await wakeBackend();
  return api<{ ok: boolean }>("slack/test", { method: "POST" });
}
export const disconnectSlack = () => call<{ ok: boolean }>("slack/link", { method: "DELETE" });
const LIVE_SITE = "https://stable-signal.vercel.app";
/** 이름과 권한이 채워진 '슬랙 앱 만들기' 화면. 단추를 누르면 슬랙이 request_url로 신호를 보내서, 받아 주는 주소(api/slack)를 함께 적는다 */
export function slackAppLink(origin: string): string {
  const site = origin.startsWith("https://") ? origin : LIVE_SITE;
  const manifest = {
    display_information: { name: "Stable Signal 알림", description: "내 경력과 가장 잘 맞는 공고, 바뀐 공고, 마감과 면접을 알려 드려요." },
    features: { bot_user: { display_name: "Stable Signal", always_online: false } },
    oauth_config: { scopes: { bot: ["incoming-webhook"] } },
    settings: { interactivity: { is_enabled: true, request_url: `${site}/api/slack` }, org_deploy_enabled: false, socket_mode_enabled: false, token_rotation_enabled: false },
  };
  return `https://api.slack.com/apps?${new URLSearchParams({ new_app: "1", manifest_json: JSON.stringify(manifest) })}`;
}

/** 알림을 부탁하는 말일 수 있는지. 넉넉하게 잡고, 정말 부탁인지는 서버가 읽어서 정한다 */
export function mayBeReminder(text: string): boolean {
  if (/(알림|알람|리마인드|리마인더)/.test(text) && /(설정|예약|맞춰|보내|울리|오도록|오게|해\s?줘|해\s?주세요|걸어|등록|추가|넣어)/.test(text)) return true;
  if (/(캘린더|일정).{0,14}(등록|추가|넣어|잡아|적어)/.test(text)) return true;
  if (/(슬랙|지?메일|gmail)\s?(으로|로|에)\s.{0,60}(보내|알려|전해|남겨)\s?(줘|주|달|라)/i.test(text) || /하라고\s.{0,12}(보내|알려|전해)\s?(줘|주|달)/.test(text)) return true;
  return /(\d+\s*(시|분)|내일|모레|이따|오전|오후|아침|저녁).{0,20}(알려|말해|깨워|리마인드|보내)/.test(text) || /(슬랙|지?메일|gmail).{0,6}(보내|알려)/i.test(text);
}
export const asksList = (text: string) => /(예약|설정|맞춘?|등록)\S*\s?(알림|알람).{0,10}(보여|뭐|목록|있|확인)/.test(text);

const when = new Intl.DateTimeFormat("ko-KR", { month: "long", day: "numeric", weekday: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Seoul" });
export const whenText = (at: string) => when.format(new Date(at));
/** 한국 시각 ↔ datetime-local 칸 */
export const toInput = (at: string) => new Date(Date.parse(at) + 9 * 3600_000).toISOString().slice(0, 16);
export const fromInput = (value: string) => { const at = Date.parse(`${value}:00+09:00`); return Number.isFinite(at) ? new Date(at).toISOString() : null; };

export const isPast = (at: string) => Date.parse(at) <= Date.now();

/** 예약한 알림 한 줄. server면 id는 서버의 id, 아니면 이 브라우저의 id */
export interface BookedRow { id: string; title: string; at: string; status: string; server: boolean; channels: ReminderChannel[]; where: string; /** 보내지 못한 이유 */ failed: string }
/** 서버에 맡긴 것과 이 브라우저에만 있는 것을 한 목록으로. 늦은 시각부터 */
export function bookedRows(server: ServerReminder[], local: Reminder[] = []): BookedRow[] {
  return [
    ...server.filter((r) => r.status !== "취소함").map((r) => ({
      id: r.id, title: r.title, at: r.at, status: r.status, server: true, channels: r.channels,
      where: CHANNELS.filter((c) => r.channels.includes(c.id)).map((c) => c.label).join(", "),
      failed: Object.values(r.results).filter((x) => x.startsWith("보내지")).join(", "),
    })),
    ...local.filter((r) => !r.serverId && !r.shown).map((r) => ({ id: r.id, title: r.title, at: r.at, status: "예약됨", server: false, channels: [], where: "사이트", failed: "" })),
  ].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}
/** 고치거나 취소할 수 있는 것(가까운 것부터)과 이미 지난 것(최근 것부터) */
export const splitRows = (rows: BookedRow[]) => ({ waiting: rows.filter((r) => r.status === "예약됨").reverse(), past: rows.filter((r) => r.status !== "예약됨") });

/** 구글을 연결하지 않아도 쓸 수 있는 '캘린더에 추가' 주소. 누르면 구글 캘린더의 새 일정 화면이 채워진 채 열린다 */
export function calendarLink(title: string, at: string): string {
  const stamp = (ms: number) => new Date(ms).toISOString().replace(/[-:]|\.\d{3}/g, "");
  const start = Date.parse(at);
  return `https://calendar.google.com/calendar/render?${new URLSearchParams({ action: "TEMPLATE", text: title, dates: `${stamp(start)}/${stamp(start + 30 * 60_000)}` })}`;
}

export const assistant = (text: string, extra?: Partial<ChatMessage>): ChatMessage => ({ id: uid("msg"), role: "assistant", text, at: new Date().toISOString(), ...extra });

export function parsedReply(p: Parsed, replaces?: string): ChatMessage {
  if (!p.at) return assistant(p.ask ?? "언제 알려 드릴까요?", { asksTime: true });
  return assistant(replaces ? "이렇게 바꿀까요?" : p.early ? "준비할 시간이 있게 2시간 전으로 잡았어요. 이렇게 예약할까요?" : "이렇게 예약할까요?", { reminder: { title: p.title, at: p.at, channels: p.channels, state: "확인", replaces } });
}
export function listReply(reminders: Reminder[] = [], now = Date.now()): ChatMessage {
  const coming = reminders.filter((r) => !r.shown && Date.parse(r.at) > now).sort((a, b) => a.at.localeCompare(b.at));
  return assistant(coming.length ? `예약한 알림 ${coming.length}건이에요.\n${coming.map((r) => `• ${whenText(r.at)} · ${r.title}`).join("\n")}` : "예약한 알림이 없어요. '내일 오후 1시에 자소서 제출 알려줘'처럼 말해 보세요.",
    { evidence: [{ label: "예약한 알림 관리", href: "/settings#reminders" }] });
}
