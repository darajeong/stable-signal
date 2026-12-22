"use client";
/** 시그와 화면의 AI 기능이 얼마나 깊이 생각할지 (backend/app/models.py). 고른 값은 이 브라우저에만 저장한다. */
import { api, EFFORT_KEY } from "./client";

export interface ModelList {
  providers: { id: string; name: string; ready: boolean }[];
  models: { id: string; provider: string; name: string; effort: boolean }[];
  efforts: string[];
}
export const readModels = () => api<ModelList>("models");
export const chosenEffort = () => window.localStorage.getItem(EFFORT_KEY) ?? "";
/** 시그 설정과 환경설정이 같이 열려 있어도 고른 값이 맞게 */
export const EFFORT_EVENT = "ss-effort-choice";
export function chooseEffort(value: string) {
  if (value) window.localStorage.setItem(EFFORT_KEY, value);
  else window.localStorage.removeItem(EFFORT_KEY);
  window.dispatchEvent(new Event(EFFORT_EVENT));
}
