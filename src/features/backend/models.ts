"use client";
/** 시그와 화면의 AI 기능에 쓸 모델 (backend/app/models.py). 고른 값은 이 브라우저에만 저장한다. */
import { api, MODEL_KEYS } from "./client";

export interface ModelList {
  providers: { id: string; name: string; ready: boolean }[];
  models: { id: string; provider: string; name: string; effort: boolean }[];
  efforts: string[];
}
export const readModels = () => api<ModelList>("models");
export const chosen = () => ({ model: window.localStorage.getItem(MODEL_KEYS.model) ?? "", effort: window.localStorage.getItem(MODEL_KEYS.effort) ?? "" });
/** 시그 설정과 환경설정이 같이 열려 있어도 고른 값이 맞게 */
export const MODEL_EVENT = "ss-model-choice";
export function choose(kind: keyof typeof MODEL_KEYS, value: string) {
  if (value) window.localStorage.setItem(MODEL_KEYS[kind], value);
  else window.localStorage.removeItem(MODEL_KEYS[kind]);
  window.dispatchEvent(new Event(MODEL_EVENT));
}
