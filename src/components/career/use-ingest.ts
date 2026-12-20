"use client";
/**
 * 자료 올리기 → AI가 읽기 → 프로젝트 자동 생성까지 한 번에 (내 경험 화면과 내 프로필 '다른 파일에서 불러오기'가 같이 쓴다).
 * - 같은 파일(이름·크기)을 다시 올리면 새로 만들지 않고 알려 준다
 * - 파일은 이 브라우저(IndexedDB)에만 저장하고 본문은 브라우저에서 추출한다 (PDF·TXT·MD)
 */
import * as React from "react";
import { del as idbDel, set as idbSet } from "idb-keyval";
import { toast } from "sonner";
import type { CareerDocument, DocKind } from "@/types";
import { useData } from "@/stores/data";
import { extractTextFromFile, guessKind } from "@/lib/file-extract";
import { findDuplicate, readDocument } from "@/features/ingest";
import { uid } from "@/lib/utils";

/** 읽는 척 기다리는 시간 (실제 분석 서버가 붙으면 그 응답을 기다린다) */
const READ_MS = 900;

export function useIngest() {
  const update = useData((s) => s.update);
  const current = () => { const st = useData.getState(); return st.byUser[st.currentUserId]; };
  const setDoc = React.useCallback((id: string, patch: Partial<CareerDocument>) => update((dd) => ({ documents: dd.documents.map((x) => (x.id === id ? { ...x, ...patch } : x)) })), [update]);

  /** 읽은 자료로 프로젝트를 만들고 결과 카드 한 장을 남긴다 */
  const read = React.useCallback((docId: string) => {
    const ud = current();
    const doc = ud?.documents.find((x) => x.id === docId);
    if (!ud || !doc) return null;
    const r = readDocument(ud, doc);
    update((dd) => ({ projects: [...r.projects, ...dd.projects], readResults: [r.result, ...(dd.readResults ?? []).filter((x) => x.docId !== docId)].slice(0, 20) }));
    return r;
  }, [update]);

  const uploadFiles = React.useCallback(async (files: FileList | File[]): Promise<string[]> => {
    const ud = current();
    if (!ud) return [];
    const ids: string[] = [];
    for (const f of Array.from(files)) {
      if (f.size > 20e6) { toast.error(`${f.name}: 20MB 이하 파일만 올릴 수 있어요.`); continue; }
      const dup = findDuplicate(current()?.documents ?? [], f.name, f.size);
      if (dup) { toast(`${f.name}은(는) 이미 읽은 자료예요.`, { description: "같은 파일이라 프로젝트를 다시 만들지 않았어요. 내용이 바뀌었으면 이름을 바꿔 올려 주세요." }); ids.push(dup.id); continue; }
      const id = uid("doc");
      const doc: CareerDocument = { id, userId: ud.userId, name: f.name, kind: guessKind(f.name), size: f.size, mime: f.type || "application/octet-stream", uploadedAt: new Date().toISOString(), status: "분석 중", inUse: true, simulated: false };
      update((dd) => ({ documents: [doc, ...dd.documents] }));
      ids.push(id);
      try { await idbSet(`ss-file-${ud.userId}-${id}`, f); } catch { /* 저장 실패 시 미리보기만 불가 */ }
      try {
        const text = /pdf|text|markdown/.test(f.type) || /\.(pdf|txt|md)$/i.test(f.name) ? await extractTextFromFile(f) : undefined;
        await new Promise((r) => setTimeout(r, READ_MS));
        setDoc(id, { status: "분석 완료", extractedText: text?.slice(0, 20000), simulated: text === undefined });
        const r = read(id);
        toast.success(`${f.name}을(를) 읽었어요.`, { description: r?.projects.length ? `프로젝트 ${r.projects.length}개를 새로 만들었어요.` : doc.kind === "자격증" ? "자격증은 내 프로필 정보로 써요." : "새로 만든 프로젝트는 없어요." });
      } catch { setDoc(id, { status: "추출 실패", simulated: true }); toast.error(`${f.name}: 본문을 읽지 못했어요.`); }
    }
    return ids;
  }, [update, setDoc, read]);

  const addLink = React.useCallback((url: string) => {
    const v = url.trim();
    if (!/^https?:\/\//.test(v)) { toast.error("http(s)로 시작하는 링크를 입력해 주세요."); return false; }
    const ud = current();
    if (!ud) return false;
    if (findDuplicate(ud.documents, v, 0)) { toast("이미 올린 링크예요."); return false; }
    const kind: DocKind = /notion/.test(v) ? "Notion 링크" : /github/.test(v) ? "GitHub 링크" : "포트폴리오";
    const id = uid("doc");
    update((dd) => ({ documents: [{ id, userId: dd.userId, name: v, kind, size: 0, mime: "text/uri-list", uploadedAt: new Date().toISOString(), status: "링크", inUse: true, simulated: true, url: v }, ...dd.documents] }));
    const r = read(id);
    toast.success("링크를 읽었어요.", { description: `${r?.projects.length ? `프로젝트 ${r.projects.length}개를 만들었어요. ` : ""}외부 페이지 내용은 실제 API를 연결한 뒤 가져와요.` });
    return true;
  }, [update, read]);

  /** 자료 빼기. withProjects면 이 자료에서 만든 프로젝트도 '적용 안 함'으로 뺀다 (지우지 않음) */
  const removeDoc = React.useCallback(async (doc: CareerDocument, withProjects: boolean) => {
    const ud = current();
    update((dd) => ({
      documents: dd.documents.filter((x) => x.id !== doc.id),
      projects: withProjects ? dd.projects.map((p) => (p.evidence.includes(doc.id) ? { ...p, archived: true, fresh: false } : p)) : dd.projects,
      readResults: (dd.readResults ?? []).filter((r) => r.docId !== doc.id),
    }));
    try { if (ud) await idbDel(`ss-file-${ud.userId}-${doc.id}`); } catch { /* ignore */ }
  }, [update]);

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
    if (on && !mine.length && doc.kind !== "자격증") { read(doc.id); }
    toast(on ? `${doc.name} 사용 · 프로젝트 ${mine.length || "새로"}${mine.length ? "개를 다시 적용했어요" : " 만들었어요"}` : `${doc.name} 사용 안 함 · 프로젝트 ${mine.length}개를 '적용 안 함'으로 뺐어요`, { description: on ? undefined : "지우지 않았어요. 다시 켜면 그대로 돌아와요." });
  }, [update, read]);

  /** 다시 읽기: 이 자료에서 아직 없는 프로젝트만 더 만든다 */
  const reread = React.useCallback((doc: CareerDocument) => {
    const r = read(doc.id);
    toast(r?.projects.length ? `새 프로젝트 ${r.projects.length}개를 더 찾았어요.` : "다시 읽었어요. 새로 찾은 프로젝트는 없어요.");
  }, [read]);

  return { uploadFiles, addLink, removeDoc, reread, toggleUse };
}
