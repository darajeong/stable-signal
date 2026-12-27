"use client";
/**
 * 자료 넣기 → [분석하기] → 프로젝트 만들기 (내 경험 화면과 내 프로필 '다른 파일에서 불러오기'가 같이 쓴다).
 * - 넣을 때는 저장만 한다. [분석하기]를 누르면 아직 분석하지 않은 자료를 세 개씩 동시에 읽는다. 이미 분석한 자료는 건너뛴다
 * - 파일은 이 브라우저(IndexedDB)에만 저장하고 본문은 브라우저에서 꺼낸다. 링크는 features/read-link.ts가 읽는다
 * - 본문은 전화번호·이메일·주민등록번호를 가리고 AI에게 보낸다. 서버에 모델이 없을 때만 규칙으로 읽는다
 */
import * as React from "react";
import { fixJosa } from "@/lib/josa";
import { del as idbDel, get as idbGet, set as idbSet } from "idb-keyval";
import { toast } from "sonner";
import { create } from "zustand";
import type { CareerDocument, DocKind } from "@/types";
import { useData } from "@/stores/data";
import { canRead, extractTextFromFile, guessKind } from "@/lib/file-extract";
import { findDuplicate, joinAi, readDocument, splitText } from "@/features/ingest";
import { linkKind, MAX_TEXT, readLink } from "@/features/read-link";
import { hidePersonal, siteAi, siteAiError, type ReadAi } from "@/features/site-ai/client";
import { uid } from "@/lib/utils";

const NOT_READ = "글자를 읽을 수 있는 PDF나 Word(.docx)로 저장해서 다시 올려 주세요. 스캔한 PDF와 그림, 한글(HWP) 파일은 읽지 못해요.";
/** 한 번에 같이 읽는 자료 수 */
const TOGETHER = 3;
const KIND: Record<ReturnType<typeof linkKind>, DocKind> = { notion: "Notion 링크", github: "GitHub 링크", portfolio: "포트폴리오" };

/** 분석하는 중인 일. 다른 메뉴에 갔다 와도 이어서 보이게 화면 밖에 둔다. busy: 읽고 있는 자료, run: 몇 개 가운데 몇 개를 마쳤는지 */
const useWork = create<{ busy: string[]; run: { done: number; total: number } | null }>(() => ({ busy: [], run: null }));

export function useIngest() {
  const { busy, run } = useWork();
  const update = useData((s) => s.update);
  const current = React.useCallback(() => {
    const state = useData.getState();
    return state.update === update ? state.byUser[state.currentUserId] : undefined;
  }, [update]);
  const setDoc = React.useCallback((id: string, patch: Partial<CareerDocument>) => update((dd) => ({ documents: dd.documents.map((x) => (x.id === id ? { ...x, ...patch } : x)) })), [update]);

  /** 자료의 본문. 못 읽으면 왜 못 읽었는지 */
  const textOf = React.useCallback(async (doc: CareerDocument, userId: string): Promise<{ text: string; title?: string } | { reason: string }> => {
    if (doc.url) {
      const got = await readLink(doc.url).catch(() => ({ ok: false as const, reason: "지금은 이 링크를 읽지 못했어요. 잠시 뒤 다시 해 주세요." }));
      return got.ok ? { text: got.text, title: got.title } : { reason: got.reason };
    }
    if (doc.extractedText?.trim()) return { text: doc.extractedText };
    try {
      const file = await idbGet<Blob>(`ss-file-${userId}-${doc.id}`);
      if (!file) return { reason: "이 브라우저에서 원본을 찾지 못했어요. 자료를 지우고 다시 올려 주세요." };
      const text = canRead(doc.name, doc.mime) ? await extractTextFromFile(new File([file], doc.name, { type: doc.mime })) : "";
      return text.trim() ? { text: text.slice(0, MAX_TEXT) } : { reason: NOT_READ };
    } catch { return { reason: NOT_READ }; }
  }, []);

  /** 자료 하나를 읽고 프로젝트를 만든다. 결과 카드 한 장을 남긴다 */
  const analyzeOne = React.useCallback(async (docId: string): Promise<{ made: number; merged: number } | null> => {
    const ud = current(), first = ud?.documents.find((x) => x.id === docId);
    if (!ud || !first?.inUse) return null;
    /** 읽는 동안 자료를 빼거나 사용자를 바꿨으면 그만둔다 */
    const still = () => { const now = current(); const doc = now?.documents.find((x) => x.id === docId); return now?.userId === ud.userId && doc?.inUse ? { now, doc } : null; };
    const fail = (reason: string) => { if (still()) setDoc(docId, { failed: reason }); return null; };
    const got = await textOf(first, ud.userId);
    const read = still();
    if (!read) return null;
    if ("reason" in got) return fail(got.reason);
    const body = { extractedText: got.text, failed: undefined, ...(got.title && { title: got.title }) };
    setDoc(docId, body);
    let ai: ReadAi | null = null;
    if (first.kind !== "자격증") {
      const known = read.now.projects.slice(0, 60);
      const ask = { name: hidePersonal(got.title ?? first.name).slice(0, 300), kind: first.kind, known: known.map((p) => hidePersonal(p.name).slice(0, 200)) };
      try {
        const parts = await Promise.all(splitText(hidePersonal(got.text)).map((text) => siteAi<ReadAi>("read", { ...ask, text })));
        if (parts.every((p) => p !== null)) ai = joinAi(parts as ReadAi[]);
      } catch (error) { return fail(`${siteAiError(error)} 잠시 뒤 다시 해 주세요.`); }
      if (!ai && first.url) return fail("지금은 AI가 쉬고 있어서 링크를 정리하지 못했어요.");
      if (ai) ai = { ...ai, projects: ai.projects.map((p) => ({ ...p, sameId: known[p.same ?? -1]?.id })) };
    }
    const end = still();
    if (!end) return null;
    const doc = { ...end.doc, ...body, ...(ai && { aiFacts: ai.profile }) };
    const r = readDocument(end.now, doc, new Date(), ai);
    const merged = new Map(r.merged.map((p) => [p.id, p]));
    setDoc(docId, { ...(ai && { aiFacts: ai.profile }), ...(doc.url ? { readAt: new Date().toISOString() } : { status: "분석 완료" as const }) });
    update((dd) => ({ projects: [...r.projects, ...dd.projects.map((p) => merged.get(p.id) ?? p)], readResults: [r.result, ...(dd.readResults ?? []).filter((x) => x.docId !== docId)].slice(0, 20) }));
    return { made: r.projects.length, merged: r.merged.length };
  }, [update, current, setDoc, textOf]);

  /** 여러 자료를 한 번에. 끝나면 결과를 한 번만 알린다 */
  const analyze = React.useCallback(async (ids: string[]) => {
    if (useWork.getState().run || !ids.length) return;
    const left = [...new Set(ids)], sum = { made: 0, merged: 0, read: 0, failed: 0 };
    useWork.setState({ run: { done: 0, total: left.length } });
    const worker = async () => {
      for (let id = left.shift(); id; id = left.shift()) {
        const docId = id;
        useWork.setState((w) => ({ busy: [...w.busy, docId] }));
        const r = await analyzeOne(docId).catch(() => null);
        useWork.setState((w) => ({ busy: w.busy.filter((x) => x !== docId), run: w.run && { ...w.run, done: w.run.done + 1 } }));
        if (r) { sum.read++; sum.made += r.made; sum.merged += r.merged; } else if (current()?.documents.some((x) => x.id === docId && x.failed)) sum.failed++;
      }
    };
    await Promise.all(Array.from({ length: Math.min(TOGETHER, left.length) }, worker));
    useWork.setState({ run: null });
    const found = [sum.made && `새 프로젝트 ${sum.made}개`, sum.merged && `이미 있던 프로젝트 ${sum.merged}개에 내용 추가`].filter(Boolean).join(", ");
    if (sum.read) toast.success(`자료 ${sum.read}개를 분석했어요.`, { description: [found || "프로젝트로 만들 내용은 없었어요. 학력·자격증 같은 정보는 내 프로필에서 불러올 수 있어요.", sum.failed && `못 읽은 자료 ${sum.failed}개는 목록에서 이유를 확인해 주세요.`].filter(Boolean).join(" ") });
    else if (sum.failed) toast.error(`자료 ${sum.failed}개를 읽지 못했어요.`, { description: "올린 자료 목록에서 이유를 확인해 주세요." });
  }, [analyzeOne, current]);

  /** 파일을 넣는다. now면 넣자마자 분석까지 한다 */
  const uploadFiles = React.useCallback(async (files: FileList | File[], { now = false } = {}): Promise<string[]> => {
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
    if (now) await analyze(ids.filter((id) => current()?.documents.some((x) => x.id === id && x.status === "원본 보관" && !x.failed)));
    return ids;
  }, [update, setDoc, current, analyze]);

  /** 링크를 넣는다. 넣은 자료의 id, 못 넣었으면 null */
  const addLink = React.useCallback((url: string): string | null => {
    const typed = url.trim(), v = /^[\w-]+(\.[\w-]+)+(\/|$)/.test(typed) ? `https://${typed}` : typed;
    if (!/^https?:\/\/[^\s/]+\.[^\s/]+/.test(v)) { toast.error("주소를 통째로 붙여넣어 주세요.", { description: "https://로 시작하는 주소예요." }); return null; }
    const ud = current();
    if (!ud) return null;
    if (findDuplicate(ud.documents, v, 0)) { toast("이미 넣은 링크예요."); return null; }
    const id = uid("doc");
    update((dd) => ({ documents: [{ id, userId: dd.userId, name: v, kind: KIND[linkKind(v)], size: 0, mime: "text/uri-list", uploadedAt: new Date().toISOString(), status: "링크", inUse: true, simulated: false, url: v }, ...dd.documents] }));
    return id;
  }, [update, current]);

  /** 이 자료에서만 온 프로젝트인지. 다른 자료에서도 나온 프로젝트는 그 자료가 남아 있으면 빼지 않는다 */
  const onlyFrom = React.useCallback((docId: string) => {
    const others = new Set((current()?.documents ?? []).filter((x) => x.id !== docId && x.inUse).map((x) => x.id));
    return (evidence: string[]) => evidence.includes(docId) && !evidence.some((id) => others.has(id));
  }, [current]);

  /** 자료 빼기. withProjects면 이 자료에서 만든 프로젝트도 '적용 안 함'으로 뺀다 (지우지 않음) */
  const removeDoc = React.useCallback(async (doc: CareerDocument, withProjects: boolean) => {
    const ud = current(), only = onlyFrom(doc.id);
    update((dd) => ({
      documents: dd.documents.filter((x) => x.id !== doc.id),
      projects: withProjects ? dd.projects.map((p) => (only(p.evidence) ? { ...p, archived: true, fresh: false } : p)) : dd.projects,
      readResults: (dd.readResults ?? []).filter((r) => r.docId !== doc.id),
    }));
    try { if (ud) await idbDel(`ss-file-${ud.userId}-${doc.id}`); } catch { /* ignore */ }
  }, [update, current, onlyFrom]);

  /** 사용 켜기/끄기. 끄면 이 자료에서만 온 프로젝트를 '적용 안 함'으로 빼고(지우지 않음), 다시 켜면 돌려놓는다 */
  const toggleUse = React.useCallback((doc: CareerDocument, on: boolean) => {
    const only = onlyFrom(doc.id), hit = (evidence: string[]) => (on ? evidence.includes(doc.id) : only(evidence));
    const n = (current()?.projects ?? []).filter((p) => hit(p.evidence)).length;
    update((dd) => ({
      documents: dd.documents.map((x) => (x.id === doc.id ? { ...x, inUse: on } : x)),
      projects: dd.projects.map((p) => (hit(p.evidence) ? { ...p, archived: !on } : p)),
    }));
    toast(on ? `${doc.title ?? doc.name} 사용으로 바꿨어요` : `${doc.title ?? doc.name} 사용 안 함 · 프로젝트 ${n}개를 '적용 안 함'으로 뺐어요`, { description: on ? undefined : "지우지 않았어요. 다시 켜면 그대로 돌아와요." });
  }, [update, current, onlyFrom]);

  return { uploadFiles, addLink, removeDoc, analyze, toggleUse, onlyFrom, busy, run };
}
