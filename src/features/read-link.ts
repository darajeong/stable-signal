/**
 * 내 경험에 넣은 링크의 글 읽기 (12/27 다라).
 * - 깃허브: 공개 저장소의 소개글, 문서, 코드, 본인이 올린 작업 기록을 이 브라우저에서 바로 읽는다. 비공개 저장소는 읽지 못한다.
 * - 노션: 주인이 허락한 페이지만 열려서, 내 노션을 연결한 사람만 서버를 거쳐 읽는다 (backend/app/my_notion.py).
 * - 그 밖의 사이트: 대부분 밖에서 읽지 못하게 막아 두어서 받지 않는다. PDF로 올리게 안내한다.
 */
import { api, wakeBackend } from "@/features/backend/client";
import type { CareerDocument } from "@/types";

export type LinkKind = "notion" | "github";
export const linkKind = (url: string): LinkKind | null => {
  const host = hostOf(url);
  return /(^|\.)notion\.(so|site|com)$/.test(host) ? "notion" : host === "github.com" || host === "www.github.com" ? "github" : null;
};
const hostOf = (url: string) => { try { return new URL(url).hostname.toLowerCase(); } catch { return ""; } };
/** 자료가 노션이나 깃허브에서 왔는지. 자료 종류(kind)는 내용에 따라 바뀌므로 주소로 본다 */
export const docSource = (doc: Pick<CareerDocument, "url" | "kind">): LinkKind | null => linkKind(doc.url ?? "") ?? (doc.kind === "GitHub 링크" ? "github" : doc.kind === "Notion 링크" ? "notion" : null);
/** 화면에 보일 짧은 이름. 노션 주소는 길어서 이름을 알기 전에는 '노션 페이지'라고만 쓴다 */
export const linkName = (url: string) => (linkKind(url) === "notion" ? "노션 페이지" : url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, ""));

export type NotionCode = "off" | "token" | "closed" | "url" | "write" | "failed";
export type LinkText =
  | { ok: true; text: string; /** 화면에 보일 이름 */ title?: string; /** 따로 나눠 읽을 글(깃허브는 저장소마다 하나). 없으면 text를 나눈다 */ parts?: string[]; /** 다음에 바뀐 저장소만 읽으려고 남기는 표시 */ stamp?: string; /** parts마다 그 저장소의 표시. AI가 못 읽은 저장소만 다음에 다시 가져온다 */ marks?: string[]; /** 깃허브가 막아서 이번에 못 가져온 저장소 수와, 다시 읽을 수 있는 때 */ left?: number; waitUntil?: string; /** 노션에서 읽은 페이지 수 */ pages?: number; /** 못 읽고 남은 페이지가 있는지 */ more?: boolean }
  /** 지난번에 읽은 뒤 바뀐 것이 없다 */ | { ok: true; same: true }
  | { ok: false; reason: string; code?: NotionCode; waitUntil?: string };

export const MAX_TEXT = 70_000;
/** 노션이 페이지를 열어 주지 않을 때. 화면은 이 글을 보고 허락하는 방법을 같이 보여 준다 */
export const NOT_SHARED = "노션에서 이 페이지를 아직 허락하지 않았어요.";
const no = (reason: string, code?: NotionCode): LinkText => ({ ok: false, reason, ...(code && { code }) });

/* ── 깃허브 ── */
const MAX_REPOS = 10;
/** 저장소 하나를 AI에게 보내는 글의 길이. 서버는 한 번에 2만 자까지 받는다 */
const REPO_TEXT = 17_000;
class Busy extends Error { constructor(/** 다시 읽을 수 있는 때 */ readonly until: string) { super("깃허브가 막음"); } }
const clock = (at: string) => new Date(at).toLocaleTimeString("ko-KR", { hour: "numeric", minute: "2-digit" });
/** 깃허브는 로그인하지 않으면 한 시간에 60번까지만 읽게 해 준다. 언제 풀리는지는 깃허브가 알려 준다 */
export const busyText = (until: string) => `깃허브가 한 시간에 읽을 수 있는 양을 다 썼어요. ${clock(until)}쯤 저절로 이어서 읽을게요.`;
/** 이 화면을 연 동안 가져온 저장소의 글. AI가 막혀 다시 읽을 때 깃허브에서 또 가져오지 않는다 */
const fetched = new Map<string, string>();

interface Repo { name: string; full_name: string; description: string | null; language: string | null; topics?: string[]; fork: boolean; size: number; created_at: string; pushed_at: string; default_branch: string; owner: { login: string; type: string } }
export interface Commit { author: { login: string } | null; commit: { message: string; author: { name: string; date: string } | null } }
export interface RepoFile { path: string; size: number }

async function github<T>(path: string): Promise<T | null> {
  const res = await fetch(`https://api.github.com/${path}`, { headers: { accept: "application/vnd.github+json" } });
  if (res.status === 403 || res.status === 429) {
    const reset = Number(res.headers.get("x-ratelimit-reset")) * 1000, now = Date.now();
    // 알려 주지 않거나 이상한 때면 한 시간 뒤로 본다. 1분을 더해 막 풀릴 때 또 막히지 않게 한다
    throw new Busy(new Date(reset > now && reset < now + 2 * 3_600_000 ? reset + 60_000 : now + 3_600_000).toISOString());
  }
  return res.ok ? res.json() as Promise<T> : null;
}

/** README에서 글만. 배지 그림·주소·HTML 표시는 뺀다 */
export function readmeText(md: string): string {
  return md.replace(/<!--[\s\S]*?-->/g, "").replace(/!\[[^\]]*\]\([^)]*\)/g, "").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/<\/?[a-z][^>]*>/gi, "")
    .replace(/^\s*[|:\-\s]+$/gm, "").replace(/[ \t]+$/gm, "").replace(/\n{3,}/g, "\n\n").trim();
}
/** 노트북(.ipynb)에서 글과 코드만. 그림과 실행 결과는 뺀다 */
export function notebookText(json: string): string {
  try {
    const cells = (JSON.parse(json) as { cells?: { cell_type: string; source: string | string[] }[] }).cells ?? [];
    return cells.map((c) => (Array.isArray(c.source) ? c.source.join("") : c.source).trim()).filter(Boolean).join("\n");
  } catch { return ""; }
}

// 남이 만든 것, 저절로 생긴 것, 열쇠가 들었을지 모르는 것은 읽지 않는다
const SKIP = /(^|\/)(node_modules|dist|build|out|vendor|\.?venv|__pycache__|public|assets|static|images?|img|fonts?|coverage|migrations|__tests__|tests?|e2e|fixtures?|mocks?|\.[^/]+)\/|(^|\/)(\.env[^/]*|LICENSE[^/]*|CHANGELOG[^/]*|(AGENTS|CLAUDE|GEMINI)\.md)$|\.(min\.\w+|lock|pem|key|d\.ts|test\.\w+|spec\.\w+)$|(package-lock|components|tsconfig[^/]*)\.json$|(^|\/)[^/]*\.config\.\w+$/i;
const CODE = /\.(tsx?|jsx?|py|ipynb|java|kt|go|rs|swift|rb|php|sql|vue|svelte|c|cc|cpp|cs|dart|r|scala|html)$/i;
const MAIN = /(^|\/)(main|app|index|page|server|agent|graph|chain|pipeline|model|api|route|dashboard|analysis|service|crawl\w*|predict\w*|train\w*)[^/]*\.\w+$/i;

/** 저장소에서 무엇을 만들었는지 가장 잘 보여 주는 파일을 고른다 */
export function pickFiles(files: RepoFile[]): { docs: string[]; needs: string[]; code: string[] } {
  const open = files.filter((f) => !SKIP.test(f.path) && f.size > 60 && f.size < 3_000_000), depth = (f: RepoFile) => f.path.split("/").length;
  const docs = open.filter((f) => /\.(md|mdx|txt)$/i.test(f.path) && !/(^|\/)(requirements[^/]*\.txt|readme\.md)$/i.test(f.path));
  const plan = (f: RepoFile) => (/prd|plan|기획|설계|spec|design|architect|report|보고|발표|overview|소개/i.test(f.path) ? 1 : 0);
  // 큰 파일일수록 알맹이가 많지만 한 폴더에서만 고르지 않는다
  const weight = (f: RepoFile) => (MAIN.test(f.path) ? 3 : 0) + Math.min(f.size, 12_000) / 4000 - depth(f) * 0.4;
  const code: string[] = [], used: Record<string, number> = {};
  for (const f of open.filter((x) => CODE.test(x.path)).sort((a, b) => weight(b) - weight(a))) {
    const dir = f.path.split("/").slice(0, -1).join("/");
    if ((used[dir] ?? 0) >= 2 && files.length > 12) continue;
    used[dir] = (used[dir] ?? 0) + 1; code.push(f.path);
    if (code.length === 6) break;
  }
  return {
    docs: docs.sort((a, b) => plan(b) - plan(a) || depth(a) - depth(b) || b.size - a.size).slice(0, 3).map((f) => f.path),
    needs: open.filter((f) => /(^|\/)(package\.json|requirements\.txt|pyproject\.toml)$/.test(f.path) && depth(f) <= 2).slice(0, 2).map((f) => f.path), code,
  };
}

/** 작업 기록에서 본인 것만. 같은 이름으로 올렸는데 계정이 이어지지 않은 기록도 본인 것으로 본다 */
export function myCommits(commits: Commit[], me: string): { mine: Commit[]; shared: boolean } {
  const human = commits.filter((c) => !/\[bot\]$/.test(c.author?.login ?? "")), login = (c: Commit) => c.author?.login.toLowerCase();
  const names = new Set(human.filter((c) => login(c) === me.toLowerCase()).map((c) => c.commit.author?.name)), all = new Set(human.map((c) => login(c) ?? c.commit.author?.name));
  const mine = human.filter((c) => login(c) === me.toLowerCase() || !c.author && (names.has(c.commit.author?.name) || all.size === 1));
  return { mine, shared: mine.length < human.length };
}
/** 작업 기록의 글. 길면 처음부터 끝까지 고르게 추린다 */
export function commitText(commits: Commit[], most: number): string {
  const lines = [...new Set(commits.map((c) => {
    const [title, ...rest] = c.commit.message.split("\n").map((l) => l.trim()).filter((l) => l && !/^(co-authored-by|signed-off-by|reviewed-by|🤖)/i.test(l));
    return !title || /^merge\b/i.test(title) ? "" : `- ${[title, ...rest].join(" ").slice(0, 260)}`;
  }).filter(Boolean))];
  const total = lines.reduce((n, l) => n + l.length + 1, 0), step = Math.max(1, total / most);
  return lines.filter((_, i) => Math.floor(i / step) !== Math.floor((i - 1) / step)).join("\n").slice(0, most);
}

async function repoText(repo: Repo, me: string): Promise<string> {
  const branch = encodeURIComponent(repo.default_branch);
  const raw = async (path: string) => {
    const res = await fetch(`https://raw.githubusercontent.com/${repo.full_name}/${branch}/${path.split("/").map(encodeURIComponent).join("/")}`).catch(() => null);
    return res?.ok ? res.text() : "";
  };
  const [tree, commits] = await Promise.all([
    github<{ tree: { path: string; type: string; size?: number }[] }>(`repos/${repo.full_name}/git/trees/${branch}?recursive=1`),
    github<Commit[]>(`repos/${repo.full_name}/commits?per_page=100`),
  ]);
  const files = (tree?.tree ?? []).filter((f) => f.type === "blob").map((f) => ({ path: f.path, size: f.size ?? 0 }));
  if (!files.length) return "";
  const pick = pickFiles(files), readme = files.find((f) => /^readme\.md$/i.test(f.path))?.path;
  const read = async (paths: string[]) => Promise.all(paths.map(async (path) => ({ path, text: /\.ipynb$/i.test(path) ? notebookText(await raw(path)) : (await raw(path)).trim() })));
  const [intro, docs, needs, code] = await Promise.all([readme ? raw(readme).then(readmeText) : "", read(pick.docs), read(pick.needs), read(pick.code)]);
  const { mine, shared } = myCommits(commits ?? [], me), dates = mine.map((c) => c.commit.author?.date.slice(0, 7) ?? "").filter(Boolean).sort();
  // 기록을 100개까지만 받으므로, 더 있을 때는 저장소를 만든 달을 시작으로 본다
  const from = !dates.length || (commits?.length ?? 0) >= 100 ? repo.created_at.slice(0, 7) : dates[0], to = dates.at(-1) ?? repo.pushed_at.slice(0, 7);
  const show = (list: { path: string; text: string }[], each: number) => list.filter((f) => f.text).map((f) => `[${f.path}]\n${f.text.slice(0, each)}`).join("\n\n");
  const head = [
    `# ${repo.name}`, repo.description && `설명: ${repo.description}`, `언어·주제: ${[repo.language, ...(repo.topics ?? [])].filter(Boolean).join(", ") || "-"}`, `작업 기간: ${from} ~ ${to}`,
    shared ? `다른 사람도 함께 만든 저장소다. 최근 작업 ${commits?.length}개 가운데 본인이 올린 작업은 ${mine.length}개다.` : "혼자 만든 저장소다.",
    mine.length ? `\n## 본인이 올린 작업 기록\n${commitText(mine, 5000)}` : "\n본인이 올린 작업 기록을 찾지 못했다.",
    intro && `\n## 소개글\n${intro.slice(0, 4000)}`, docs.some((f) => f.text) && `\n## 문서\n${show(docs, 1200)}`, needs.some((f) => f.text) && `\n## 쓰는 도구\n${show(needs, 700)}`,
    `\n## 파일 목록\n${files.filter((f) => !SKIP.test(f.path)).slice(0, 60).map((f) => f.path).join("\n").slice(0, 1200)}`,
  ].filter(Boolean).join("\n");
  const left = REPO_TEXT - head.length, count = code.filter((f) => f.text).length;
  return left > 500 && count ? `${head}\n\n## 코드\n${show(code, Math.floor(left / count) - 60)}`.slice(0, REPO_TEXT) : head.slice(0, REPO_TEXT);
}

const LINE = "\n\n────────\n\n";
/** 저장소마다 앞부분만 모아 '읽은 본문'으로 남긴다. 바뀐 저장소만 다시 읽었으면 나머지는 전에 읽은 글을 둔다 */
export function joinRepos(parts: string[], before = ""): string {
  const name = (part: string) => part.split("\n")[0], names = new Set(parts.map(name));
  return [...parts.map((p) => p.slice(0, 3000)), ...before.split(LINE).filter((p) => p.startsWith("# ") && !names.has(name(p)))].join(LINE).slice(0, MAX_TEXT);
}

/** before: 지난번에 남긴 표시. 있으면 그 뒤에 바뀐 저장소만 읽는다. me: 저장소 주소만 넣었을 때 본인 아이디 */
export async function readGithub(url: string, before = "", me = ""): Promise<LinkText> {
  const [owner, name] = new URL(url).pathname.split("/").filter(Boolean);
  if (!owner || !/^[\w.-]+$/.test(owner) || (name && !/^[\w.-]+$/.test(name))) return no("깃허브 프로필이나 저장소 주소를 넣어 주세요.");
  try {
    const found = await github<Repo | Repo[]>(name ? `repos/${owner}/${name.replace(/\.git$/, "")}` : `users/${owner}/repos?sort=pushed&per_page=60`);
    if (!found) return no("깃허브에서 찾지 못했어요. 비공개 저장소는 읽을 수 없어요.");
    // 남의 저장소를 복사해 온 것(fork)은 내 프로젝트가 아닐 수 있어서 뺀다. 그 저장소 주소를 직접 넣으면 읽는다
    const repos = (Array.isArray(found) ? found.filter((r) => !r.fork) : [found]).filter((r) => r.size > 0).slice(0, MAX_REPOS);
    const mark = (r: Repo) => `${r.full_name}@${r.pushed_at}`, known = new Set(before.split(" "));
    const changed = repos.filter((r) => !known.has(mark(r)));
    if (repos.length && !changed.length) return { ok: true, same: true };
    let stop: Busy | undefined;
    // 도중에 깃허브가 막아도 그때까지 가져온 저장소는 읽는다
    const got = (await Promise.all(changed.map(async (r) => {
      const who = name ? me || (r.owner.type === "User" ? r.owner.login : "") : owner, key = `${mark(r)} ${who}`;
      try {
        const text = fetched.get(key) ?? await repoText(r, who);
        fetched.set(key, text);
        return [{ mark: mark(r), text }];
      } catch (error) { if (!(error instanceof Busy)) throw error; stop = error; return []; }
    }))).flat();
    const full = got.filter((x) => x.text), parts = full.map((x) => x.text);
    if (!parts.length && stop) throw stop;
    if (!parts.length) return repos.length && before ? { ok: true, same: true } : no("공개 저장소에서 읽을 내용을 찾지 못했어요.");
    const have = new Set([...known, ...got.map((x) => x.mark)]);
    return {
      ok: true, parts, marks: full.map((x) => x.mark), text: joinRepos(parts), title: name ? undefined : `깃허브 저장소 ${repos.length}개`, stamp: repos.map(mark).filter((x) => have.has(x)).join(" "),
      ...(stop && { left: changed.length - got.length, waitUntil: stop.until }),
    };
  } catch (error) { return error instanceof Busy ? { ok: false, reason: busyText(error.until), waitUntil: error.until } : no("깃허브에 연결하지 못했어요. 한 시간쯤 뒤에 저절로 다시 읽을게요."); }
}

/* ── 노션 ── */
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
  if (!got.ok) return no(got.code === "closed" ? NOT_SHARED : got.reason, got.code);
  const text = got.pages.map((p) => `# ${p.title}\n${p.text}`).join("\n\n").trim();
  return text ? { ok: true, text: text.slice(0, MAX_TEXT), title: got.title, pages: got.pages.length, more: got.more || text.length > MAX_TEXT } : no("이 노션 페이지에는 읽을 글이 없어요.");
}

/** 새 페이지를 넣을 수 있는, 허락한 페이지 */
export interface NotionPlace { id: string; title: string }
type NotionNo = { ok: false; code: NotionCode; reason: string };
export async function notionPlaces() {
  await wakeBackend();
  return api<{ ok: true; pages: NotionPlace[] } | NotionNo>("notion/pages");
}
/** 고른 페이지 아래에 새 페이지로 넣는다. 있던 글은 바꾸지 않는다. more면 앞부분만 들어간 것 */
export const writeNotion = (parent: string, title: string, lines: { tag: string; text: string }[]) =>
  api<{ ok: true; url: string; more: boolean } | NotionNo>("notion/write", { method: "POST", body: { parent, title: title.slice(0, 200), lines: lines.slice(0, 2000).map(({ tag, text }) => ({ tag, text: text.slice(0, 6000) })) } });

export async function readLink(url: string, before?: string, me?: string): Promise<LinkText> {
  const kind = linkKind(url);
  return kind === "notion" ? readNotion(url) : kind === "github" ? readGithub(url, before, me) : no("이 사이트는 밖에서 글을 읽을 수 없어요. 페이지를 PDF로 저장해서 위에 올려 주세요.");
}
