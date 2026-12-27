"use client";
/**
 * 내 경험을 계정에 저장하고 로그인한 기기끼리 맞춘다 (서버 backend/app/my_career.py, 합치는 규칙 career-box.ts).
 * - 본인이 '계정에 저장하기'에서 동의하기 전에는 아무것도 보내지 않는다. 켠 뒤에는 로그인한 다른 기기가 저절로 이어진다
 * - 화면을 열 때와 다른 창에 갔다가 돌아올 때 새것을 받고, 고치면 5초 뒤에 저장한다
 * - 서버가 자고 있거나 잠깐 막히면 이 기기의 것은 그대로 두고 다음에 다시 한다
 */
import * as React from "react";
import { del as idbDel, get as idbGet, set as idbSet } from "idb-keyval";
import { toast } from "sonner";
import { create } from "zustand";
import { workspaceIdOf } from "@/lib/my-workspace";
import { STORAGE_KEY, useData, useMe, type UserData } from "@/stores/data";
import { boxOf, marksOf, mergeBoxes, putBox, sameMarks, type CareerBox, type Marks } from "./career-box";
import { api, BackendError } from "./client";
import { call } from "./reminders";
import { useAccountId } from "./use-backend";

interface Got { ready: boolean; on: boolean; rev: number; saved_at: string | null; data: CareerBox | null }
/**
 * 마지막으로 맞춘 판과 그때의 표시. off: 이 기기의 자료만 지워서, 다시 불러오라고 할 때까지 잇지 않는다.
 * workspace: 어느 작업 공간과 맞췄는지. 브라우저 자료가 사라져 새로 시작한 작업 공간이면 이 표시를 믿지 않는다.
 * 믿으면 '여기서 모두 지웠다'고 보고 계정에 있는 것까지 지운다
 */
interface Kept { rev: number; base: Marks; at: string; workspace?: string; off?: boolean }
const WAIT_MS = 5_000, AGAIN_MS = 60_000, ROUNDS = 4;

/** 지금 이 계정의 작업 공간을 보고 있을 때만. 로그아웃했거나 다른 계정이면 undefined */
const mineOf = (account: string): UserData | undefined => { const s = useData.getState(); return s.currentUserId === workspaceIdOf(account) ? s.byUser[s.currentUserId] : undefined; };

const keyOf = (account: string) => `ss-career-${account}`;
export function keptOf(account: string): Kept | null {
  try {
    const kept: Kept | null = JSON.parse(window.localStorage.getItem(keyOf(account)) ?? "null");
    return kept?.off || kept?.workspace === mineOf(account)?.workspaceId ? kept : null;
  } catch { return null; }
}
/** 이 브라우저에 실제로 적힌 것의 표시. 저장 공간이 가득 차면 화면에만 있고 적히지 않는다 */
function written(account: string): Marks {
  try { return marksOf(boxOf(JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "null").state.byUser[workspaceIdOf(account)])); } catch { return {}; }
}
const keep = (account: string, kept: Kept) => window.localStorage.setItem(keyOf(account), JSON.stringify({ workspace: mineOf(account)?.workspaceId, ...kept }));
const drop = (account: string) => window.localStorage.removeItem(keyOf(account));

/** known: 서버에 켜져 있는지 물어봤는지. paused: 계정에는 있는데 이 기기는 잇지 않았다 */
interface Shown { account: string | null; known: boolean; ready: boolean; on: boolean; paused: boolean; busy: boolean; at: string | null; error: string }
const START: Shown = { account: null, known: false, ready: false, on: false, paused: false, busy: false, at: null, error: "" };
export const useCareerSave = create<Shown>(() => START);
const show = (account: string, next: Partial<Shown>) => useCareerSave.setState((now) => ({ ...(now.account === account ? now : START), account, ...next }));

const fileKey = (userId: string, id: string) => `ss-file-${userId}-${id}`;
/** 이 기기에 둔 원본: 다른 기기에서 뺀 자료는 지우고, 하나로 묶은 자료는 새 이름으로 옮긴다 */
async function tidyFiles(before: UserData, after: UserData, moved: Map<string, string>) {
  const left = new Set(after.documents.map((x) => x.id));
  for (const doc of before.documents) {
    if (left.has(doc.id) || doc.url) continue;
    const from = fileKey(before.userId, doc.id), to = moved.get(doc.id);
    try {
      const file = to ? await idbGet<Blob>(from) : undefined;
      if (to && file) await idbSet(fileKey(before.userId, to), file);
      await idbDel(from);
    } catch { /* 브라우저 저장소를 못 쓰면 원본도 없다 */ }
  }
}

/** 받은 것을 이 기기의 것과 합친다. 계정에서 처음 불러왔으면 알린다 */
function take(account: string, theirs: CareerBox, base: Marks | null) {
  const before = mineOf(account);
  if (!before) return;
  const merged = mergeBoxes(boxOf(before), theirs, base);
  if (sameMarks(marksOf(boxOf(before)), marksOf(merged.box))) return;
  useData.getState().update((d) => putBox(d, merged));
  const after = mineOf(account);
  if (after) void tidyFiles(before, after, merged.moved);
  if (!base && theirs.projects.length) toast.success("계정에 저장해 둔 내 경험을 불러왔어요.", {
    description: `프로젝트 ${theirs.projects.length}개와 내 프로필이에요.${merged.hidden ? ` 이 기기에 있던 같은 이름의 프로젝트 ${merged.hidden}개는 숨겨 두었어요.` : ""}`,
  });
}

async function once(account: string) {
  const last = keptOf(account);
  if (last?.off) return show(account, { known: true, ready: true, on: true, paused: true });
  let got = await call<Got>(`my/career?rev=${last?.rev ?? 0}`);
  for (let round = 0; round < ROUNDS; round++) {
    if (!mineOf(account)) return;
    if (!got.on) { // 켠 적이 없거나 다른 기기에서 껐다. 이 기기의 것은 그대로 둔다
      drop(account);
      return show(account, { known: true, ready: got.ready, on: false, paused: false, at: null, error: "" });
    }
    if (got.data) {
      take(account, got.data, keptOf(account)?.base ?? null);
      keep(account, { rev: got.rev, base: marksOf(got.data), at: got.saved_at ?? "" });
    }
    const now = mineOf(account), kept = keptOf(account);
    if (!now || !kept) return;
    const box = boxOf(now), base = marksOf(box);
    if (sameMarks(base, kept.base)) return show(account, { known: true, ready: true, on: true, paused: false, at: kept.at, error: "" });
    try {
      const saved = await api<{ rev: number; saved_at: string }>("my/career", { method: "PUT", body: { rev: got.rev, data: box } });
      // 적히지 않은 채 맞췄다고 해 두면, 다음에 열 때 없는 것을 '여기서 지웠다'고 본다. 그때는 처음 잇는 것처럼 다시 합친다
      if (sameMarks(written(account), base)) keep(account, { rev: saved.rev, base, at: saved.saved_at }); else drop(account);
      return show(account, { known: true, ready: true, on: true, paused: false, at: saved.saved_at, error: "" });
    } catch (error) {
      if (!(error instanceof BackendError) || (error.status !== 409 && error.status !== 404)) throw error;
      got = await call<Got>("my/career"); // 그사이 다른 기기가 저장했거나 껐다. 받아서 합친 뒤 다시 한다
    }
  }
}

let running: Promise<void> | null = null, checked = 0;
/** 한 번에 하나씩만 맞춘다. 하는 동안 또 불렀으면 끝난 뒤에 한 번 더 한다 */
export async function syncCareer(account: string): Promise<void> {
  if (running) await running;
  if (running) return running;
  checked = Date.now();
  show(account, { busy: true });
  running = once(account)
    .catch((error: unknown) => show(account, { error: error instanceof BackendError && error.status === 413 ? "내용이 너무 많아서 계정에 저장하지 못했어요." : "지금은 계정에 저장하지 못했어요. 조금 뒤에 저절로 다시 할게요." }))
    .finally(() => { running = null; show(account, { busy: false }); });
  return running;
}

/** 동의하고 켠다 */
export async function startCareer(account: string): Promise<void> {
  const d = mineOf(account);
  if (!d) throw new Error("로그인한 뒤에 켤 수 있어요.");
  const box = boxOf(d);
  try {
    const saved = await call<{ rev: number; saved_at: string }>("my/career?first=true", { method: "PUT", body: { rev: 0, data: box } });
    keep(account, { rev: saved.rev, base: marksOf(box), at: saved.saved_at });
    show(account, { known: true, ready: true, on: true, paused: false, at: saved.saved_at, error: "" });
  } catch (error) {
    if (!(error instanceof BackendError) || error.status !== 409) throw error;
    drop(account); // 다른 기기에서 이미 켰다. 합친다
    await syncCareer(account);
  }
}
/** 끈다. 계정에 저장한 것만 지우고, 기기에 있는 것은 그대로 둔다 */
export async function stopCareer(account: string): Promise<void> {
  await call<{ ok: boolean }>("my/career", { method: "DELETE" });
  drop(account);
  show(account, { on: false, paused: false, at: null, error: "" });
}
/** 이 기기의 자료만 지울 때. 지운 것을 다른 기기에서도 지우거나, 지우자마자 다시 불러오지 않게 잇기를 멈춘다 */
export function pauseCareer(account: string) {
  if (!keptOf(account)) return;
  keep(account, { rev: 0, base: {}, at: "", off: true });
  show(account, { known: true, on: true, paused: true });
}
/** 멈췄던 기기를 다시 잇는다. 처음 잇는 것처럼 합친다 */
export async function resumeCareer(account: string): Promise<void> {
  drop(account);
  show(account, { paused: false });
  await syncCareer(account);
}

/** 화면을 그리지 않고 맞추기만 한다. 로그인한 내 작업 공간에서만 */
export function useCareerSync() {
  const { data: d, mine } = useMe();
  const account = useAccountId();
  const ready = mine && !!account && d?.userId === workspaceIdOf(account);
  React.useEffect(() => {
    if (!ready || !account) return;
    void syncCareer(account);
    const back = () => { if (document.visibilityState === "visible" && Date.now() - checked > AGAIN_MS) void syncCareer(account); };
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, [ready, account]);
  React.useEffect(() => {
    if (!ready || !account || !d) return;
    const timer = setTimeout(() => {
      const kept = keptOf(account), now = mineOf(account);
      if (kept && !kept.off && now && !sameMarks(marksOf(boxOf(now)), kept.base)) void syncCareer(account);
    }, WAIT_MS);
    return () => clearTimeout(timer);
  }, [d, ready, account]);
}
