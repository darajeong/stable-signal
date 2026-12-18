/**
 * Supabase 로그인(다라 12/18). 화면은 로그인만 쓰고, 표는 서버(백엔드)만 읽는다(형준: stable_signal은 Data API에 열지 않음).
 * NEXT_PUBLIC_SUPABASE_URL과 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY가 둘 다 있어야 켜진다. 없으면 null이고 게스트 체험만 된다.
 * publishable 키는 브라우저용 공개 키다. secret 키는 화면에 절대 넣지 않는다.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let client: SupabaseClient | null | undefined;

export function supabase(): SupabaseClient | null {
  if (client !== undefined) return client;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  client = url && key ? createClient(url, key, { auth: { flowType: "pkce", persistSession: true, detectSessionInUrl: true } }) : null;
  return client;
}

export const loginEnabled = () => supabase() !== null;

export type Provider = "google" | "kakao" | "github";

export const PROVIDERS: { id: Provider; label: string; className: string; mark: string }[] = [
  { id: "google", label: "Google", className: "bg-surface border border-border text-fg", mark: "G" },
  { id: "kakao", label: "Kakao", className: "bg-[#FEE500] text-[#191600]", mark: "K" },
  { id: "github", label: "GitHub", className: "bg-[#24292f] text-white", mark: "GH" },
];
