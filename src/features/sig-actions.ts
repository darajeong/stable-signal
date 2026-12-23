/**
 * 시그 대화에서 바로 되는 일: 예약한 알림 바꾸기·취소하기, 일정과 새 소식 보기, 말투·연결.
 * 할 일과 시각을 읽는 일은 서버(backend/app/reminders.py)가 하고, 여기서는 이 브라우저의 기록만 다룬다.
 */
import { assistant, cancelReminder, createReminder, whenText } from "@/features/backend/reminders";
import { BackendError } from "@/features/backend/client";
import { COMPANIES } from "@/mocks/companies";
import { seoulDay } from "@/lib/schedule";
import { uid } from "@/lib/utils";
import { useData, type ChatMessage, type Reminder, type ReminderChannel, type Settings, type UserData } from "@/stores/data";

type Update = (change: (d: UserData) => Partial<UserData>) => void;
/** 바꾸거나 취소할 수 있는 알림. messageId는 아직 누르지 않은 확인 카드, reminder는 예약한 알림 */
export interface Target { title: string; at: string; channels: ReminderChannel[]; messageId?: string; reminder?: Reminder }

/** '그거'가 가리킬 순서: 방금 보여 준 확인 카드 → 최근에 예약한 것부터 */
export function targetsOf(data: Pick<UserData, "chat" | "reminders">, now = Date.now()): Target[] {
  const card = data.chat.filter((m) => m.reminder).at(-1);
  const draft = card?.reminder?.state === "확인" && !card.reminder.replaces ? [{ ...card.reminder, messageId: card.id }] : [];
  const booked = (data.reminders ?? []).filter((r) => !r.shown && Date.parse(r.at) > now).reverse().map((r) => ({ title: r.title, at: r.at, channels: r.channels ?? [], reminder: r }));
  return [...draft, ...booked].slice(0, 10);
}

/** 알림 하나를 예약하고 이 브라우저의 목록에도 남긴다. 기다리는 동안 데모 사용자를 바꿨으면 null (서버 예약은 관리 목록에 보인다) */
export async function bookReminder(title: string, at: string, channels: ReminderChannel[]): Promise<Reminder | null> {
  if (typeof Notification !== "undefined" && Notification.permission === "default") void Notification.requestPermission().catch(() => undefined);
  const owner = useData.getState().currentUserId;
  const made = channels.length ? await createReminder(title, at, channels) : null;
  if (useData.getState().currentUserId !== owner) return null;
  const reminder: Reminder = { id: uid("rem"), title, at, channels, serverId: made?.id };
  useData.getState().update((d) => ({ reminders: [...(d.reminders ?? []), reminder].slice(-50) }));
  return reminder;
}

/** 예약을 지우고 대화의 카드에도 이유를 남긴다 */
export const closeReminder = (d: UserData, id: string, note: string): Partial<UserData> => ({
  reminders: (d.reminders ?? []).filter((r) => r.id !== id),
  chat: d.chat.map((m) => (m.reminder?.reminderId === id ? { ...m, reminder: { ...m.reminder, state: "취소" as const, note } } : m)),
});
export const closeCard = (d: UserData, messageId: string, note: string): Partial<UserData> => ({
  chat: d.chat.map((m) => (m.id === messageId && m.reminder ? { ...m, reminder: { ...m.reminder, state: "취소" as const, note } } : m)),
});

/** 아직 누르지 않은 '알림 바꾸기' 카드를 닫는다. 같은 알림을 또 바꾸거나 취소할 때 */
export const closeChangeCards = (d: UserData, id: string): Partial<UserData> => ({
  chat: d.chat.map((m) => (m.reminder?.state === "확인" && m.reminder.replaces === id ? { ...m, reminder: { ...m.reminder, state: "취소" as const, note: "바꾸지 않았어요" } } : m)),
});

/** 서버에 맡긴 예약을 취소한다. 이미 보냈거나 없는 것은 넘어간다 */
export async function cancelOnServer(serverId?: string): Promise<string | null> {
  if (!serverId) return null;
  try {
    return (await cancelReminder(serverId)).note;
  } catch (error) {
    if (error instanceof BackendError && error.status === 404) return null;
    throw error;
  }
}

/** 새 예약이 된 뒤에 예전 알림을 지운다. 그래야 중간에 실패해도 알림이 사라지지 않는다. 사용자에게 보여 줄 말이 있으면 돌려준다 */
export async function dropReplaced(old: { id?: string; serverId?: string }): Promise<string | null> {
  try {
    const note = await cancelOnServer(old.serverId);
    if (old.id) useData.getState().update((d) => closeReminder({ ...d, ...closeChangeCards(d, old.id!) }, old.id!, "새 내용으로 바꿨어요"));
    return note;
  } catch {
    return "새로 예약했지만 예전 알림은 지우지 못했어요. 환경설정 › 알림에서 취소해 주세요.";
  }
}

export async function cancelTargets(targets: Target[], update: Update): Promise<ChatMessage> {
  const notes: string[] = [];
  for (const t of targets) {
    if (t.messageId) update((d) => closeCard(d, t.messageId!, "취소했어요"));
    if (!t.reminder) continue;
    update((d) => closeChangeCards(d, t.reminder!.id));
    const note = await cancelOnServer(t.reminder.serverId);
    if (note) notes.push(note);
    update((d) => closeReminder(d, t.reminder!.id, "취소했어요"));
  }
  return assistant([`알림을 취소했어요.\n${targets.map((t) => `• ${whenText(t.at)} · ${t.title}`).join("\n")}`, ...new Set(notes)].join("\n\n"));
}

/** 예약한 알림을 바꾸거나 취소하는 말일 수 있는지. 정말인지는 서버가 읽어서 정한다 */
export function mayChange(text: string, hasTarget: boolean): boolean {
  if (/(알림|알람).{0,12}(취소|삭제|지워|없애|바꿔|변경|옮겨|미뤄|당겨)/.test(text)) return true;
  if (!hasTarget) return false;
  if (/(슬랙|메일|gmail|캘린더).{0,8}(보내|알려|받|바꿔|해\s?줘|넣어)/i.test(text)) return true;
  return /(취소|삭제|지워|없애|바꿔|변경|옮겨|미뤄|미루|당겨|늦춰|수정)/.test(text) && /(그거|그건|그것|이거|방금|아까|예약|\d\s*(시|분|일)|내일|모레)|^\s*(취소|미뤄)/.test(text);
}

const shift = (day: string, days: number) => new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
const dayText = (day: string) => new Intl.DateTimeFormat("ko-KR", { month: "long", day: "numeric", weekday: "short", timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`));

/** "이번 주 일정 알려줘". 캘린더의 마감·면접과 예약한 알림을 날짜순으로 */
function scheduleReply(text: string, data: UserData, now: Date): ChatMessage | null {
  if (!/(일정|스케줄)/.test(text) || !/(알려|보여|뭐|있|정리|확인|어때|어떻게)/.test(text) || /오늘|\d\s*(시|분)|넣어|추가|등록|바뀌|변경/.test(text)) return null;
  const today = seoulDay(now);
  const left = 6 - ((new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7); // 일요일까지 남은 날
  const [name, from, to] = /다음\s?주/.test(text) ? ["다음 주", shift(today, left + 1), shift(today, left + 7)]
    : /내일/.test(text) ? ["내일", shift(today, 1), shift(today, 1)] : /모레/.test(text) ? ["모레", shift(today, 2), shift(today, 2)]
    : /이번\s?달/.test(text) ? ["이번 달", today, `${today.slice(0, 7)}-31`] : /이번\s?주/.test(text) ? ["이번 주", today, shift(today, left)] : ["앞으로 2주", today, shift(today, 14)];
  const all = [
    ...data.calendar.map((c) => ({ day: seoulDay(c.date), time: c.time ?? "", title: c.title })),
    ...(data.reminders ?? []).filter((r) => !r.shown).map((r) => ({ day: seoulDay(r.at), time: new Date(Date.parse(r.at) + 9 * 3_600_000).toISOString().slice(11, 16), title: `${r.title} (알림)` })),
  ].filter((x) => x.day >= today).sort((a, b) => `${a.day}${a.time}`.localeCompare(`${b.day}${b.time}`));
  const line = (x: (typeof all)[number]) => `• ${dayText(x.day)}${x.time ? ` ${x.time}` : ""} · ${x.title}`;
  const found = all.filter((x) => x.day >= from && x.day <= to);
  const next = all.find((x) => x.day > to);
  const body = found.length ? `${name} 일정 ${found.length}건이에요.\n\n${found.slice(0, 8).map(line).join("\n")}${found.length > 8 ? `\n그 밖에 ${found.length - 8}건` : ""}` : `${name}에는 일정이 없어요.${next ? `\n\n가장 가까운 일정이에요.\n${line(next)}` : ""}`;
  return assistant(body, { tone: "커리어 매니저", evidence: [{ label: "지원 현황", href: "/applications" }] });
}

/** "새 소식 있어?". 안 읽은 알림과 승인할 결과물 */
function newsReply(text: string, data: UserData): ChatMessage | null {
  if (!/새\s?(로운\s?)?(소식|알림)|(소식|알림)\s?(온\s?거\s?)?(있어|왔어|있나)/.test(text) || COMPANIES.some((c) => text.includes(c.name))) return null;
  const unread = data.notifications.filter((n) => !n.read);
  const waiting = data.approvals.filter((a) => a.status === "대기");
  const lines = [
    unread.length ? `안 읽은 소식 ${unread.length}건이에요.\n\n${unread.slice(0, 5).map((n) => `• ${n.title}\n  ${n.body}`).join("\n")}${unread.length > 5 ? `\n그 밖에 ${unread.length - 5}건` : ""}` : "안 읽은 새 소식은 없어요.",
    waiting.length ? `승인을 기다리는 결과물은 ${waiting.length}건이에요.\n${waiting.slice(0, 3).map((a) => `• ${a.title}`).join("\n")}` : "",
  ];
  return assistant(lines.filter(Boolean).join("\n\n"), { tone: "커리어 매니저", evidence: [{ label: "시그 레이더 열기", href: "/inbox" }, ...(waiting.length ? [{ label: "승인하기", href: "/inbox?tab=approvals" }] : [])] });
}

export const TONES: { id: Settings["aiTone"]; short: string; word: RegExp; key: string }[] = [
  { id: "기본(상황별)", short: "상황별", word: /기본|상황/, key: "" },
  { id: "따뜻한 선배", short: "따뜻하게", word: /따뜻|다정|부드럽|친절/, key: "warm" },
  { id: "담백한 전문가", short: "담백하게", word: /담백|전문가|간결/, key: "plain" },
  { id: "직설적인 코치", short: "직설적으로", word: /직설|코치|솔직|단호/, key: "direct" },
];
export const toneKey = (tone: Settings["aiTone"]) => TONES.find((t) => t.id === tone)?.key ?? "";

/** 이 브라우저에서 바로 답하거나 바꿀 수 있는 말. 아니면 null */
export function actHere(text: string, data: UserData, update: Update, now = new Date()): ChatMessage | null {
  if (/말투/.test(text) && /(바꿔|변경|해\s?줘|설정|말해)/.test(text)) {
    const tone = TONES.find((t) => t.word.test(text));
    if (!tone) return assistant(`어떤 말투로 바꿀까요? ${TONES.slice(1).map((t) => `'${t.id}'`).join(", ")} 중에서 "말투를 ${TONES[1].id}로 바꿔줘"처럼 말해 주세요.`);
    update((d) => ({ settings: { ...d.settings, aiTone: tone.id } }));
    return assistant(`말투를 '${tone.id}'로 바꿨어요. 다음 답부터 적용돼요.`);
  }
  if (/(슬랙|구글|메일|gmail|캘린더).{0,6}(연결|연동)/i.test(text)) return assistant("환경설정의 '알림'에서 연결할 수 있어요. 연결하면 알림을 예약할 때 바로 고를 수 있어요.", { evidence: [{ label: "연결하러 가기", href: "/settings#channels" }] });
  return scheduleReply(text, data, now) ?? newsReply(text, data);
}
