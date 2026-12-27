/**
 * 채용 페이지 URL → 공개 채용 API 주소.
 *
 * - Greenhouse: boards.greenhouse.io/{보드}/jobs/{번호}, job-boards.greenhouse.io/…, 또는 회사 채용 페이지에 붙는 ?gh_jid={번호}
 *   (회사 페이지는 보드 이름을 모르니 도메인 이름으로 추측한다. 예: www.coupang.jobs → coupang)
 * - Lever: jobs.lever.co/{회사}/{공고ID}
 * - Ashby: jobs.ashbyhq.com/{회사}/{공고ID} (공고 하나만 주는 주소가 없어 회사 목록에서 찾는다)
 * - SmartRecruiters: jobs.smartrecruiters.com/{회사}/{공고ID}-{제목}
 * - 그 밖의 사이트(사람인·잡코리아·회사 자체 페이지)는 null → 화면이 "본문을 붙여넣어 주세요"를 안내한다.
 *
 * API 주소는 여기서 직접 만들고 보드·회사 이름은 영문·숫자와 - _ .만 허용한다(첫 글자는 영문·숫자).
 * 그래서 서버가 사용자가 넣은 아무 주소로나 요청을 보내지 않는다.
 */
export type JobSource =
  | { kind: "greenhouse"; board: string; id: string }
  | { kind: "lever"; company: string; id: string }
  | { kind: "ashby"; company: string; id: string }
  | { kind: "smart"; company: string; id: string };

const SLUG = /^[a-z0-9][a-z0-9._-]{0,62}$/i;
const NUM = /^\d{1,15}$/;
const NUM_LONG = /^\d{6,20}$/;
const LEVER_ID = /^[0-9a-f-]{20,40}$/i;
const SKIP_LABELS = new Set(["www", "about", "careers", "career", "jobs", "job", "recruit", "apply", "boards", "job-boards", "co", "com", "net", "kr", "io"]);

export function parseJobUrl(input: string): JobSource | null {
  let url: URL;
  try {
    const raw = input.trim();
    url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
  } catch {
    return null;
  }
  const host = url.hostname.toLowerCase();
  const parts = url.pathname.split("/").filter(Boolean);

  if (host === "jobs.lever.co" || host === "jobs.eu.lever.co") {
    const [company, id] = parts;
    return company && id && SLUG.test(company) && LEVER_ID.test(id) ? { kind: "lever", company: company.toLowerCase(), id } : null;
  }

  if (host === "jobs.ashbyhq.com") {
    const [company, id] = parts;
    return company && id && SLUG.test(company) && LEVER_ID.test(id) ? { kind: "ashby", company, id: id.toLowerCase() } : null;
  }

  if (host === "jobs.smartrecruiters.com" || host === "careers.smartrecruiters.com") {
    const [company, page = ""] = parts, id = page.split("-")[0];
    return company && SLUG.test(company) && NUM_LONG.test(id) ? { kind: "smart", company, id } : null;
  }

  if (host.endsWith("greenhouse.io")) {
    const jobsAt = parts.indexOf("jobs");
    const board = parts[0] === "embed" ? url.searchParams.get("for") ?? "" : parts[0];
    const id = jobsAt >= 0 ? parts[jobsAt + 1] : url.searchParams.get("token") ?? "";
    return board && SLUG.test(board) && id && NUM.test(id) ? { kind: "greenhouse", board: board.toLowerCase(), id } : null;
  }

  const ghId = url.searchParams.get("gh_jid");
  if (ghId && NUM.test(ghId)) {
    const board = url.searchParams.get("for") ?? guessBoard(host);
    return board && SLUG.test(board) ? { kind: "greenhouse", board: board.toLowerCase(), id: ghId } : null;
  }
  return null;
}

/** 도메인과 보드 이름이 다른 회사 */
const BOARD_NAMES: Record<string, string> = { furiosa: "furiosaai" };

/** www.coupang.jobs → coupang, careers.example.com → example */
function guessBoard(host: string) {
  const label = host.split(".").find((part) => !SKIP_LABELS.has(part));
  return label ? BOARD_NAMES[label] ?? label : null;
}

export function apiUrlFor(src: JobSource) {
  if (src.kind === "greenhouse") return `https://boards-api.greenhouse.io/v1/boards/${src.board}/jobs/${src.id}`;
  if (src.kind === "ashby") return `https://api.ashbyhq.com/posting-api/job-board/${src.company}`;
  if (src.kind === "smart") return `https://api.smartrecruiters.com/v1/companies/${src.company}/postings/${src.id}`;
  return `https://api.lever.co/v0/postings/${src.company}/${src.id}?mode=json`;
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", "#39": "'" };

function decode(text: string) {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+\d*);/gi, (m, e: string) => {
    if (e[0] === "#") {
      const code = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : m;
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

/** 공고 HTML → 읽기 좋은 글. Greenhouse는 HTML이 한 번 더 이스케이프돼(&lt;p&gt;) 와서 먼저 풀어 준다. */
export function htmlToText(html: string) {
  const unescaped = /&lt;\/?[a-z]/i.test(html) ? decode(html) : html;
  const text = unescaped
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, "")
    .replace(/<li[^>]*>/gi, "\n- ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|h[1-6]|ul|ol|tr|section)>/gi, "\n")
    .replace(/<[^>]+>/g, "");
  return decode(text)
    .replace(/[ \t ]+/g, " ")
    .split("\n")
    .map((line) => line.trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export type ImportedJob = {
  title: string;
  company: string;
  location: string;
  text: string;
  source: "Greenhouse" | "Lever" | "Ashby" | "SmartRecruiters";
  url: string;
};

type GreenhouseJob = { title?: string; content?: string; absolute_url?: string; location?: { name?: string }; company_name?: string };
type AshbyJob = { id?: string; title?: string; location?: string; descriptionPlain?: string; descriptionHtml?: string; jobUrl?: string };
/** SmartRecruiters는 회사 소개, 하는 일, 요건을 나눠서 준다 */
export type SmartAd = { sections?: Record<string, { title?: string; text?: string } | undefined> };
type SmartJob = { name?: string; active?: boolean; postingUrl?: string; company?: { name?: string }; location?: { city?: string; region?: string }; jobAd?: SmartAd };
export const smartText = (ad?: SmartAd) => ["companyDescription", "jobDescription", "qualifications", "additionalInformation"]
  .map((name) => ad?.sections?.[name]).filter((part) => part?.text?.trim()).map((part) => `${part!.title ?? ""}\n${htmlToText(part!.text!)}`).join("\n\n");
type LeverJob = { text?: string; descriptionPlain?: string; description?: string; additionalPlain?: string; hostedUrl?: string; categories?: { location?: string }; lists?: { text?: string; content?: string }[] };

/** API 응답 → 분석 입력창에 넣을 본문. 회사·제목을 맨 위에 붙여 분석이 회사 이름을 알 수 있게 한다. */
export function toImportedJob(src: JobSource, data: unknown, pageUrl: string): ImportedJob {
  if (src.kind === "greenhouse") {
    const d = data as GreenhouseJob;
    const company = d.company_name || src.board;
    const body = htmlToText(d.content ?? "");
    return finish(d.title ?? "", company, d.location?.name ?? "", body, "Greenhouse", d.absolute_url || pageUrl);
  }
  if (src.kind === "ashby") {
    const d = (data as { jobs?: AshbyJob[] }).jobs?.find((job) => job.id === src.id) ?? {};
    // descriptionPlain은 목록 표시가 빠져 있어 HTML을 먼저 쓴다
    return finish(d.title ?? "", src.company, d.location ?? "", htmlToText(d.descriptionHtml ?? "") || (d.descriptionPlain ?? ""), "Ashby", d.jobUrl || pageUrl);
  }
  if (src.kind === "smart") {
    const d = data as SmartJob;
    // 내린 공고는 본문 없이 돌려준다. 부르는 쪽이 '없는 공고'로 알린다
    return finish(d.name ?? "", d.company?.name || src.company, d.location?.city ?? "", d.active === false ? "" : smartText(d.jobAd), "SmartRecruiters", d.postingUrl || pageUrl);
  }
  const d = data as LeverJob;
  const lists = (d.lists ?? []).map((l) => `${l.text ?? ""}\n${htmlToText(l.content ?? "")}`).join("\n\n");
  const body = [d.descriptionPlain || htmlToText(d.description ?? ""), lists, d.additionalPlain ?? ""].filter((s) => s.trim()).join("\n\n");
  return finish(d.text ?? "", src.company, d.categories?.location ?? "", body, "Lever", d.hostedUrl || pageUrl);
}

function finish(title: string, company: string, location: string, body: string, source: ImportedJob["source"], url: string): ImportedJob {
  // 첫 줄 "[회사] 직무"는 parseJD(src/features/analysis.ts)가 회사 이름·제목으로 읽는 형식이다.
  return { title, company, location, text: `[${company}] ${title}\n\n${body}`.trim(), source, url };
}
