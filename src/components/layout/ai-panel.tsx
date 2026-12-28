"use client";
import * as React from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowUp, ChevronDown, ExternalLink, FileInput, MessageCircleQuestion, Trash2, X } from "lucide-react";
import { callName } from "@/lib/my-workspace";
import { useUI } from "@/stores/ui";
import { useData, useMe, type ChatMessage } from "@/stores/data";
import { boldParts, contextFromPath, fromServer, respond, suggestions } from "@/features/ai-chat";
import { askDocs, careerDocs, trim } from "@/features/rag/docs";
import { ragAsk, ragError } from "@/features/rag/client";
import { asksList, listReply, mayBeReminder, parsedReply, parseReminder } from "@/features/backend/reminders";
import { actHere, cancelTargets, closeCard, closeChangeCards, mayChange, targetsOf, toneKey } from "@/features/sig-actions";
import { asksCheck, asksMail, followsMail, fromMail, mailDocs, mailHere, mailHint, mailPosts, mailTell, MAIL_ASK, needsLogin, newsOf, notYet, readPages, useMailTalk, wantsPick } from "@/features/mail-talk";
import { knownYears } from "@/features/career-years";
import { checkMails, mailsKey, readMails } from "@/features/backend/mails";
import { useMailNews } from "./use-mail-news";
import { SigOptions } from "./sig-options";
import { ReminderCard } from "@/components/reminders/reminder-card";
import { Sig } from "@/components/brand/sig";
import { Badge } from "@/components/ui/primitives";
import { cn, uid } from "@/lib/utils";
import { toast } from "sonner";

export const APPLY_EVENT = "ss:apply-to-doc";

export function AIChat({ compact }: { compact?: boolean }) {
  const path = usePathname();
  const query = useSearchParams();
  const contextKey = `${path}?${query.toString()}`;
  const closePanel = useUI((state) => state.setAiPanel);
  const { data, user } = useMe();
  const update = useData((s) => s.update);
  const ctx = React.useMemo(() => contextFromPath(path, data, new URLSearchParams(query.toString())), [path, data, query]);
  const [input, setInput] = React.useState("");
  const [typing, setTyping] = React.useState<false | "바로" | "찾는 중" | "알림" | "메일" | "깨우는 중">(false);
  const listRef = React.useRef<HTMLDivElement>(null);
  const draft = useUI((s) => s.aiDraft);
  const consume = useUI((s) => s.consumeDraft);
  const chat = data?.chat ?? [];
  const client = useQueryClient();
  const { account, mails: myMails, items: mailNews, untold, fresh: mailsFresh } = useMailNews(true);
  const tell = useMailTalk((s) => s.tell);
  const asked = React.useRef(false); // 이번에 연 창에서 이미 말을 걸었는지
  // 화면에 연 공고·기업·경력기술서만 질문과 같이 보낸다(rag/docs.ts askDocs). 그 화면에서만 함께 본다고 말한다
  const readsScreen = ctx.channel ? ctx.channel === "resume" : !!(ctx.jobId || ctx.companyId);

  const send = React.useCallback((text: string) => {
    if (!text.trim() || !data || typing) return;
    asked.current = true;
    const userId = data.userId;
    const u: ChatMessage = { id: uid("msg"), role: "user", text, at: new Date().toISOString(), context: ctx.label, contextKey };
    const before = data.chat.slice(-6).map((c) => ({ role: c.role, text: c.text.slice(0, 800) }));
    // 답을 기다리는 동안 데모 사용자를 바꿨으면 다른 사람의 대화에 넣지 않는다
    const reply = (a: ChatMessage) => {
      if (useData.getState().currentUserId === userId) update((dd) => ({ chat: [...dd.chat, { ...a, context: ctx.label, contextKey }].slice(-60) }));
      setTyping(false);
    };
    update((d) => ({ chat: [...d.chat, u].slice(-60) }));
    setInput("");
    const ask = () => ragAsk({ question: text.trim().slice(0, 500), documents: askDocs(text, ctx, data, path, window.location.search), history: before, screen: ctx.label }, () => setTyping("깨우는 중"), toneKey(data.settings.aiTone))
      .then((a) => reply(fromServer(a, ctx)));
    const fail = (error: unknown) => reply({ id: uid("msg"), role: "assistant", text: ragError(error), at: new Date().toISOString() });
    // 메일로 온 공고: 찾아 둔 소식과 내 경험을 함께 보고 답한다 (features/mail-talk.ts)
    const last = data.chat.at(-1);
    const aboutMail = asksMail(text) || (!!last?.mail && followsMail(text) && !mayBeReminder(text));
    const askMail = async (extra = false) => {
      if (!account) return reply(needsLogin());
      const queryKey = mailsKey(account);
      const mails = myMails?.example ? myMails : asksCheck(text) ? await checkMails() : await client.fetchQuery({ queryKey, queryFn: () => readMails(() => setTyping("깨우는 중")) });
      if (!mails.example && asksCheck(text)) client.setQueryData(queryKey, mails);
      const now = extra ? null : mailHere(text, mails), news = mails.on ? newsOf(mails) : [];
      if (now) { tell(account, news); return reply(now); }
      if (!news.length) return ask();
      setTyping(extra ? "찾는 중" : "메일");
      const posts = mailPosts(news), full = await readPages(posts), letters = mailDocs(posts, full, knownYears(data.profile));
      const mine = extra ? askDocs(text, ctx, data, path, window.location.search) : careerDocs(data.projects, data.profile);
      const answer = await ragAsk({ question: text.trim().slice(0, 500), documents: trim([...letters, ...mine]).slice(0, 60), history: before, screen: ctx.label, pick: wantsPick(text, posts) }, () => setTyping("깨우는 중"), toneKey(data.settings.aiTone));
      tell(account, news);
      reply(fromMail(answer, ctx, posts, full));
    };
    if (aboutMail) { setTyping("메일"); askMail().catch(fail); return; }
    // 알림 부탁: 할 일과 시각을 읽어 확인 카드를 보여 준다. 부탁이 아니면 평소처럼 답한다
    const answering = !!data.chat.at(-1)?.asksTime;
    const here = asksList(text) ? listReply(data.reminders) : actHere(text, data, update);
    const targets = targetsOf(data);
    if (!here && (answering || mayBeReminder(text) || mayChange(text, targets.length > 0))) {
      setTyping("알림");
      parseReminder(text, answering ? data.chat.slice(-2).map((c) => c.text) : [], targets, () => setTyping("깨우는 중"))
        .then(async (p) => {
          if (!p.wants) { setTyping("찾는 중"); return ask(); }
          if (useData.getState().currentUserId !== userId) { setTyping(false); return; }
          const picked = p.targets.map((i) => targets[i]).filter(Boolean);
          if (p.action === "cancel" && picked.length) { reply(await cancelTargets(picked, update)); return; }
          // 아직 누르지 않은 카드를 바꾸면 새 카드로 갈아 끼운다
          if (p.at && picked[0]?.messageId) update((d) => closeCard(d, picked[0].messageId!, "아래 내용으로 바꿨어요"));
          if (p.at && picked[0]?.reminder) update((d) => closeChangeCards(d, picked[0].reminder!.id));
          reply(parsedReply(p, picked[0]?.reminder?.id));
        })
        .catch(fail);
      return;
    }
    const local = here ?? respond(text, ctx, data, user.name);
    if (local) { setTyping("바로"); setTimeout(() => reply(local), 400); return; }
    setTyping("찾는 중");
    (last?.mail && account ? askMail(true) : ask()).catch(fail); // 메일 공고를 말한 바로 뒤의 질문에는 그 공고도 함께 보여 준다
  }, [account, client, contextKey, ctx, data, myMails, path, tell, typing, update, user.name]);

  React.useEffect(() => { if (draft && !typing) { const d = consume(); if (d) send(d); } }, [draft, typing, consume, send]);
  // 메일로 온 공고가 있으면 시그가 먼저 말한다. 이미 무언가 물어봤으면 다음에 열 때 말한다
  React.useEffect(() => {
    if (!account || !myMails || !mailsFresh || !untold.length || draft || typing || asked.current) return;
    const fresh = notYet(untold, useMailTalk.getState().told[account]);
    if (!fresh.length) return;
    tell(account, fresh);
    update((d) => ({ chat: [...d.chat, mailTell(fresh, myMails)].slice(-60) }));
  }, [account, draft, mailsFresh, myMails, tell, typing, untold, update]);
  const asks = mailNews.length ? [MAIL_ASK, ...suggestions(ctx)] : suggestions(ctx);
  React.useEffect(() => { listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" }); }, [chat.length, typing]);

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2 border-b border-border px-4 py-2.5">
        {readsScreen && <><span className="shrink-0 text-[11px] text-muted">보고 있는 화면</span>
          <Badge tone="primary" size="sm" className="max-w-[220px] truncate">{ctx.label}</Badge></>}
        <SigOptions onLeave={() => closePanel(false)} />
      </div>
      <div ref={listRef} className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4 scroll-thin">
        {chat.length === 0 && (
          <div className="flex flex-col pt-2">
            <div className="flex gap-2.5">
              <Sig size={28} mood="happy" className="mt-0.5 shrink-0" />
              <div className="max-w-[85%] rounded-[14px] border border-border bg-surface-2 px-3.5 py-2.5 text-[13.5px] leading-relaxed">
                안녕하세요, {callName(user.name)}님! 무엇을 도와드릴까요?{readsScreen && <> 지금 보고 있는 <b className="font-semibold">{ctx.label}</b> 내용도 함께 보고 답할게요.</>}
              </div>
            </div>
            <div className="mt-4 pl-[38px]">
              <div className="mb-1.5 text-[11px] font-medium text-muted">이런 걸 물어볼 수 있어요</div>
              <ul className="space-y-1.5">
                {asks.slice(0, 4).map((q) => (
                  <li key={q}>
                    <button type="button" onClick={() => send(q)} className="flex w-full items-center gap-2 rounded-[12px] border border-primary/25 bg-primary-surface/50 px-3 py-2 text-left text-[13px] text-primary transition hover:border-primary/50 hover:bg-primary-surface">
                      <MessageCircleQuestion className="size-3.5 shrink-0" />{q}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
        {chat.map((m) => (
          <div key={m.id} className={cn("flex gap-2.5", m.role === "user" && "flex-row-reverse")}>
            {m.role === "assistant" && <Sig size={28} mood="calm" className="mt-0.5 shrink-0" />}
            <div className={cn("max-w-[85%] rounded-[14px] px-3.5 py-2.5 text-[13.5px] leading-relaxed whitespace-pre-wrap", m.role === "user" ? "bg-primary text-primary-fg" : "border border-border bg-surface-2 text-fg")}>
              {m.context && m.context !== ctx.label && <p className="mb-1 text-[11px] opacity-75">{m.context}</p>}
              {m.role === "assistant" ? boldParts(m.text).map((part, i) => (i % 2 ? <b key={i} className="font-semibold">{part}</b> : part)) : m.text}
              {m.reminder && <ReminderCard messageId={m.id} reminder={m.reminder} />}
              {m.sources?.length ? (
                <details className="mt-2.5 rounded-[9px] bg-surface px-2.5 py-1.5 text-[12px] whitespace-normal">
                  <summary className="cursor-pointer font-medium text-fg-2">근거 문장 {m.sources.length}개 보기</summary>
                  <ul className="mt-1.5 space-y-1.5 pb-1">
                    {m.sources.map((x) => <li key={x.title + x.text} className="border-l-2 border-primary/40 pl-2 leading-relaxed"><b className="font-semibold">{x.title}</b><br /><span className="text-fg-2">{x.text}</span></li>)}
                  </ul>
                </details>
              ) : null}
              {(m.actions?.length || m.evidence?.length) ? (
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {m.contextKey === contextKey && path === "/studio/resume" && m.actions?.map((a) => (
                    <button key={a.label} onClick={() => { window.dispatchEvent(new CustomEvent(APPLY_EVENT, { detail: a.payload })); toast.success("현재 문서에 반영했어요.", { description: "경력기술서 편집 화면에서 확인할 수 있어요." }); }} className="inline-flex h-7 items-center gap-1 rounded-[7px] bg-primary px-2.5 text-[12px] font-medium text-primary-fg"><FileInput className="size-3.5" />{a.label}</button>
                  ))}
                  {m.evidence?.map((e) => {
                    const look = "inline-flex h-7 items-center gap-1 rounded-[7px] border border-border bg-surface px-2.5 text-[12px] text-fg-2 hover:text-fg";
                    return e.href.startsWith("http") // 채용 사이트의 공고나 받은 메일은 새 창으로
                      ? <a key={e.href} href={e.href} target="_blank" rel="noreferrer" className={look}><ExternalLink className="size-3" />{e.label}</a>
                      : <Link key={e.href} href={e.href} onClick={() => closePanel(false)} className={look}><ExternalLink className="size-3" />{e.label}</Link>;
                  })}
                </div>
              ) : null}
              {m.asks?.map((q) => <button key={q} type="button" disabled={!!typing} onClick={() => send(q)} className="mt-2 inline-flex min-h-8 items-center rounded-[9px] bg-primary px-3 py-1 text-left text-[12.5px] font-medium text-primary-fg disabled:opacity-50">{q}</button>)}
            </div>
          </div>
        ))}
        {typing && (
          <div className="flex items-center gap-2.5">
            <Sig size={28} mood="working" />
            <div role="status" className="flex items-center gap-1 rounded-[14px] border border-border bg-surface-2 px-3.5 py-3">
              {[0, 1, 2].map((i) => <span key={i} className="size-1.5 rounded-full bg-muted animate-pulse-dot" style={{ animationDelay: `${i * 0.18}s` }} />)}
              {typing !== "바로" && <span className="ml-1.5 text-[12px] text-muted">{typing === "깨우는 중" ? "서버를 깨우는 중이에요 (1분쯤)" : typing === "알림" ? "알림 시각을 읽는 중" : typing === "메일" ? "메일로 온 공고를 보는 중" : "내 자료에서 찾는 중"}</span>}
            </div>
          </div>
        )}
      </div>
      <div className="border-t border-border p-3">
        <div className={cn("mb-2 flex gap-1.5 overflow-x-auto scroll-thin", chat.length === 0 && "hidden")}>
          {asks.map((s) => (
            <button key={s} onClick={() => send(s)} className="h-7 shrink-0 rounded-full border border-border bg-surface px-2.5 text-[12px] text-fg-2 hover:border-primary hover:text-primary">{s}</button>
          ))}
        </div>
        <form onSubmit={(e) => { e.preventDefault(); send(input); }} className="flex items-end gap-2 rounded-[12px] border border-border bg-surface p-1.5 focus-within:border-primary focus-within:ring-4 focus-within:ring-[var(--ring)]">
          <textarea value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(input); } }} rows={compact ? 1 : 2} placeholder="시그에게 물어보세요" className="max-h-32 min-h-9 flex-1 resize-none bg-transparent px-2 py-1.5 text-[14px] placeholder:text-muted" style={{ outline: "none" }} aria-label="메시지 입력" />
          <button type="submit" disabled={!input.trim() || !!typing} className="inline-flex size-8 items-center justify-center rounded-[9px] bg-primary text-primary-fg disabled:opacity-40" aria-label="보내기"><ArrowUp className="size-4" /></button>
        </form>
        <div className="mt-2 flex items-center justify-between">
          <span className="text-[11px] text-muted">내 자료에서 찾아 AI가 답해요 · 대화는 서버에 저장 안 함</span>
          {chat.length > 0 && <button onClick={() => update(() => ({ chat: [] }))} className="inline-flex items-center gap-1 text-[11px] text-muted hover:text-fg"><Trash2 className="size-3" />대화 지우기</button>}
        </div>
      </div>
    </div>
  );
}

const HELLO_KEY = "ss-ai-hello-seen";

/** 처음 들어온 사람에게 한 번만 보이는 말풍선 (브라우저마다 한 번) */
function useHelloBubble(blocked: boolean) {
  const [show, setShow] = React.useState(false);
  React.useEffect(() => {
    if (blocked) return;
    let seen = true;
    try { seen = localStorage.getItem(HELLO_KEY) === "1"; } catch { /* 저장소를 못 쓰면 보여 주지 않는다 */ }
    if (seen) return;
    const t1 = setTimeout(() => setShow(true), 1600);
    const t2 = setTimeout(() => setShow(false), 11000);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, [blocked]);
  const dismiss = React.useCallback(() => {
    setShow(false);
    try { localStorage.setItem(HELLO_KEY, "1"); } catch { /* 무시 */ }
  }, []);
  return { show: show && !blocked, dismiss };
}

/** AI 매니저: 오른쪽 아래 보라색 버튼을 누르면 채팅 창이 뜬다 (휴대폰은 하단 메뉴의 AI 매니저 버튼, 창은 전체 화면) */
const onScroll = (cb: () => void) => { window.addEventListener("scroll", cb, { passive: true }); return () => window.removeEventListener("scroll", cb); };
/** 화면을 조금이라도 내렸는지. 내려서 읽는 동안에는 버튼을 얼굴만 남겨 다른 버튼을 덜 가린다 */
const useScrolled = () => React.useSyncExternalStore(onScroll, () => window.scrollY > 40, () => false);

/** 시그가 아직 말하지 않은 메일 공고 수 */
export const MailCount = ({ n }: { n: number }) => <span className="num absolute -top-1 -right-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full border-2 border-surface bg-error px-1 text-[10px] leading-none font-bold text-white" aria-hidden>{n > 9 ? "9+" : n}</span>;

/** 메일로 온 공고가 있으면 홈에서 한 번 보이는 말풍선. 휴대폰에서도 보인다 */
function useMailBubble() {
  const home = usePathname() === "/dashboard";
  const open = useUI((s) => s.aiPanelOpen);
  const { account, mails, untold, fresh: read } = useMailNews(home || open);
  const hint = useMailTalk((s) => s.hint);
  const known = useMailTalk((s) => (account ? s.hinted[account] : undefined));
  const fresh = notYet(untold, known);
  const show = home && !open && read && fresh.length > 0;
  const dismiss = React.useCallback(() => { if (account) hint(account, untold); }, [account, hint, untold]);
  React.useEffect(() => {
    if (!show) return;
    const timer = setTimeout(dismiss, 15_000);
    return () => clearTimeout(timer);
  }, [show, dismiss]);
  return { show, dismiss, text: show ? mailHint(fresh) : "", count: mailPosts(untold).length, example: !!mails?.example };
}

export function AIPanel() {
  const { aiPanelOpen, setAiPanel } = useUI();
  const { user } = useMe();
  const mail = useMailBubble();
  const hello = useHelloBubble(aiPanelOpen);
  const dismissHello = hello.dismiss;
  const small = useScrolled() && !aiPanelOpen;
  const panelRef = React.useRef<HTMLElement>(null);
  React.useEffect(() => {
    if (!aiPanelOpen) return;
    dismissHello(); // 한 번 열어 봤으면 말풍선은 다시 띄우지 않는다
    const origin = document.activeElement;
    panelRef.current?.querySelector<HTMLTextAreaElement>("textarea")?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && !e.defaultPrevented) setAiPanel(false); };
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("keydown", onKey); if (origin instanceof HTMLElement && origin.isConnected) origin.focus({ preventScroll: true }); };
  }, [aiPanelOpen, setAiPanel, dismissHello]);
  const launcher = "fixed right-6 bottom-6 z-[61] hidden items-center rounded-full bg-gradient-to-br from-[#7c6cf6] via-primary to-[#4338ca] text-white shadow-[0_12px_32px_-10px_rgba(79,70,229,0.75)] outline-offset-4 transition duration-200 hover:-translate-y-0.5 hover:shadow-[0_16px_36px_-10px_rgba(79,70,229,0.85)] active:translate-y-0 lg:inline-flex";
  return (
    <>
      {mail.show && (
        <div className="fixed inset-x-4 bottom-[calc(92px+env(safe-area-inset-bottom))] z-[49] mx-auto max-w-[340px] animate-slide-up lg:inset-x-auto lg:right-6 lg:bottom-[92px] lg:z-[61] lg:w-[320px]" role="status">
          <div className="relative rounded-[16px] border border-border bg-surface p-3.5 pr-9 shadow-pop">
            <button type="button" onClick={mail.dismiss} className="absolute top-2 right-2 rounded-[6px] p-1.5 text-muted hover:bg-surface-2 hover:text-fg" aria-label="메일 소식 닫기"><X className="size-3.5" /></button>
            <button type="button" onClick={() => { mail.dismiss(); setAiPanel(true); }} className="flex items-start gap-2.5 text-left">
              <Sig size={32} mood="wink" className="shrink-0" />
              <span className="text-[13px] leading-relaxed text-fg-2"><b className="font-semibold text-fg">{callName(user.name)}님, 메일로 공고 소식이 왔어요{mail.example && " (예시)"}</b><br />{mail.text} <span className="font-medium whitespace-nowrap text-primary">시그와 보기</span></span>
            </button>
            <span className="absolute -bottom-1.5 left-1/2 size-3 -translate-x-1/2 rotate-45 border-r border-b border-border bg-surface lg:right-10 lg:left-auto lg:translate-x-0" aria-hidden />
          </div>
        </div>
      )}
      {hello.show && !mail.show && (
        <div className="fixed right-6 bottom-[92px] z-[61] hidden w-[280px] animate-slide-up lg:block" role="status">
          <div className="relative rounded-[16px] border border-border bg-surface p-3.5 pr-8 shadow-pop">
            <button type="button" onClick={hello.dismiss} className="absolute top-2 right-2 rounded-[6px] p-1 text-muted hover:bg-surface-2 hover:text-fg" aria-label="안내 닫기"><X className="size-3.5" /></button>
            <button type="button" onClick={() => { hello.dismiss(); setAiPanel(true); }} className="flex items-start gap-2.5 text-left">
              <Sig size={32} mood="wink" className="shrink-0" />
              <span className="text-[13px] leading-relaxed text-fg-2"><b className="font-semibold text-fg">{callName(user.name)}님, 안녕하세요!</b><br />내 경험과 공고, 기업에 대해 무엇이든 물어보세요.</span>
            </button>
            <span className="absolute -bottom-1.5 right-10 size-3 rotate-45 border-r border-b border-border bg-surface" aria-hidden />
          </div>
        </div>
      )}
      <button
        type="button"
        onClick={() => setAiPanel(!aiPanelOpen)}
        aria-expanded={aiPanelOpen}
        aria-controls="ai-manager"
        aria-label={aiPanelOpen ? "AI 매니저 닫기" : mail.count ? `AI 매니저 열기, 메일로 온 공고 ${mail.count}개` : "AI 매니저 열기"}
        className={cn(launcher, aiPanelOpen ? "size-14 justify-center" : small ? "size-12 justify-center" : "h-14 gap-2.5 pr-5 pl-1.5")}
        title={small ? "AI 매니저" : undefined}
      >
        {aiPanelOpen ? (
          <ChevronDown className="size-6" />
        ) : (
          <>
            <span className={cn("relative flex items-center justify-center rounded-full bg-white", small ? "size-10" : "size-11")}>
              <Sig size={small ? 32 : 36} mood="happy" />
              {mail.count ? <MailCount n={mail.count} /> : <span className="absolute right-0 bottom-0.5 size-3 rounded-full border-2 border-white bg-success" aria-hidden />}
            </span>
            {!small && <span className="text-[15px] font-semibold tracking-[-0.01em]">AI 매니저</span>}
          </>
        )}
      </button>
      {aiPanelOpen && (
        <section
          id="ai-manager"
          ref={panelRef}
          role="dialog"
          aria-label="AI 매니저"
          className="fixed inset-0 z-[60] flex animate-slide-up flex-col overflow-hidden bg-surface shadow-pop sm:inset-auto sm:right-6 sm:bottom-24 sm:h-[min(660px,calc(100dvh-140px))] sm:w-[400px] sm:rounded-[22px] sm:border sm:border-border max-lg:sm:bottom-[88px]"
        >
          <div className="relative flex items-center gap-3 bg-gradient-to-br from-[#7c6cf6] via-primary to-[#4338ca] px-4 pt-4 pb-4 text-white">
            <span className="relative flex size-11 shrink-0 items-center justify-center rounded-full bg-white">
              <Sig size={36} mood="happy" />
              <span className="absolute right-0 bottom-0.5 size-3 rounded-full border-2 border-white bg-success" aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-[15px] font-semibold tracking-[-0.01em]">AI 매니저 시그</div>
              <div className="mt-0.5 text-[12px] text-white/75">내 경험으로 답하고, 일정도 챙겨요</div>
            </div>
            <button onClick={() => setAiPanel(false)} className="rounded-[8px] p-1.5 text-white/80 hover:bg-white/15 hover:text-white" aria-label="닫기"><X className="size-4" /></button>
          </div>
          <div className="min-h-0 flex-1"><AIChat /></div>
        </section>
      )}
    </>
  );
}
