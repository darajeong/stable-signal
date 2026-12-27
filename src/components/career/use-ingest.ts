"use client";
/**
 * 자료 올리기 → AI가 읽기 → 프로젝트 자동 생성까지 한 번에 (내 경험 화면과 내 프로필 '다른 파일에서 불러오기'가 같이 쓴다).
 * - 같은 파일(이름·크기)을 다시 올리면 새로 만들지 않고 알려 준다
 * - 파일은 이 브라우저(IndexedDB)에만 저장하고 본문은 브라우저에서 추출한다 (PDF·Word(.docx)·TXT·MD)
 * - 뽑은 본문은 전화번호·이메일·주민등록번호를 가리고 AI에게 보내 읽게 한다. AI를 못 쓰면 규칙으로 읽는다
 */
import * as React from "react";
import { fixJosa } from "@/lib/josa";
import { del as idbDel, get as idbGet, set as idbSet } from "idb-keyval";
import { toast } from "sonner";
import type { CareerDocument, DocKind } from "@/types";
import { useData } from "@/stores/data";
import { canRead, extractTextFromFile, guessKind } from "@/lib/file-extract";
import { findDuplicate, readDocument } from "@/features/ingest";
import { hidePersonal, siteAi, type ReadAi } from "@/features/site-ai/client";
import { uid } from "@/lib/utils";

const NOT_READ = "글자를 읽을 수 있는 PDF나 Word(.docx)로 저장해서 다시 올려 주세요. 스캔한 PDF와 그림, 한글(HWP) 파일은 읽지 못해요.";

export function useIngest() {
  /** 지금 분석하고 있는 자료 */
  const [busy, setBusy] = React.useState<string[]>([]);
  const update = useData((s) => s.update);
  const current = React.useCallback(() => {
    const state = useData.getState();
    return state.update === update ? state.byUser[state.currentUserId] : undefined;
  }, [update]);
  const setDoc = React.useCallback((id: string, patch: Partial<CareerDocument>) => update((dd) => ({ documents: dd.documents.map((x) => (x.id === id ? { ...x, ...patch } : x)) })), [update]);

  /** 읽은 자료로 프로젝트를 만들고 결과 카드 한 장을 남긴다 */
  const read = React.useCallback(async (docId: string) => {
    const find = () => { const ud = current(); const doc = ud?.documents.find((x) => x.id === docId); return ud && doc?.inUse && doc.extractedText?.trim() ? { ud, doc, text: doc.extractedText } : null; };
    const before = find();
    if (!before) return null;
    let ai: ReadAi | null = null;
    if (before.doc.kind !== "자격증") {
      setBusy((ids) => [...ids, docId]);
      const wait = toast.loading(fixJosa(`AI가 ${before.doc.name}을(를) 읽고 있어요…`));
      try { ai = await siteAi<ReadAi>("read", { name: hidePersonal(before.doc.name).slice(0, 300), kind: before.doc.kind, text: hidePersonal(before.text).slice(0, 20_000) }); } catch { /* 아래에서 규칙으로 읽는다 */ }
      toast.dismiss(wait);
      setBusy((ids) => ids.filter((id) => id !== docId));
    }
    const now = find(); // 읽는 동안 자료를 빼거나 사용자를 바꿨으면 만들지 않는다
    if (!now || now.ud.userId !== before.ud.userId) return null;
    const doc = ai ? { ...now.doc, aiFacts: ai.profile } : now.doc;
    const r = readDocument(now.ud, doc, new Date(), ai);
    if (ai) setDoc(docId, { aiFacts: ai.profile });
    update((dd) => ({ projects: [...r.projects, ...dd.projects], readResults: [r.result, ...(dd.readResults ?? []).filter((x) => x.docId !== docId)].slice(0, 20) }));
    return r;
  }, [update, current, setDoc]);

  const uploadFiles = React.useCallback(async (files: FileList | File[]): Promise<string[]> => {
    const ud = current();
    if (!ud) return [];
    const ids: string[] = [];
    for (const f of Array.from(files)) {
      if (!current()) break;
      if (f.size > 20e6) { toast.error(`${f.name}: 20MB 이하 파일만 올릴 수 있어요.`); continue; }
      const dup = findDuplicate(current()?.documents ?? [], f.name, f.size);
      if (dup) { toast(fixJosa(`${f.name}은(는) 이미 읽은 자료예요.`), { description: "같은 파일이라 프로젝트를 다시 만들지 않았어요. 내용이 바뀌었으면 이름을 바꿔 올려 주세요." }); ids.push(dup.id); continue; }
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
      try {
        const text = canRead(f.name, f.type) ? await extractTextFromFile(f) : undefined;
        if (await stopIfSwitched()) break;
        if (!text?.trim()) {
          setDoc(id, { status: "원본 보관" });
          toast(`${f.name}: 보관만 했어요.`, { description: NOT_READ });
          continue;
        }
        setDoc(id, { status: "분석 완료", extractedText: text.slice(0, 20000) });
        const r = await read(id);
        if (!r) continue;
        toast.success(fixJosa(`${r.result.ai ? "AI가 " : ""}${f.name}을(를) 읽었어요.`), { description: r?.projects.length ? `프로젝트 ${r.projects.length}개를 새로 만들었어요.` : doc.kind === "자격증" ? "자격증은 내 프로필 정보로 써요." : "새로 만든 프로젝트는 없어요." });
      } catch { setDoc(id, { status: "추출 실패" }); toast.error(`${f.name}: 본문을 읽지 못했어요.`); }
    }
    return ids;
  }, [update, setDoc, read, current]);

  const addLink = React.useCallback((url: string) => {
    const v = url.trim();
    if (!/^https?:\/\//.test(v)) { toast.error("http(s)로 시작하는 링크를 입력해 주세요."); return false; }
    const ud = current();
    if (!ud) return false;
    if (findDuplicate(ud.documents, v, 0)) { toast("이미 올린 링크예요."); return false; }
    const kind: DocKind = /notion/.test(v) ? "Notion 링크" : /github/.test(v) ? "GitHub 링크" : "포트폴리오";
    const id = uid("doc");
    update((dd) => ({ documents: [{ id, userId: dd.userId, name: v, kind, size: 0, mime: "text/uri-list", uploadedAt: new Date().toISOString(), status: "링크", inUse: true, simulated: false, url: v }, ...dd.documents] }));
    toast.success("링크 주소를 저장했어요.", { description: "외부 페이지의 본문은 읽지 않았어요." });
    return true;
  }, [update, current]);

  /** 자료 빼기. withProjects면 이 자료에서 만든 프로젝트도 '적용 안 함'으로 뺀다 (지우지 않음) */
  const removeDoc = React.useCallback(async (doc: CareerDocument, withProjects: boolean) => {
    const ud = current();
    update((dd) => ({
      documents: dd.documents.filter((x) => x.id !== doc.id),
      projects: withProjects ? dd.projects.map((p) => (p.evidence.includes(doc.id) ? { ...p, archived: true, fresh: false } : p)) : dd.projects,
      readResults: (dd.readResults ?? []).filter((r) => r.docId !== doc.id),
    }));
    try { if (ud) await idbDel(`ss-file-${ud.userId}-${doc.id}`); } catch { /* ignore */ }
  }, [update, current]);

  /**
   * 사용 켜기/끄기. 끄면 이 자료에서 만든 프로젝트를 '적용 안 함'으로 빼고(지우지 않음), 불러오기·추천에도 쓰지 않는다.
   * 다시 켜면 그 프로젝트들을 다시 적용하고, 아직 프로젝트가 없으면 읽어서 만든다.
   */
  const toggleUse = React.useCallback((doc: CareerDocument, on: boolean) => {
    const ud = current();
    const mine = (ud?.projects ?? []).filter((p) => p.evidence.includes(doc.id));
    update((dd) => ({
      documents: dd.documents.map((x) => (x.id === doc.id ? { ...x, inUse: on } : x)),
      projects: dd.projects.map((p) => (p.evidence.includes(doc.id) ? { ...p, archived: !on } : p)),
    }));
    if (on && !mine.length && doc.kind !== "자격증") void read(doc.id);
    toast(on ? `${doc.name} 사용으로 바꿨어요` : `${doc.name} 사용 안 함 · 프로젝트 ${mine.length}개를 '적용 안 함'으로 뺐어요`, { description: on ? undefined : "지우지 않았어요. 다시 켜면 그대로 돌아와요." });
  }, [update, read, current]);

  /** 분석하기: 아직 본문을 읽지 않은 자료면 보관한 원본에서 읽는다. 이미 읽었으면 아직 없는 프로젝트만 더 만든다 */
  const analyze = React.useCallback(async (doc: CareerDocument) => {
    const ud = current();
    if (!ud) return;
    if (!doc.extractedText?.trim()) {
      try {
        const file = await idbGet<Blob>(`ss-file-${ud.userId}-${doc.id}`);
        if (!file) { toast.error("이 브라우저에서 원본을 찾지 못했어요.", { description: "자료를 지우고 다시 올려 주세요." }); return; }
        const text = canRead(doc.name, doc.mime) ? await extractTextFromFile(new File([file], doc.name, { type: doc.mime })) : "";
        if (!text.trim()) { toast.error(`${doc.name}: 읽을 수 있는 글이 없어요.`, { description: NOT_READ }); return; }
        if (current()?.userId !== ud.userId) return;
        setDoc(doc.id, { status: "분석 완료", extractedText: text.slice(0, 20000) });
      } catch { setDoc(doc.id, { status: "추출 실패" }); toast.error(`${doc.name}: 본문을 읽지 못했어요.`, { description: NOT_READ }); return; }
    }
    const r = await read(doc.id);
    if (!r) return;
    toast.success("분석을 마쳤어요.", { description: r.projects.length ? `프로젝트 ${r.projects.length}개를 새로 만들었어요.` : doc.kind === "자격증" ? "자격증은 내 프로필 정보로 써요." : "새로 찾은 프로젝트는 없어요. 프로젝트나 맡은 일이 적힌 자료를 올려 주세요." });
  }, [read, current, setDoc]);

  return { uploadFiles, addLink, removeDoc, analyze, toggleUse, busy };
}
