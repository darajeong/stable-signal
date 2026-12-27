/** 공개 채용 API → 공고 검색 카드에 쓸 짧은 정보. 서버에서만 쓴다(src/app/api/real-jobs/route.ts). */
import { htmlToText, smartText, type SmartAd } from "@/features/job-import/parse";
import type { RoleKey } from "@/types";
import { BOARDS, type Board, type RealJob, type RealJobs } from "./boards";
import { IN_KOREA, placeOf } from "./places";

/** 실제 자리가 아니라 연락처만 받아 두는 공고 */
const POOL = /talent (pool|community|network)|expression of interest|general application|인재\s?풀|관심\s?등록/i;

const year = (n: string) => { const v = Number(n); return v >= 1 && v <= 20 ? v : undefined; };
const YEARS = /(\d{1,2})\s*(?:[~\-–]\s*\d{1,2}\s*)?(?:년\s*(?:차\s*)?(?:이상|이하|~|-|–|의|정도|내외)|년\s*[~\-–]|\+?\s*(?:or more\s+)?years?\b)|(\d{1,2})\s*[~\-–]\s*\d{1,2}\s*년/i;
const NEEDS = /^.{0,30}(자격|요건|qualifications?|requirements?|what you.{0,12}(bring|have|need)|who you are|you (may|might|will) be a good fit|이런 분|분을 찾|분이 필요|경험이 필요)/i;
const DUTIES = /^.{0,24}(업무\s*내용|주요\s*업무|담당\s*업무|수행\s*업무|하는\s*일|하게\s*될|이런\s*일|맡게|responsibilit|what you.{0,14}(do|be doing)|in this role|key role|the role|your (role|mission|impact)|the opportunity)/i;

const lines = (text: string) => text.split("\n").map((line) => line.trim()).filter(Boolean);
const isHeading = (line: string) => line.length <= 45 && !/^[-•·*]/.test(line);

/** 공고에 적힌 최소 경력. 제목 → 자격 요건 → 본문 순서로 처음 나오는 것 */
export function yearsOf(title: string, text: string) {
  const all = lines(text);
  const at = all.findIndex((line) => isHeading(line) && NEEDS.test(line));
  for (const part of [title, at >= 0 ? all.slice(at).join("\n") : ""]) {
    const found = part.match(YEARS);
    if (found) return year(found[1] ?? found[2]);
  }
  // 요건 제목을 못 찾으면 '경력·경험'과 함께 적힌 연수만 믿는다 ("설립 10년 이상" 같은 말을 거르려고)
  const line = at < 0 ? all.find((x) => YEARS.test(x) && /경력|경험|experience/i.test(x)) : undefined;
  const found = line?.match(YEARS);
  return found ? year(found[1] ?? found[2]) : undefined;
}

/** 공고의 '하는 일' 부분에서 앞의 몇 줄 */
export function summaryOf(text: string) {
  const all = lines(text);
  const at = all.findIndex((line) => isHeading(line) && DUTIES.test(line));
  if (at < 0) return undefined;
  const picked: string[] = [];
  for (const line of all.slice(at + 1, at + 12)) {
    const clean = line.replace(/^[-•·*]\s*/, "");
    if (picked.length && isHeading(line) && !/[.다요]$/.test(line) && (NEEDS.test(line) || line.length < 14)) break;
    if (clean.length > 5) picked.push(clean);
    if (picked.join(" · ").length > 130) break;
  }
  const joined = picked.join(" · ");
  return joined ? (joined.length > 140 ? `${joined.slice(0, 139)}…` : joined) : undefined;
}

/** 제목으로 본 직무. 우리 추천 직무와 이어지는 것만 */
const ROLE_WORDS: [RoleKey, RegExp][] = [
  ["partner-mkt", /제휴\s*마케|파트너\s*마케|partner(ship)?s? marketing/i],
  ["crm-mkt", /\bCRM\b|리텐션|멤버십\s*마케|lifecycle marketing/i],
  ["global-mkt", /글로벌\s*마케|해외\s*마케|브랜드\s*마케|(global|brand) marketing/i],
  ["digital-mkt", /퍼포먼스|디지털\s*마케|마케팅|마케터|marketing|marketer/i],
  ["customer-insight", /인사이트|insights?\b|\bVOC\b|user research|리서처/i],
  ["data-analyst", /데이터\s*분석|분석가|data analy|business (intelligence|analy)|\bBI\b/i],
  ["ai-strategy", /\bAI\b.{0,14}(전략|strategy)|(전략|strategy).{0,14}\bAI\b/i],
  ["ax-consulting", /\bAX\b|컨설턴트|컨설팅|consultant|deployment strategist/i],
  ["platform-bd", /사업\s*개발|business development|partnerships?\b|alliances?\b/i],
  ["new-biz", /신사업|신규\s*사업|corporate development|사업\s*전략/i],
  ["pm", /product (manager|owner)|프로덕트\s*(매니저|오너)|\bP[MO]\b/i],
  ["service-planner", /서비스\s*기획|기획자/i],
];
/** 데이터를 다루더라도 QA·시험 자리는 분석 직무가 아니다 */
export const roleOf = (title: string) => /\bQA\b/i.test(title) ? undefined : ROLE_WORDS.find(([, words]) => words.test(title))?.[0];

const remoteOf = (raw = ""): RealJob["remote"] => /hybrid/i.test(raw) ? "하이브리드" : /remote/i.test(raw) ? "원격" : /on-?site/i.test(raw) ? "출근" : undefined;
const typeOf = (title: string, raw = ""): RealJob["type"] =>
  /인턴|\bintern(ship)?\b/i.test(`${title} ${raw}`) ? "인턴" : /계약직|\bcontract(or)?\b|temporary|기간제|freelance/i.test(`${title} ${raw}`) ? "계약직" : /part-?\s?time|파트\s?타임|아르바이트/i.test(`${title} ${raw}`) ? "파트타임" : /정규직|full-?\s?time|regular|permanent/i.test(raw) ? "정규직" : undefined;

const SOURCE: Record<Board["kind"], RealJob["source"]> = { greenhouse: "Greenhouse", lever: "Lever", ashby: "Ashby", smart: "SmartRecruiters" };

function card(board: Board, raw: { id: string; title: string; url: string; importUrl: string; location: string; remote?: string; type?: string; on: string; text: string }): RealJob {
  const title = raw.title.replace(/\s+/g, " ").trim();
  const type = typeOf(title, raw.type);
  const years = yearsOf(title, raw.text);
  return {
    id: `${board.kind}-${board.slug}-${raw.id}`, company: board.name, slug: board.slug, industry: board.industry, color: board.color,
    title, url: raw.url, importUrl: raw.importUrl, place: board.place ?? placeOf(raw.location, title), remote: remoteOf(raw.remote || (/remote/i.test(raw.location) ? "remote" : "")), type, years,
    entry: type === "인턴" || (!years && /신입|new grad|early career|entry[- ]level|경력\s*무관/i.test(`${title} ${raw.type ?? ""}`)) || undefined,
    role: roleOf(title), summary: summaryOf(raw.text), on: raw.on, source: SOURCE[board.kind],
  };
}

type Greenhouse = { id: number; title: string; absolute_url: string; location?: { name?: string }; first_published?: string; updated_at?: string; content?: string; metadata?: { name?: string; value?: unknown }[] | null };
type Ashby = { id: string; title: string; location?: string; secondaryLocations?: { location?: string }[]; workplaceType?: string | null; employmentType?: string; publishedAt?: string; jobUrl: string; descriptionHtml?: string; isListed?: boolean };
type Lever = { id: string; text: string; hostedUrl: string; createdAt?: number; workplaceType?: string; categories?: { commitment?: string; location?: string }; descriptionPlain?: string; lists?: { text?: string; content?: string }[] };
type Smart = { id: string; name: string; releasedDate?: string; company?: { identifier?: string }; location?: { city?: string; region?: string; remote?: boolean; hybrid?: boolean }; typeOfEmployment?: { label?: string }; jobAd?: SmartAd };

async function get<T>(url: string, end: number): Promise<T> {
  for (let turn = 0; ; turn++) {
    try {
      const response = await fetch(url, { headers: { accept: "application/json" }, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(Math.max(1, Math.min(15_000, end - Date.now()))) });
      if (!response.ok) throw new Error(String(response.status));
      return await response.json() as T;
    } catch (error) {
      if (turn || Date.now() > end - 2_000) throw error;
      await new Promise((done) => setTimeout(done, 500));
    }
  }
}

/** 한꺼번에 몰아서 요청하면 연결이 끊겨서 몇 개씩만 한다 */
async function pool<T, R>(items: T[], size: number, work: (item: T) => Promise<R>) {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => { while (next < items.length) { const i = next++; out[i] = await work(items[i]); } }));
  return out;
}

const real = (title: string, location: string, board: Board) => (!!board.place || IN_KOREA.test(location)) && !POOL.test(title);

export async function readBoard(board: Board, end: number): Promise<RealJob[]> {
  if (board.kind === "greenhouse") {
    const api = `https://boards-api.greenhouse.io/v1/boards/${board.slug}/jobs`;
    let rows = (await get<{ jobs: Greenhouse[] }>(board.whole ? `${api}?content=true` : api, end)).jobs.filter((x) => real(x.title, x.location?.name ?? "", board));
    if (!board.whole) rows = await pool(rows, 3, (x) => get<Greenhouse>(`${api}/${x.id}`, end).then((one) => ({ ...x, content: one.content }), () => x));
    return rows.map((x) => card(board, {
      id: String(x.id), title: x.title, url: x.absolute_url, importUrl: `https://job-boards.greenhouse.io/${board.slug}/jobs/${x.id}`, location: x.location?.name ?? "",
      type: String(x.metadata?.find((m) => m.name === "Employment Type")?.value ?? ""), on: x.first_published ?? x.updated_at ?? "", text: htmlToText(x.content ?? ""),
    }));
  }
  if (board.kind === "ashby") {
    const { jobs } = await get<{ jobs: Ashby[] }>(`https://api.ashbyhq.com/posting-api/job-board/${board.slug}`, end);
    return jobs.map((x) => ({ x, location: [x.location, ...(x.secondaryLocations ?? []).map((s) => s.location)].join("; ") }))
      .filter(({ x, location }) => x.isListed !== false && real(x.title, location, board))
      .map(({ x, location }) => card(board, { id: x.id, title: x.title, url: x.jobUrl, importUrl: x.jobUrl, location, remote: x.workplaceType ?? "", type: x.employmentType, on: x.publishedAt ?? "", text: htmlToText(x.descriptionHtml ?? "") }));
  }
  if (board.kind === "smart") {
    const api = `https://api.smartrecruiters.com/v1/companies/${board.slug}/postings`, seen = new Set<string>();
    // 같은 매장의 같은 자리를 여러 번 올리는 회사가 있어 하나만 남긴다
    const rows = (await get<{ content: Smart[] }>(`${api}?country=kr&limit=100`, end)).content.filter((x) => { const key = `${x.name.trim()}/${x.location?.city}`; return !POOL.test(x.name) && !seen.has(key) && seen.add(key); });
    const full = await pool(rows, 5, (x) => get<Smart>(`${api}/${x.id}`, end).then((one) => ({ ...x, jobAd: one.jobAd }), () => x));
    return full.map((x) => {
      const url = `https://jobs.smartrecruiters.com/${x.company?.identifier ?? board.slug}/${x.id}`;
      return card(board, {
        id: x.id, title: x.name, url, importUrl: url, location: `${x.location?.city ?? ""}, ${x.location?.region ?? ""}`, remote: x.location?.remote ? "remote" : x.location?.hybrid ? "hybrid" : "",
        type: x.typeOfEmployment?.label, on: x.releasedDate ?? "", text: smartText(x.jobAd),
      });
    });
  }
  const only = board.only ?? [];
  const rows = await get<Lever[]>(`https://api.lever.co/v0/postings/${board.slug}?mode=json${only.map((place) => `&location=${encodeURIComponent(place)}`).join("")}`, end);
  // 근무지가 여럿인 공고는 한국이 첫 번째인 것만 한국 공고로 본다
  return rows.filter((x) => !POOL.test(x.text) && only.includes(x.categories?.location ?? "")).map((x) => card(board, {
    id: x.id, title: x.text, url: x.hostedUrl, importUrl: x.hostedUrl, location: x.categories?.location ?? "", remote: x.workplaceType, type: x.categories?.commitment,
    on: x.createdAt ? new Date(x.createdAt).toISOString() : "", text: [x.descriptionPlain ?? "", ...(x.lists ?? []).map((l) => `${l.text ?? ""}\n${htmlToText(l.content ?? "")}`)].join("\n"),
  }));
}

/** 모든 회사를 읽는다. 몇 곳이 안 되어도 나머지는 보여 준다. 45초가 지나면 읽은 데까지만 쓴다 */
export async function readBoards(boards = BOARDS, limit = 45_000): Promise<RealJobs> {
  const end = Date.now() + limit;
  const failed: string[] = [];
  const found = await pool(boards, 6, (board) => readBoard(board, end).catch(() => { failed.push(board.name); return []; }));
  const seen = new Set<string>();
  const jobs = found.flat().filter((job) => job.on && !seen.has(job.id) && seen.add(job.id)).sort((a, b) => Date.parse(b.on) - Date.parse(a.on));
  return { jobs, companies: new Set(jobs.map((job) => job.company)).size, at: new Date().toISOString(), failed };
}
