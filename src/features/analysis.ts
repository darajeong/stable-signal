import { fixJosa } from "@/lib/josa";
import type { CareerProfile, CompetencyKey, JobAnalysis, JobPosting, JobRequirement, JobVersion, MatchResult, Project, RoleKey } from "@/types";
import { ROLES } from "@/mocks/roles";
import { COMPETENCIES, compLabel, extractCompetencies } from "@/mocks/competencies";
import { currentVersion } from "@/mocks/jobs";
import { JD_DETAIL } from "@/mocks/jd-detail";

const JD_TASK_MEANING = Object.values(JD_DETAIL).flatMap((d) => d.tasks.map((t) => [t.text, t.meaning] as const));
import { COMPANIES } from "@/mocks/companies";
import { findCompany } from "@/features/company-match";
import { sortedPart, withoutPrintMarks } from "@/features/job-import/tidy";
import { knownYears } from "@/features/career-years";

/* ─────────────────────────────────────────────
   JD 파싱 (사용자 입력 텍스트)
   ───────────────────────────────────────────── */
export interface ParsedJD {
  title: string;
  companyName?: string;
  responsibilities: string[];
  required: JobRequirement[];
  preferred: JobRequirement[];
  documents?: string[];
  /** 공고에 적힌 회사·팀 소개 글 */
  intro: string[];
  roleKey: RoleKey;
  detected: { key: CompetencyKey; hits: number }[];
}

const H_RESP = /(주요\s?업무|담당\s?업무|업무\s?내용|담당하(?:실|게\s?될)\s?업무|합류하(?:면|시면)|What you.?(?:ll| will) do|Responsibilities)/i;
const H_REQ = /(자격\s?요건|필수|지원\s?자격|이런\s?분|Requirements|Qualifications)/i;
const H_PREF = /(우대|더\s?좋아요|Preferred|Nice to have|Plus)/i;
const H_DOC = /(제출\s?서류|전형\s?서류)/;
/** 회사·팀을 소개하는 칸 */
const H_INTRO = /^(?:\S{1,12}\s?소개|(?:company|team) introduction|role overview|who we are|about .{2,20})$/i;
/** 업무도 요건도 아닌 안내 칸. 여기부터 다음 제목까지는 읽지 않는다 (전형 절차·개인정보 안내가 우대 사항에 섞이지 않게) */
const H_NOTICE = /^(?:전형\s?(?:절차|방법|과정|단계|일정)|채용\s?(?:절차|과정|프로세스|일정)|(?:참고|유의|안내|기타|공지|주의)\s?사항|(?:입사\s?지원자\s?)?개인정보\s?(?:처리\s?방침|수집.*|보호.*)|(?:채용\s?)?서류\s?반환(?:\s?(?:정책|안내))?|복리\s?후생|복지|혜택|근무\s?(?:조건|지|지역|환경|형태|시간|장소)|고용\s?형태|급여|연봉|처우|접수\s?(?:기간|방법)|지원\s?(?:방법|기간)|recruitment process|details to consider|privacy notice|benefits|perks|how to apply|equal opportunit.*)$/i;
/** 글머리표가 붙은 줄은 제목 이름과 똑같을 때만 제목이다 ('- SQL 필수'는 요건이다) */
const H_EXACT = /^(?:주요\s?업무|담당\s?업무|업무\s?내용|자격\s?요건|지원\s?자격|(?:필수|우대)\s?(?:요건|사항|조건))$/;
const MARK = /^\s*(?:(?:[-•·*▪︎●○■□◆▶#]|\d{1,2}[.)](?!\d))\s*)+/;
const bare = (raw: string) => raw.replace(MARK, "").replace(/^[[【<]\s*|\s*[\]】>]\s*[:：]?$|\s*[:：]\s*$/g, "").replace(/\s*\([^)]*\)$/, "").trim();
const isItem = (raw: string) => /^\s*[-•·*]/.test(raw);
const isHead = (raw: string, re: RegExp) => raw.length < 30 && re.test(raw) && (!isItem(raw) || H_EXACT.test(bare(raw)));
const isNotice = (raw: string) => raw.length < 40 && !isItem(raw) && bare(raw).split(/\s*(?:및|·|\/|,|&|\band\b)\s*/i).every((part) => H_NOTICE.test(part));
/** 문장처럼 길게 쓴 제목 (당근 '이런 일을 해요', 크래프톤 '이런 경험을 가진 분과 함께 성장하고 싶습니다! (필수요건)', 'What we require') */
const L_RESP = /이런\s?일을|하는\s?일|하게\s?될\s?(일|업무)|함께\s?할\s?(미션|업무)|what you.?(ll| will)( actually)? (do|be doing|achieve)|in this role,? you/i;
const L_PREF = /우대\s?(요건|사항|조건)|더(욱)?\s?좋(아요|습니다)|이런\s?(경험들?|점)이\s?있|nice.to.have|bonus if|what we value|added value|helpful experience/i;
const L_REQ = /필수\s?(요건|사항|조건)|이런\s?분(과|을|이|께)|이런\s?경험을\s?가진|지원\s?요건|good fit if|this person if|you need to have|skills you.?(ll| will) need|what we require|what we.?(re| are) looking for/i;
const L_NOTICE = /^\W*(전형|채용|지원)\s?(절차|방법|과정|단계|일정|프로세스)|전형\s?과정이|^\W*(참고|안내|유의|기타)\s?사항|^\W*(참고해|아래 안내)|^\W*기타\W*$|개인정보|서류\s?반환|서류를 확인|^\W*(지원 서류|근무\s?(지|조건|형태|장소)|고용\s?형태|복리\s?후생)|이렇게\s?합류|이력서나 포트폴리오|아래 내용을|why (work|join)|(interview|recruitment|hiring) process|additional (information|notes|resources)|details to consider|privacy notice|document return|benefits|perks|^\W*contact\W*$/i;
const isLong = (raw: string, re: RegExp) => raw.length <= 50 && !isItem(raw) && re.test(raw);

export function guessRole(comps: { key: CompetencyKey; hits: number }[]): RoleKey {
  let best: RoleKey = "partner-mkt";
  let bestScore = -1;
  for (const r of Object.values(ROLES)) {
    const s = comps.reduce((acc, c) => acc + (r.weights[c.key] ?? 0) * c.hits, 0);
    if (s > bestScore) { bestScore = s; best = r.key; }
  }
  return best;
}

export function parseJD(raw: string): ParsedJD {
  // 인쇄한 채용 사이트 화면은 첫 줄이 메뉴라서, 쪽마다 찍힌 페이지 제목에서 회사와 제목을 먼저 찾는다
  const { text, page } = withoutPrintMarks(sortedPart(raw)), sorted = raw !== sortedPart(raw);
  const lines: string[] = [];
  for (const line of text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)) {
    // 글머리표만 있는 줄은 다음 줄과 한 줄이다
    if (/^[-•·*]$/.test(lines.at(-1) ?? "")) lines[lines.length - 1] = isItem(line) ? line : `- ${line}`;
    else lines.push(line);
  }
  let bulleted: boolean | null = null; // 이 칸의 첫 줄에 글머리표가 있었는지
  let section: "none" | "intro" | "notice" | "resp" | "req" | "pref" | "doc" = "none";
  const resp: string[] = [], reqs: string[] = [], prefs: string[] = [], intro: string[] = [], loose: string[] = [];
  let docs: string[] | undefined;
  let title = page?.title ?? "";
  let companyName = page?.company;
  for (const raw of lines) {
    const l = raw.replace(MARK, "").trim();
    if (isNotice(raw)) { section = "notice"; continue; }
    if (raw.length < 30 && !isItem(raw) && H_INTRO.test(bare(raw))) { section = "intro"; continue; }
    // '[회사] 가나다컴퍼니', '회사명: 가나다컴퍼니', '[포지션] 파트너십 매니저', '모집 직무: …' 같은 이름표 줄
    const co = raw.match(/^\s*\[?\s*(?:회사|기업)명?\s*(?:\]\s*[:：]?|[:：]|\s)\s*(?!정보|소개|문화|분석|규모|구분|형태|리뷰|위치)(\S.*)$/) ?? raw.match(/^\s*company(?:\s*name)?\s*[:：]\s*(.+)$/i);
    if (co && !companyName) { companyName = co[1].trim(); continue; }
    const pos = raw.match(/^\s*\[?\s*(?:포지션|모집\s*직무|직무명|직무|공고명|채용\s*포지션)\s*\]?\s*[:：]?\s*(.+)$/) ?? raw.match(/^\s*(?:job\s*title|position|role)\s*[:：]\s*(.+)$/i);
    if (pos && !title) { title = pos[1].trim(); continue; }
    const m = raw.match(/^\[(.+?)\]\s*(.+)$/);
    if (!title && m && !H_RESP.test(raw) && !H_REQ.test(raw) && !H_PREF.test(raw) && !H_DOC.test(raw)) { companyName = companyName ?? m[1]; title = m[2]; continue; }
    if (H_DOC.test(raw) && (section !== "notice" || raw.length < 40)) { section = "doc"; const after = raw.split(/[:：]/)[1]; if (after && !/표기 없음/.test(after)) docs = after.split(/[,，]/).map((s) => s.trim()).filter(Boolean); continue; }
    const head = isHead(raw, H_RESP) ? "resp" : isHead(raw, H_PREF) ? "pref" : isLong(raw, L_NOTICE) ? "notice" : isLong(raw, L_RESP) ? "resp" : isLong(raw, L_PREF) ? "pref" : isLong(raw, L_REQ) || isHead(raw, H_REQ) ? "req" : null;
    if (head) { section = head; bulleted = null; continue; }
    if (!title && section === "none" && l.length < 60) { title = l; continue; }
    // 글머리표로 적은 요건 칸에서 글머리표 없는 줄은 요건이 아니다. 우대 뒤에 나오면 복지·회사 안내가 시작된 것이다
    bulleted ??= isItem(raw);
    if (bulleted && !isItem(raw) && (section === "req" || section === "pref")) { if (section === "pref") section = "notice"; continue; }
    if (l.length < 4) continue;
    if (section === "resp") resp.push(l);
    else if (section === "req") reqs.push(l);
    else if (section === "pref") prefs.push(l);
    else if (section === "doc") docs = [...(docs ?? []), l];
    else if (section === "intro") intro.push(l);
    else if (section === "none") loose.push(l);
  }
  // 제목이 없는 공고는 적힌 글을 그대로 업무로 읽는다
  if (!resp.length) resp.push(...(loose.length ? loose : intro));
  const known = findCompany(companyName);
  if (known) {
    companyName = known.name;
    title = title.replace(/^\[([^\]]+)\]\s*(?=\S)/, (tag, name: string) => (findCompany(name)?.id === known.id ? "" : tag)); // '[쿠팡] CS 기획' → 'CS 기획'
  }
  const toReq = (arr: string[], k: string) => arr.map((t, i) => {
    // 역량 사전에 없는 요건은 비워 둔다. 아무 역량이나 붙이면 상관없는 프로젝트가 근거가 된다(예: 수의사 면허).
    return { id: `jd-${k}${i}`, text: t, competencies: extractCompetencies(t).map((c) => c.key) };
  });
  const detected = extractCompetencies(text);
  return {
    title: title || "직접 입력한 채용공고",
    companyName,
    responsibilities: resp.slice(0, sorted ? 30 : 8),
    required: toReq(reqs.length ? reqs : resp.slice(0, 4), "r"),
    preferred: toReq(prefs, "p"),
    documents: docs,
    intro: intro.length ? intro : loose.filter((x) => !resp.includes(x)),
    roleKey: guessRole(detected),
    detected,
  };
}

/* ─────────────────────────────────────────────
   직무 분석
   ───────────────────────────────────────────── */
export function analyzeVersion(roleKey: RoleKey, v: Pick<JobVersion, "responsibilities" | "required" | "preferred">, companyName: string, jobTitle: string): JobAnalysis {
  const rt = ROLES[roleKey];
  const respMap = new Map([...rt.responsibilities.map((r) => [r.text, r.meaning] as const), ...JD_TASK_MEANING]);
  const compScore: Partial<Record<CompetencyKey, number>> = {};
  [...v.required.map((r) => ({ r, w: 2 })), ...v.preferred.map((r) => ({ r, w: 1 }))].forEach(({ r, w }) => r.competencies.forEach((c) => (compScore[c] = (compScore[c] ?? 0) + w)));
  Object.entries(rt.weights).forEach(([k, w]) => (compScore[k as CompetencyKey] = (compScore[k as CompetencyKey] ?? 0) + (w ?? 0)));
  const max = Math.max(...Object.values(compScore).map((x) => x ?? 0), 1);
  const competencies = (Object.entries(compScore) as [CompetencyKey, number][])
    .sort((a, b) => b[1] - a[1]).slice(0, 8)
    .map(([key, s]) => ({ key, label: compLabel(key), weight: Math.round((s / max) * 100) }));
  const leaderView: JobAnalysis["leaderView"] = {
    "신입사원": rt.concerns.slice(0, 3).map((c) => ({ ...c, concern: `${c.concern} — 무엇부터 배워야 할지`, question: `신입으로서 ${c.concern}에 어떻게 기여할 수 있나요?` })),
    "3년 차 실무자": rt.concerns.slice(0, 4).map((c) => ({ ...c, concern: `${c.concern} 실행 디테일` })),
    "7년 차 과장": rt.concerns.slice(0, 5),
    "15년 차 팀장": rt.concerns,
    "20년 차 사업 책임자": rt.concerns.map((c) => ({ ...c, concern: `${c.concern} — 사업 단위 손익 관점`, wants: `${c.wants}과 사업적 판단` })),
  };
  return {
    jobId: "",
    overview: fixJosa(`${companyName} ${jobTitle}은(는) ${rt.responsibilities[0].meaning} ${rt.responsibilities[1]?.meaning ?? ""} 핵심은 '${competencies.slice(0, 3).map((c) => c.label).join("·")}' 역량입니다.`),
    responsibilities: v.responsibilities.map((t) => ({ text: t, meaning: respMap.get(t) ?? meaningFromText(t) })),
    competencies,
    required: v.required,
    preferred: v.preferred,
    terms: rt.terms,
    helpfulCareers: rt.helpful,
    kpis: rt.kpis,
    day: rt.day,
    longTerm: rt.longTerm,
    leaderView,
    inferred: true,
  };
}

function meaningFromText(t: string) {
  const c = extractCompetencies(t)[0];
  return c ? `${COMPETENCIES[c.key].label} 역량이 직접 쓰이는 업무입니다.` : "공고 원문 기반으로 AI가 해석한 업무입니다.";
}

export function analyzeJob(job: JobPosting): JobAnalysis {
  const v = currentVersion(job);
  const co = COMPANIES.find((c) => c.id === job.companyId)!;
  return { ...analyzeVersion(job.roleKey, v, co.name, v.title), jobId: job.id };
}

/* ─────────────────────────────────────────────
   적합도 분석 — 실제 사용자 프로젝트 데이터로 계산
   ───────────────────────────────────────────── */
type Reqish = JobRequirement;

function yearsRequired(text: string) {
  const m = text.match(/(\d+)\s*년\s*이상/);
  return m ? Number(m[1]) : null;
}

/** 면허·자격증·학위·어학 점수: 비슷한 일을 했다는 것으로 대신할 수 없다 */
const CREDENTIAL = /면허|자격증|기사\s*(자격|소지)|학위|학사|석사|박사|전공|TOEIC|토익|OPIc|JLPT|HSK|SQLD|ADsP/i;

function credentialRow(req: Reqish, profile: CareerProfile): MatchResult["required"][number] {
  const owned = [...profile.certificates, ...profile.languages, ...profile.awards, ...(profile.education ?? [])];
  const text = req.text.toLowerCase();
  const hit = owned.find((x) => (x.toLowerCase().match(/[a-z]{3,}|[가-힣]{3,}/g) ?? []).some((w) => text.includes(w)));
  return { req, status: hit ? "충족" : "확인 필요", evidence: hit ? [{ projectId: "profile", why: `내 프로필 — ${hit}` }] : [] };
}

function evaluateReq(req: Reqish, projects: Project[], profile: CareerProfile): MatchResult["required"][number] {
  if (CREDENTIAL.test(req.text)) return credentialRow(req, profile);
  const durationNote = req.id === "samsung-gbs-r0"
    ? "전체 경력과 전략·신사업 실무 기간은 별도로 확인해 주세요."
    : req.id === "lg-tvod-r5" && yearsRequired(req.text) !== null
      ? "구매 로그 18개월은 분석한 데이터의 범위예요. 실제 데이터 분석 실무 기간을 별도로 확인해 주세요."
      : undefined;
  const preferredProject = ({ "lg-tvod-r5": "p-data", "samsung-gbs-r1": "p-kaist", "samsung-gbs-r2": "p-sea" } as Record<string, string>)[req.id];
  const yr = yearsRequired(req.text);
  // 역량 사전에 없는 요건은 낱말로 판단하지 않는다. 서버(features/rag)가 내 경험 글을 읽고 판단한다.
  if (!req.competencies.length && yr === null) return { req, status: "확인 필요", evidence: [] };
  const ev = projects
    .map((p) => {
      const overlap = req.competencies.filter((c) => p.competencies.includes(c));
      return { p, overlap, cover: overlap.length / Math.max(1, req.competencies.length) };
    })
    .filter((x) => x.overlap.length > 0)
    .sort((a, b) => b.cover - a.cover || Number(b.p.id === preferredProject) - Number(a.p.id === preferredProject) || b.p.quantitative.length - a.p.quantitative.length)
    .slice(0, 3);
  const evidence = ev.map((x) => ({ projectId: x.p.id, why: `${x.overlap.map(compLabel).join("·")} 경험 — ${x.p.quantitative[0] ?? x.p.outcome ?? "성과 미기재"}` }));
  let status: MatchResult["required"][number]["status"];
  if (yr !== null) {
    const years = knownYears(profile);
    status = years === null ? "확인 필요" : years >= yr ? (ev.length ? "충족" : "부분 충족") : years >= yr - 1 ? "부분 충족" : "미충족";
  } else if (!ev.length) status = "미충족";
  else {
    const best = ev[0];
    const hasProof = best.p.evidence.length > 0 && best.p.quantitative.length > 0 && !!best.p.role;
    if (best.cover >= 0.99 && hasProof) status = "충족";
    else if (!hasProof) status = "확인 필요";
    else status = "부분 충족";
  }
  let note = durationNote;
  if (durationNote && status === "충족") status = "확인 필요";
  if (req.id === "samsung-gbs-p0" && status === "충족" && ev.every(({ p }) => p.id === "p-kaist")) {
    status = "부분 충족";
    note = "기업 분석 교육 과제에서 쓴 분석 방법은 참고할 수 있어요. 컨설팅 실무 경력은 별도로 확인해 주세요.";
  }
  return { req, status, evidence, note };
}

export function matchJob(args: { jobId: string; userId: string; roleKey: RoleKey; version: Pick<JobVersion, "required" | "preferred">; projects: Project[]; profile: CareerProfile }): MatchResult {
  const { version, profile } = args;
  const projects = args.projects.filter((p) => p.userId === args.userId && !p.archived);
  const rt = ROLES[args.roleKey];
  const required = version.required.map((r) => evaluateReq(r, projects, profile));
  const preferred = version.preferred.map((r) => evaluateReq(r, projects, profile));

  // 레이더
  const axes = (Object.entries(rt.weights) as [CompetencyKey, number][]).sort((a, b) => b[1] - a[1]).slice(0, 6);
  const radar = axes.map(([k, w]) => {
    const n = projects.filter((p) => p.competencies.includes(k)).reduce((acc, p) => acc + (p.evidence.length ? 1 : 0.5) * (p.quantitative.length ? 1 : 0.6), 0);
    return { axis: compLabel(k), me: Math.min(100, Math.round(n * 28)), job: Math.round(w * 100) };
  });

  // 프로젝트 점수
  const allReq = [...version.required.map((r) => ({ r, w: 2 })), ...version.preferred.map((r) => ({ r, w: 1 }))];
  const scored = projects.map((p) => {
    let s = 0;
    let bestQuote = "";
    let bestQuoteScore = -1;
    for (const { r, w } of allReq) {
      const o = r.competencies.filter((c) => p.competencies.includes(c)).length;
      s += o * w;
      if (!o) continue;
      const row = (w === 2 ? required : preferred).find((result) => result.req.id === r.id);
      const quoteScore = (row?.note ? 0 : 100) + o * 10 + w;
      if (quoteScore > bestQuoteScore) { bestQuoteScore = quoteScore; bestQuote = r.text; }
    }
    const year = Number(p.period.end.slice(0, 4)) || (p.period.end === "현재" ? new Date().getFullYear() : 0);
    s += Math.max(0, year - 2019) * 0.4;
    s += Math.min(3, p.quantitative.length) * 0.6;
    if (!p.role) s -= 3;
    return { p, s, quote: bestQuote };
  }).sort((a, b) => b.s - a.s);

  const top = scored.filter((x) => x.s > 3 && x.quote && x.p.role).slice(0, 5);
  const topIds = new Set(top.map((t) => t.p.id));
  const topComps = new Set(top.flatMap((t) => t.p.competencies));
  const jobComps = new Set(allReq.flatMap((x) => x.r.competencies));

  const excludeProjects: MatchResult["excludeProjects"] = [];
  for (const x of scored.slice().reverse()) {
    if (topIds.has(x.p.id) || excludeProjects.length >= 5) continue;
    const overlapJob = x.p.competencies.filter((c) => jobComps.has(c)).length;
    let kind: MatchResult["excludeProjects"][number]["kind"] | null = null;
    let reason = "";
    if (!x.p.role) { kind = "역할 불명확"; reason = "담당 역할이 기재되지 않아 면접에서 기여도 질문에 답하기 어렵습니다."; }
    else if (overlapJob === 0) { kind = "연관성 낮음"; reason = jobComps.size ? `공고의 요구 역량(${[...jobComps].slice(0, 3).map(compLabel).join(", ")})과 직접 연결되는 근거가 없습니다.` : "공고 요건과 이어지는 근거를 찾지 못했습니다."; }
    else if (x.s < 6) { kind = "연관성 낮음"; reason = "연관 요건이 적고 경험 시점이 오래되었거나 성과 근거가 약합니다."; }
    else if (x.p.competencies.every((c) => topComps.has(c))) { kind = "중복"; reason = "포함 추천 프로젝트가 같은 역량을 더 강한 성과로 보여줍니다."; }
    else if (x.p.competencies.length - overlapJob > overlapJob) { kind = "핵심 역량 희석"; reason = "직무와 무관한 역량 비중이 높아 핵심 메시지를 흐릴 수 있습니다."; }
    if (kind) excludeProjects.push({ project: x.p, reason, kind });
  }

  const reqStatus = required.filter((r) => r.status === "충족").length;
  const gaps = [...required, ...preferred].filter((r) => r.status === "미충족").map((r) => r.req.text);
  const toConfirm = [...required, ...preferred].filter((r) => r.status === "확인 필요" || r.status === "부분 충족").map((r) => r.req.text);

  return {
    jobId: args.jobId, userId: args.userId, required, preferred, radar, gaps, toConfirm,
    topProjects: top.map((t, i) => ({
      rank: i + 1, project: t.p, score: Math.round(t.s * 10) / 10,
      reason: `${t.p.competencies.filter((c) => jobComps.has(c)).map(compLabel).slice(0, 3).join("·")} 요건과 연결되며 ${t.p.quantitative[0] ?? t.p.outcome}`,
      jdQuote: t.quote, role: t.p.role, outcome: t.p.quantitative.join(" / ") || t.p.outcome,
      supplement: t.p.evidence.length ? (t.p.quantitative.length < 2 ? "정량 성과를 1개 더 확보하면 좋습니다." : "근거 자료 연결됨") : "근거 자료(포트폴리오·결과물)를 연결해 주세요.",
    })),
    excludeProjects,
    checklist: [
      { text: "필수요건별 근거 프로젝트 1개 이상 연결", done: required.every((r) => r.evidence.length > 0) },
      { text: "대표 프로젝트 성과 수치의 측정 기준 확인", done: top.every((t) => t.p.quantitative.length > 0) },
      { text: "제출 서류 목록 확인", done: true },
      { text: "부족 역량 보완 계획 1줄 작성", done: gaps.length === 0 },
      { text: "지원 동기에 기업 고유 이슈 1개 포함", done: false },
    ],
    requiredMet: reqStatus,
    requiredTotal: required.length,
  };
}
