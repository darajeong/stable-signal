"use client";
/**
 * 자료 넣기 → 저절로 분석 → 프로젝트 만들기 (내 경험 화면과 내 프로필 '다른 파일에서 불러오기'가 같이 쓴다).
 * - 넣은 자료를 한 줄로 세워 차례로 읽는다(파일 → 노션 → 깃허브). 앞 자료에서 만든 프로젝트를 알고 읽어야 같은 경험을 또 만들지 않는다
 * - 긴 자료는 나눠서 같이 읽는다. 한 부분이 막히면 반으로 나눠 그 자리에서 다시 읽는다. 이미 읽은 부분은 표시(marks)를 보고 건너뛰어, 바뀐 것이 없으면 AI를 부르지 않는다
 * - 파일은 이 브라우저(IndexedDB)에만 저장하고 본문은 브라우저에서 꺼낸다. 링크는 features/read-link.ts가 읽는다
 * - 본문은 전화번호·이메일·주민등록번호·생년월일·성별을 가리고 AI에게 보낸다. 서버에 모델이 없을 때만 규칙으로 읽는다
 */
import * as React from "react";
import { fixJosa } from "@/lib/josa";
import { del as idbDel, get as idbGet, set as idbSet } from "idb-keyval";
import { toast } from "sonner";
import { create } from "zustand";
import type { CareerDocument, DocKind } from "@/types";
import { useData } from "@/stores/data";
import { canRead, extractTextFromFile, guessKind } from "@/lib/file-extract";
import { findDuplicate, isRead, joinAi, noProjects, partMark, READ_FORMAT, readDocument, splitText } from "@/features/ingest";
import { joinRepos, linkKind, MAX_TEXT, readLink, type LinkKind, type LinkText } from "@/features/read-link";
import { BackendError } from "@/features/backend/client";
import { hidePersonal, siteAi, siteAiError, type ReadAi } from "@/features/site-ai/client";
import { uid } from "@/lib/utils";

const NOT_READ = "글자를 읽을 수 있는 PDF나 Word(.docx)로 저장해서 다시 올려 주세요. 스캔한 PDF와 그림, 한글(HWP) 파일은 읽지 못해요.";
/** 한 자료를 나눈 부분 가운데 한 번에 같이 읽는 수 */
const TOGETHER = 4;
const KIND: Record<LinkKind, DocKind> = { notion: "Notion 링크", github: "GitHub 링크" };

/** 분석하는 중인 일. 다른 메뉴에 갔다 와도 이어서 보이게 화면 밖에 둔다. busy: 읽고 있는 자료, run: 몇 개 가운데 몇 개를 마쳤는지(part: 지금 자료를 얼마나 읽었는지 0~1) */
const useWork = create<{ busy: string[]; run: { done: number; total: number; part: number } | null }>(() => ({ busy: [], run: null }));
type Got = { made: number; merged: number } | { failed: true };
interface Job {
  id: string; order: number;
  /** 이미 다 읽은 자료를 다시 보는 것. 바뀐 것이 있을 때만 화면에 알린다 */ quiet: boolean;
  go: (progress: (part: number) => void) => Promise<Got | null>;
}
const queue: Job[] = [];
let reading = "", working: Promise<void> | null = null;

/** 줄 선 자료를 차례로 읽고, 다 끝나면 결과를 한 번만 알린다 */
async function work() {
  const sum = { made: 0, merged: 0, read: 0, failed: 0 };
  let done = 0;
  for (let job = queue.shift(); job; job = queue.shift()) {
    reading = job.id;
    let shown = false;
    const id = job.id, paint = (part: number) => { shown = true; useWork.setState({ busy: [id], run: { done, total: done + 1 + queue.filter((x) => !x.quiet).length, part } }); };
    if (!job.quiet) paint(0);
    const got = await job.go(paint).catch(() => null);
    reading = "";
    if (!shown) continue;
    done++;
    if (got && "failed" in got) sum.failed++;
    else if (got) { sum.read++; sum.made += got.made; sum.merged += got.merged; }
  }
  working = null;
  useWork.setState({ busy: [], run: null });
  const found = [sum.made && `새 프로젝트 ${sum.made}개`, sum.merged && `이미 있던 프로젝트 ${sum.merged}개에 내용 추가`].filter(Boolean).join(", ");
  if (sum.read) toast.success(`자료 ${sum.read}개를 분석했어요.`, { description: [found && `${found}.` || "프로젝트로 만들 내용은 없었어요. 학력과 강점은 경력기술서 쓰기에서, 자격증은 내 프로필에서 불러올 수 있어요.", sum.failed && `못 읽은 자료 ${sum.failed}개는 목록에서 이유를 확인해 주세요.`].filter(Boolean).join(" ") });
  else if (sum.failed) toast.error(`자료 ${sum.failed}개를 읽지 못했어요.`, { description: "올린 자료 목록에서 이유를 확인해 주세요." });
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
/** 다시 해도 되는 실패인지. 오늘 쓸 횟수를 다 썼거나(429) 로그인이 끝났으면 바로 다시 해도 똑같다 */
const canRetry = (error: unknown) => !(error instanceof BackendError) || error.status >= 500 || error.status === 408;
/**
 * 한 부분을 읽는다. 막히는 까닭은 대개 답이 길어 55초 안에 끝나지 않는 것이라, 같은 글을 또 보내지 않고 반으로 나눠 바로 다시 읽는다.
 * 짧은 글이면 잠깐 쉬었다가 다시 읽는다.
 */
export async function readPart(text: string, read: (text: string) => Promise<ReadAi | null>, tries = 2, rest = 3_000): Promise<ReadAi | null> {
  try { return await read(text); } catch (error) {
    if (!tries || !canRetry(error)) throw error;
    const halves = text.length > 1_500 ? splitText(text, Math.ceil(text.length * 0.6), 4) : [text];
    if (halves.length < 2) await pause(rest);
    const got: ReadAi[] = [];
    for (const half of halves) { const one = await readPart(half, read, tries - 1, rest * 2); if (one) got.push(one); }
    return got.length ? joinAi(got) : null;
  }
}

/** 몇 개씩 같이 한다. 하나가 실패해도 나머지는 끝까지 한다 */
async function pool<T, R>(items: T[], run: (item: T) => Promise<R>, onDone: (count: number) => void): Promise<({ ok: true; value: R } | { ok: false; error: unknown })[]> {
  const out: ({ ok: true; value: R } | { ok: false; error: unknown })[] = [];
  let next = 0, count = 0;
  const worker = async () => {
    while (next < items.length) {
      const at = next++;
      out[at] = await run(items[at]).then((value) => ({ ok: true as const, value }), (error: unknown) => ({ ok: false as const, error }));
      onDone(++count);
    }
  };
  await Promise.all(Array.from({ length: Math.min(TOGETHER, items.length) }, worker));
  return out;
}

export function useIngest() {
  const { busy, run } = useWork();
  const update = useData((s) => s.update);
  const current = React.useCallback(() => {
    const state = useData.getState();
    return state.update === update ? state.byUser[state.currentUserId] : undefined;
  }, [update]);
  const setDoc = React.useCallback((id: string, patch: Partial<CareerDocument>) => update((dd) => ({ documents: dd.documents.map((x) => (x.id === id ? { ...x, ...patch } : x)) })), [update]);

  /** 자료의 본문. 못 읽으면 왜 못 읽었는지. before: 깃허브에서 지난번에 읽은 저장소의 표시 */
  const textOf = React.useCallback(async (doc: CareerDocument, userId: string, before: string): Promise<LinkText> => {
    if (doc.url) {
      const mine = current()?.documents.map((x) => x.url && linkKind(x.url) === "github" ? new URL(x.url).pathname.split("/").filter(Boolean) : []).find((path) => path.length === 1)?.[0];
      return readLink(doc.url, before, mine).catch(() => ({ ok: false as const, reason: "지금은 이 링크를 읽지 못했어요. 한 시간쯤 뒤에 저절로 다시 읽을게요." }));
    }
    if (doc.extractedText?.trim()) return { ok: true, text: doc.extractedText };
    try {
      const file = await idbGet<Blob>(`ss-file-${userId}-${doc.id}`);
      if (!file) return { ok: false, reason: "이 브라우저에서 원본을 찾지 못했어요. 자료를 지우고 다시 올려 주세요." };
      const text = canRead(doc.name, doc.mime) ? await extractTextFromFile(new File([file], doc.name, { type: doc.mime })) : "";
      return text.trim() ? { ok: true, text: text.slice(0, MAX_TEXT) } : { ok: false, reason: NOT_READ };
    } catch { return { ok: false, reason: NOT_READ }; }
  }, [current]);

  /** 자료 하나를 읽고 프로젝트를 만든다. 바뀐 것이 없거나 그만뒀으면 null */
  const analyzeOne = React.useCallback(async (docId: string, progress: (part: number) => void): Promise<Got | null> => {
    const ud = current(), first = ud?.documents.find((x) => x.id === docId);
    if (!ud || !first?.inUse) return null;
    /** 읽는 동안 자료를 빼거나 사용자를 바꿨으면 그만둔다 */
    const still = () => { const now = current(); const doc = now?.documents.find((x) => x.id === docId); return now?.userId === ud.userId && doc?.inUse ? { now, doc } : null; };
    const checked = () => ({ checkedAt: new Date().toISOString() });
    // 읽는 방식이 같을 때만 지난번 표시를 믿는다. 방식이 바뀌었으면 처음부터 다시 읽는다
    const again = isRead(first) && first.format === READ_FORMAT, marks = again ? first.marks ?? [] : [];
    /** 다 읽어 둔 자료를 다시 보다가 막힌 것은 알리지 않는다. 읽어 둔 것은 그대로 쓸 수 있다 */
    const fail = (reason: string, tries?: number): Got | null => {
      if (!still()) return null;
      if (isRead(first) && !first.failed) { setDoc(docId, checked()); return null; }
      setDoc(docId, { failed: reason, tries, ...checked() });
      return { failed: true };
    };
    const got = await textOf(first, ud.userId, again && !first.failed ? first.stamp ?? "" : "");
    const read = still();
    if (!read) return null;
    if (!got.ok) return fail(got.reason);
    if ("same" in got) { setDoc(docId, { failed: undefined, ...checked() }); return null; }

    // 노션이 바빠서 이번에는 덜 읽혔으면, 지난번에 더 많이 읽은 것을 그대로 둔다
    if (again && got.more && (first.pages ?? 0) > (got.pages ?? 0)) { setDoc(docId, checked()); return null; }

    const parts = (got.parts ?? splitText(hidePersonal(got.text))).map((text) => hidePersonal(text)), fresh = parts.filter((text) => !marks.includes(partMark(text)));
    const text = again && got.parts ? joinRepos(got.parts, first.extractedText) : got.text;
    const body = { extractedText: text, failed: undefined, tries: undefined, ...(got.title && { title: got.title }), ...(got.stamp && { stamp: got.stamp }), ...(got.pages && { pages: got.pages, more: got.more }), ...checked() };
    if (!fresh.length) { setDoc(docId, body); return null; }
    progress(0.05);

    let ai: ReadAi | null = null, failed: string | undefined, tries: number | undefined, done = parts.filter((x) => marks.includes(partMark(x)));
    const certificate = first.kindByMe && first.kind === "자격증"; // 자격증이라고 직접 고른 자료에는 프로젝트가 없다
    if (!certificate) {
      const known = read.now.projects.slice(0, 60);
      // 파일 이름으로 짐작한 종류는 보내지 않는다. AI가 내용만 보고 고르게 한다
      const ask = { name: hidePersonal(got.title ?? first.name).slice(0, 300), kind: linkKind(first.url ?? "") === "github" ? KIND.github : first.kindByMe ? first.kind : "", known: known.map((p) => hidePersonal(p.name).slice(0, 200)) };
      const answers = await pool(fresh, (part) => readPart(part, (text) => siteAi<ReadAi>("read", { ...ask, text }, undefined, false)), (count) => progress(0.05 + 0.95 * count / fresh.length));
      const ok = answers.flatMap((x, i) => (x.ok && x.value ? [{ text: fresh[i], ai: x.value }] : [])), wrong = answers.find((x) => !x.ok);
      const again = (first.tries ?? 0) + 1, later = again < 3 ? "5분 뒤에 저절로 이어서 읽을게요." : "한 시간쯤 뒤에 저절로 다시 읽을게요.";
      const limit = wrong && !wrong.ok && wrong.error instanceof BackendError && wrong.error.status === 429 ? wrong.error.message : "";
      if (wrong && !wrong.ok && !ok.length) return limit ? fail(limit) : fail(`${siteAiError(wrong.error)} ${later}`, again);
      if (!ok.length && (first.url || isRead(first))) return fail(`지금은 AI가 쉬고 있어서 정리하지 못했어요. ${later}`, again);
      if (ok.length) {
        const joined = joinAi(ok.map((x) => x.ai));
        ai = { ...joined, projects: joined.projects.map((p) => ({ ...p, sameId: known[p.same ?? -1]?.id })) };
        done = [...done, ...ok.map((x) => x.text)];
        if (ok.length < fresh.length) {
          failed = limit ? `나머지 ${fresh.length - ok.length}부분은 아직 못 읽었어요. ${limit}` : `${fresh.length}부분 가운데 ${fresh.length - ok.length}부분은 여러 번 해 봐도 AI가 답하지 않았어요. ${later}`;
          tries = limit ? undefined : again;
        }
      }
    }
    const end = still();
    if (!end) return null;
    // 바뀐 부분만 읽었으면 전에 찾아 둔 프로필 정보도 남긴다
    const facts = ai && (done.length > fresh.length && end.doc.aiFacts ? joinAi([ai, { projects: [], profile: end.doc.aiFacts }]).profile : ai.profile);
    const guess = ai?.kind === "자격증" && ai.projects.length ? "기타" : ai?.kind;
    // 바뀐 부분만 읽었을 때는 그 부분만 보고 종류를 바꾸지 않는다
    const kind = guess && !end.doc.kindByMe && (!again || end.doc.kind === KIND.notion || end.doc.kind === KIND.github) ? guess : end.doc.kind;
    const aiFacts = facts && { ...end.doc.aiFacts, ...facts }; // 예전에 찾은 학력·회사 줄은 새로 정리할 때 견줘 보려고 남긴다
    const doc = { ...end.doc, ...body, kind, ...(aiFacts && { aiFacts }) }, at = new Date();
    const r = readDocument(end.now, doc, at, ai, again);
    const merged = new Map(r.merged.map((p) => [p.id, p]));
    // 다 읽지 못했으면 깃허브 표시를 남기지 않는다. 그래야 다음에 못 읽은 저장소까지 다시 본다
    setDoc(docId, { ...body, kind, failed, tries, ...(failed && { stamp: undefined }), ...(aiFacts && { aiFacts }), ...(ai && { format: ai.profile.strengths ? READ_FORMAT : READ_FORMAT - 1, marks: done.map(partMark) }), ...(doc.url ? { readAt: at.toISOString() } : { status: "분석 완료" as const }) });
    update((dd) => ({ projects: [...r.projects, ...dd.projects.map((p) => merged.get(p.id) ?? p)], readResults: [r.result, ...(dd.readResults ?? []).filter((x) => x.docId !== docId)].slice(0, 20) }));
    return { made: r.projects.length, merged: r.merged.length };
  }, [update, current, setDoc, textOf]);

  /** 자료를 읽을 줄에 세운다. 이미 줄에 있거나 읽는 중이면 또 세우지 않는다. 줄 선 자료를 모두 읽으면 끝난다 */
  const analyze = React.useCallback((ids: string[]): Promise<void> => {
    const docs = current()?.documents ?? [];
    for (const id of new Set(ids)) {
      const doc = docs.find((x) => x.id === id);
      if (!doc || id === reading || queue.some((x) => x.id === id)) continue;
      const order = !doc.url ? 0 : linkKind(doc.url) === "notion" ? 1 : 2;
      queue.push({
        id, order, quiet: isRead(doc) && doc.format === READ_FORMAT && !doc.failed,
        go: (progress) => analyzeOne(id, progress).catch(() => { setDoc(id, { failed: "읽다가 멈췄어요. 한 시간쯤 뒤에 저절로 다시 읽을게요.", checkedAt: new Date().toISOString() }); return { failed: true as const }; }),
      });
    }
    queue.sort((a, b) => a.order - b.order);
    if (!working && queue.length) working = work();
    return working ?? Promise.resolve();
  }, [analyzeOne, current, setDoc]);

  /** 파일을 넣고 바로 분석한다 */
  const uploadFiles = React.useCallback(async (files: FileList | File[]): Promise<string[]> => {
    const ud = current();
    if (!ud) return [];
    const ids: string[] = [];
    for (const f of Array.from(files)) {
      if (!current()) break;
      if (f.size > 20e6) { toast.error(`${f.name}: 20MB 이하 파일만 올릴 수 있어요.`); continue; }
      const dup = findDuplicate(current()?.documents ?? [], f.name, f.size);
      if (dup) { toast(fixJosa(`${f.name}은(는) 이미 올린 자료예요.`), { description: "내용이 바뀌었으면 이름을 바꿔 올려 주세요." }); ids.push(dup.id); continue; }
      const id = uid("doc");
      const doc: CareerDocument = { id, userId: ud.userId, name: f.name, kind: guessKind(f.name), size: f.size, mime: f.type || "application/octet-stream", uploadedAt: new Date().toISOString(), status: "분석 중", inUse: true, simulated: false };
      update((dd) => ({ documents: [doc, ...dd.documents] }));
      ids.push(id);
      const storageKey = `ss-file-${ud.userId}-${id}`;
      try { await idbSet(storageKey, f); } catch {
        setDoc(id, { status: "추출 실패", inUse: false });
        toast.error("브라우저에 원본을 저장하지 못했어요.", { description: f.name });
        continue;
      }
      const stopIfSwitched = async () => {
        if (current()) return false;
        // 이전 프로필에 등록한 원본은 유지하고, 삭제·초기화된 원본만 정리한다.
        if (useData.getState().byUser[ud.userId]?.documents.some(item => item.id === id)) {
          useData.setState(state => {
            const owner = state.byUser[ud.userId];
            if (!owner?.documents.some(item => item.id === id)) return state;
            return { byUser: { ...state.byUser, [ud.userId]: {
              ...owner, documents: owner.documents.map(item => item.id === id ? { ...item, status: "원본 보관" } : item),
            } } };
          });
        } else {
          try { await idbDel(storageKey); } catch { /* 브라우저 저장소 오류 */ }
        }
        return true;
      };
      if (await stopIfSwitched()) break;
      let text: string | undefined;
      try { text = canRead(f.name, f.type) ? await extractTextFromFile(f) : undefined; } catch { /* 아래에서 보관만 한다 */ }
      if (await stopIfSwitched()) break;
      if (text?.trim()) setDoc(id, { status: "원본 보관", extractedText: text.slice(0, MAX_TEXT) });
      else {
        setDoc(id, { status: "원본 보관", failed: NOT_READ });
        toast(`${f.name}: 보관만 했어요.`, { description: NOT_READ });
      }
    }
    await analyze(ids.filter((id) => current()?.documents.some((x) => x.id === id && x.status === "원본 보관" && !x.failed)));
    return ids;
  }, [update, setDoc, current, analyze]);

  /** 링크를 넣는다. 넣은 자료의 id, 못 넣었으면 null */
  const addLink = React.useCallback((url: string): string | null => {
    const typed = url.trim(), v = /^[\w-]+(\.[\w-]+)+(\/|$)/.test(typed) ? `https://${typed}` : typed;
    if (!/^https?:\/\/[^\s/]+\.[^\s/]+/.test(v)) { toast.error("주소를 통째로 붙여넣어 주세요.", { description: "https://로 시작하는 주소예요." }); return null; }
    const kind = linkKind(v);
    if (!kind) { toast.error("노션과 깃허브 링크만 읽을 수 있어요.", { description: "다른 사이트는 밖에서 읽지 못하게 막혀 있어요. PDF로 저장해서 위에 올려 주세요." }); return null; }
    const ud = current();
    if (!ud) return null;
    if (findDuplicate(ud.documents, v, 0)) { toast("이미 넣은 링크예요."); return null; }
    const id = uid("doc");
    update((dd) => ({ documents: [{ id, userId: dd.userId, name: v, kind: KIND[kind], size: 0, mime: "text/uri-list", uploadedAt: new Date().toISOString(), status: "링크", inUse: true, simulated: false, url: v }, ...dd.documents] }));
    return id;
  }, [update, current]);

  /** 이 자료에서만 온 프로젝트인지. 다른 자료에서도 나온 프로젝트는 그 자료가 남아 있으면 빼지 않는다 */
  const onlyFrom = React.useCallback((docId: string) => {
    const others = new Set((current()?.documents ?? []).filter((x) => x.id !== docId && x.inUse).map((x) => x.id));
    return (evidence: string[]) => evidence.includes(docId) && !evidence.some((id) => others.has(id));
  }, [current]);

  /** 자료 빼기. withProjects면 이 자료에서 만든 프로젝트도 제외한다 (지우지 않음) */
  const removeDoc = React.useCallback(async (doc: CareerDocument, withProjects: boolean) => {
    const ud = current(), only = onlyFrom(doc.id);
    update((dd) => ({
      documents: dd.documents.filter((x) => x.id !== doc.id),
      projects: withProjects ? dd.projects.map((p) => (only(p.evidence) ? { ...p, archived: true, fresh: false } : p)) : dd.projects,
      readResults: (dd.readResults ?? []).filter((r) => r.docId !== doc.id),
    }));
    try { if (ud) await idbDel(`ss-file-${ud.userId}-${doc.id}`); } catch { /* ignore */ }
  }, [update, current, onlyFrom]);

  /** 사용 켜기/끄기. 끄면 이 자료에서만 온 프로젝트를 제외하고(지우지 않음), 다시 켜면 돌려놓는다 */
  const toggleUse = React.useCallback((doc: CareerDocument, on: boolean) => {
    const only = onlyFrom(doc.id), hit = (evidence: string[]) => (on ? evidence.includes(doc.id) : only(evidence));
    const n = (current()?.projects ?? []).filter((p) => hit(p.evidence)).length;
    update((dd) => ({
      documents: dd.documents.map((x) => (x.id === doc.id ? { ...x, inUse: on } : x)),
      projects: dd.projects.map((p) => (hit(p.evidence) ? { ...p, archived: !on } : p)),
    }));
    toast(on ? "이 자료를 다시 써요." : n ? `이 자료와 프로젝트 ${n}개를 제외했어요.` : "이 자료를 제외했어요.", { description: on ? doc.title ?? doc.name : "지우지 않았어요. 다시 켜면 그대로 돌아와요." });
  }, [update, current, onlyFrom]);

  /** 자료 종류를 직접 고른다. 자격증이나 교육 자료로 바꾸면 이 자료에서만 온 프로젝트를 제외하고, 다른 종류로 되돌리면 다시 넣는다 */
  const setKind = React.useCallback((doc: CareerDocument, kind: DocKind) => {
    const only = onlyFrom(doc.id), was = noProjects(doc), now = noProjects({ kind, kindByMe: true }), mine = (current()?.projects ?? []).filter((p) => p.evidence.includes(doc.id));
    const moved = new Set(now && !was ? mine.filter((p) => !p.archived && only(p.evidence)).map((p) => p.id) : was && !now ? mine.filter((p) => p.archived).map((p) => p.id) : []);
    // 프로젝트를 찾지 않고 넘어간 자료였으면 처음부터 다시 읽는다
    const again = was && !now && !mine.length ? { format: undefined, marks: undefined, stamp: undefined, checkedAt: undefined } : {};
    update((dd) => ({
      documents: dd.documents.map((x) => (x.id === doc.id ? { ...x, kind, kindByMe: true, ...again } : x)),
      projects: moved.size ? dd.projects.map((p) => (moved.has(p.id) ? { ...p, archived: now } : p)) : dd.projects,
    }));
    if (now && moved.size) toast(`이 자료의 프로젝트 ${moved.size}개를 제외했어요.`, { description: "종류를 다시 바꾸면 그대로 돌아와요." });
    else if (moved.size) toast(`프로젝트 ${moved.size}개를 다시 넣었어요.`);
  }, [update, current, onlyFrom]);

  return { uploadFiles, addLink, removeDoc, analyze, toggleUse, setKind, onlyFrom, busy, run };
}
