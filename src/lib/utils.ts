import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { format, formatDistanceStrict, parseISO } from "date-fns";
import { seoulDay, seoulDaysBetween } from "./schedule";
import { ko } from "date-fns/locale";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function uid(prefix = "id") {
  const rnd = Math.random().toString(36).slice(2, 8);
  const t = Date.now().toString(36).slice(-4);
  return `${prefix}_${t}${rnd}`;
}

/** 결정적 의사난수 (seed 기반) — Mock 데이터 생성에 사용 */
export function seeded(seed: number) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function hashString(str: string) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export const toDate = (d: string | Date) => (typeof d === "string" ? parseISO(d) : d);

export function seoulDisplayDate(value: string | Date = new Date()) {
  if (typeof value === "string" && value.length === 10) return parseISO(value);
  const parts = new Date(new Date(value).getTime() + 9 * 3_600_000).toISOString();
  return parseISO(parts.slice(0, -1));
}

export function fmtDate(d: string | Date, pattern = "yyyy.MM.dd") {
  return format(seoulDisplayDate(d), pattern, { locale: ko });
}
export function fmtDateTime(d: string | Date) {
  return format(seoulDisplayDate(d), "yyyy.MM.dd HH:mm", { locale: ko });
}
export function fromNow(d: string | Date, now = new Date()) {
  return formatDistanceStrict(toDate(d), now, { locale: ko, addSuffix: true });
}
/** 목록을 언제 읽었는지: 1분이 안 됐으면 "방금" */
export const readAgo = (d: string | Date, now = new Date()) => (now.getTime() - toDate(d).getTime() < 60_000 ? "방금" : fromNow(d, now));
export function dday(d: string | Date, now = new Date()) {
  const diff = daysLeft(d, now);
  if (diff === 0) return "D-Day";
  return diff > 0 ? `D-${diff}` : `마감`;
}
/** 문장 안에 쓰는 마감 표시: "마감 D-3", 지났으면 "접수 마감" */
export const deadlineText = (d: string | Date, now = new Date()) => (daysLeft(d, now) < 0 ? "접수 마감" : `마감 ${dday(d, now)}`);
export function daysLeft(d: string | Date, now = new Date()) {
  return seoulDaysBetween(seoulDay(now), d);
}

/** 억원 단위 숫자 포맷 */
export function fmtKrw(v: number, unit: "억원" | "조원" = "억원", digits?: number) {
  if (unit === "조원") {
    return `${(v / 10000).toLocaleString("ko-KR", { minimumFractionDigits: digits ?? 1, maximumFractionDigits: digits ?? 1 })}조`;
  }
  return `${Math.round(v).toLocaleString("ko-KR")}억`;
}
export function fmtNum(v: number, digits = 0) {
  return v.toLocaleString("ko-KR", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}
export function fmtPct(v: number, digits = 1, sign = false) {
  const s = `${v.toFixed(digits)}%`;
  return sign && v > 0 ? `+${s}` : s;
}
export function pctChange(curr: number, prev: number) {
  if (!prev) return 0;
  return ((curr - prev) / Math.abs(prev)) * 100;
}
export function fmtWon(v: number) {
  return `${Math.round(v).toLocaleString("ko-KR")}만원`;
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function downloadText(text: string, filename: string, mime = "text/plain;charset=utf-8") {
  downloadBlob(new Blob([text], { type: mime }), filename);
}

export function toCsv(rows: (string | number)[][]) {
  return "﻿" + rows.map((r) => r.map((c) => {
    const s = String(c ?? "");
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }).join(",")).join("\n");
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** 공백 포함/제외 글자 수 */
export function charCount(text: string) {
  return { withSpace: text.length, withoutSpace: text.replace(/\s/g, "").length };
}

export function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n));
}

export function pick<T>(arr: T[], rnd: () => number) {
  return arr[Math.floor(rnd() * arr.length)];
}

export function groupBy<T, K extends string>(arr: T[], key: (t: T) => K) {
  return arr.reduce((acc, item) => {
    const k = key(item);
    (acc[k] ||= []).push(item);
    return acc;
  }, {} as Record<K, T[]>);
}
