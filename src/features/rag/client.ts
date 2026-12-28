/** 내 자료 RAG 서버 부르기 (backend/app/career_rag.py). 서버가 자고 있으면 깨운 뒤 한 번 더 부른다. */
import { api, BackendError, wakeBackend } from "@/features/backend/client";
import type { DocKind, RagDoc } from "./docs";

export interface RagEvidence { ref: string; doc_id: string; kind: DocKind; title: string; text: string }
export type RagStatus = "충족" | "부분 충족" | "근거 없음" | "확인 필요";
export interface RagMatchItem { id: string; status: RagStatus; reason: string; evidence: RagEvidence[] }
export interface RagMatch { ai: boolean; items: RagMatchItem[]; searched: number }
export interface RagAnswer { ai: boolean; answer: string | null; rewrite: string; found: boolean; refs: RagEvidence[]; unverified: string[]; unsupported?: string[] }
export interface RagMatchBody { requirements: { id: string; text: string }[]; documents: RagDoc[]; years?: number }
export interface RagAskBody { question: string; documents: RagDoc[]; history: { role: "user" | "assistant"; text: string }[]; screen: string; /** 메일로 온 공고 중에 나와 맞는 것을 고르는 질문 */ pick?: boolean }

async function call<T>(path: string, body: unknown, onWaking?: () => void, headers?: Record<string, string>): Promise<T> {
  try {
    return await api<T>(path, { method: "POST", body, headers });
  } catch (error) {
    if (!(error instanceof BackendError) || (error.status !== 502 && error.status !== 504)) throw error;
    await wakeBackend(onWaking);
    return api<T>(path, { method: "POST", body, headers });
  }
}

export const ragMatch = (body: RagMatchBody, onWaking?: () => void) => call<RagMatch>("rag/match", body, onWaking);
/** tone은 환경설정의 AI 말투(backend/app/models.py TONES) */
export const ragAsk = (body: RagAskBody, onWaking?: () => void, tone = "") => call<RagAnswer>("rag/ask", body, onWaking, tone ? { "x-tone": tone } : undefined);

/** 화면에 보여 줄 실패 이유 */
export function ragError(error: unknown): string {
  if (error instanceof BackendError && error.status === 429) return error.message;
  if (error instanceof BackendError && error.status === 422) return "보낸 글이 너무 길거나 형식이 맞지 않아요.";
  return "지금 AI 서버에 연결하지 못했어요. 잠시 뒤 다시 시도해 주세요.";
}
