/**
 * 내 경험에 넣은 링크의 글 읽기 (12/27 다라).
 * - 깃허브: 공개 저장소의 소개글(README)을 이 브라우저에서 바로 읽는다. 비공개 저장소는 읽지 못한다.
 * - 노션: 주인이 허락한 페이지만 열려서, 내 노션을 연결한 사람만 서버를 거쳐 읽는다 (backend/app/my_notion.py).
 * - 그 밖의 주소: 그 사이트가 다른 사이트에서 읽는 것을 허락할 때만 읽힌다. 막혀 있으면 PDF로 올려 달라고 안내한다.
 */
import { api, wakeBackend } from "@/features/backend/client";

export type LinkKind = "notion" | "github" | "portfolio";
export const linkKind = (url: string): LinkKind => {
  const host = hostOf(url);
  return /(^|\.)notion\.(so|site|com)$/.test(host) ? "notion" : host === "github.com" || host === "www.github.com" ? "github" : "portfolio";
};
const hostOf = (url: string) => { try { return new URL(url).hostname.toLowerCase(); } catch { return ""; } };

export type NotionCode = "off" | "token" | "closed" | "url" | "failed";
export type LinkText = { ok: true; text: string; /** 화면에 보일 이름 */ title?: string; /** 다 읽지 못했으면 */ more?: boolean } | { ok: false; reason: string; code?: NotionCode };

const MAX_REPOS = 10;
export const MAX_TEXT = 50_000;
const no = (reason: string, code?: NotionCode): LinkText => ({ ok: false, reason, ...(code && { code }) });

interface Repo { name: string; full_name: string; description: string | null; language: string | null; topics?: string[]; fork: boolean; archived: boolean; created_at: string; pushed_at: string; default_branch: string }

/** README에서 글만. 배지 그림·주소·HTML 표시는 뺀다 */
export function readmeText(md: string): string {
  return md.replace(/<!--[\s\S]*?-->/g, "").replace(/!\[[^\]]*\]\([^)]*\)/g, "").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/<\/?[a-z][^>]*>/gi, "")
    .replace(/^\s*[|:\-\s]+$/gm, "").replace(/[ \t]+$/gm, "").replace(/\n{3,}/g, "\n\n").trim();
}

async function repoText(repo: Repo, most: number): Promise<string> {
  let readme = "";
  for (const name of ["README.md", "readme.md"]) {
    const res = await fetch(`https://raw.githubusercontent.com/${repo.full_name}/${encodeURIComponent(repo.default_branch)}/${name}`);
    if (res.ok) { readme = readmeText(await res.text()); break; }
  }
  if (!repo.description && readme.length < 40) return ""; // 설명도 소개글도 없으면 무엇을 했는지 알 수 없다
  return [`# ${repo.name}`, repo.description && `설명: ${repo.description}`, [repo.language, ...(repo.topics ?? [])].filter(Boolean).length && `언어·주제: ${[repo.language, ...(repo.topics ?? [])].filter(Boolean).join(", ")}`,
    `작업 기간(저장소 기록): ${repo.created_at.slice(0, 7)} ~ ${repo.pushed_at.slice(0, 7)}`, readme.slice(0, most)].filter(Boolean).join("\n");
}

export async function readGithub(url: string): Promise<LinkText> {
  const [owner, name] = new URL(url).pathname.split("/").filter(Boolean);
  if (!owner || !/^[\w.-]+$/.test(owner) || (name && !/^[\w.-]+$/.test(name))) return no("깃허브 프로필이나 저장소 주소를 넣어 주세요.");
  const path = name ? `repos/${owner}/${name.replace(/\.git$/, "")}` : `users/${owner}/repos?sort=pushed&per_page=60`;
  let res: Response;
  try { res = await fetch(`https://api.github.com/${path}`, { headers: { accept: "application/vnd.github+json" } }); } catch { return no("깃허브에 연결하지 못했어요. 잠시 뒤 다시 해 주세요."); }
  if (res.status === 404) return no("깃허브에서 찾지 못했어요. 비공개 저장소는 읽을 수 없어요.");
  if (res.status === 403 || res.status === 429) return no("깃허브가 잠시 막았어요. 한 시간쯤 뒤에 다시 해 주세요.");
  if (!res.ok) return no("깃허브가 답하지 않았어요. 잠시 뒤 다시 해 주세요.");
  const found = await res.json() as Repo | Repo[];
  // 남의 저장소를 복사해 온 것(fork)은 내 프로젝트가 아닐 수 있어서 뺀다. 그 저장소 주소를 직접 넣으면 읽는다
  const all = Array.isArray(found) ? found.filter((r) => !r.fork) : [found];
  const repos = all.slice(0, MAX_REPOS);
  const texts = (await Promise.all(repos.map((r) => repoText(r, name ? 15_000 : 4_000).catch(() => "")))).filter(Boolean);
  if (!texts.length) return no(name ? "저장소에 소개글(README)이 없어서 읽을 내용이 없어요." : "공개 저장소에 소개글(README)이 없어서 읽을 내용이 없어요.");
  return { ok: true, text: texts.join("\n\n").slice(0, MAX_TEXT), title: name ? undefined : `깃허브 저장소 ${texts.length}개`, more: all.length > repos.length };
}

export interface NotionLink { ready: boolean; on: boolean; name: string | null }
export const notionStatus = () => api<NotionLink>("notion/link");
export async function connectNotion(token: string) {
  await wakeBackend();
  return api<NotionLink>("notion/link", { method: "PUT", body: { token: token.trim() } });
}
export const disconnectNotion = () => api<{ ok: boolean }>("notion/link", { method: "DELETE" });

type NotionReply = { ok: true; title: string; pages: { title: string; text: string }[]; more: boolean } | { ok: false; code: NotionCode; reason: string };
export async function readNotion(url: string): Promise<LinkText> {
  await wakeBackend();
  const got = await api<NotionReply>("notion/read", { method: "POST", body: { url } });
  if (!got.ok) return no(got.reason, got.code);
  const text = got.pages.map((p) => `# ${p.title}\n${p.text}`).join("\n\n").trim();
  return text ? { ok: true, text: text.slice(0, MAX_TEXT), title: got.title, more: got.more } : no("이 노션 페이지에는 읽을 글이 없어요.");
}

/** 웹페이지에서 글만 */
export function pageText(html: string): string {
  const doc = new DOMParser().parseFromString(html, "text/html");
  doc.querySelectorAll("script,style,noscript,svg,nav,footer").forEach((el) => el.remove());
  doc.querySelectorAll("p,li,h1,h2,h3,h4,tr,div,section,br").forEach((el) => el.append("\n"));
  return (doc.body?.textContent ?? "").replace(/[ \t]+/g, " ").replace(/\s*\n\s*/g, "\n").trim();
}
const BLOCKED = "이 사이트는 밖에서 글을 읽지 못하게 막아 뒀어요. 페이지를 PDF로 저장해서 위에 올려 주세요.";
export async function readPortfolio(url: string): Promise<LinkText> {
  try {
    const res = await fetch(url, { credentials: "omit", referrerPolicy: "no-referrer" });
    if (!res.ok || !/text\/(html|plain)/.test(res.headers.get("content-type") ?? "")) return no(BLOCKED);
    const text = pageText(await res.text());
    return text.length >= 100 ? { ok: true, text: text.slice(0, MAX_TEXT) } : no("페이지에서 읽을 글을 찾지 못했어요. PDF로 저장해서 위에 올려 주세요.");
  } catch { return no(BLOCKED); }
}

export const readLink = (url: string): Promise<LinkText> => ({ notion: readNotion, github: readGithub, portfolio: readPortfolio })[linkKind(url)](url);
