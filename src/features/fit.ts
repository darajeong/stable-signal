/**
 * 나와의 적합도 — 채용공고 요구사항과 지금의 나를 비교한다.
 * 흐름: 요구사항 → 지금 가진 것 → 부족한 것 → 준비할 것 → 우선순위 상위 5개
 * 모든 값은 사용자가 올린 프로젝트·프로필로 계산한다 (지어낸 점수 없음).
 */
import type { CareerProfile, CompetencyKey, MatchResult, Project, RoleKey } from "@/types";
import { compLabel } from "@/mocks/competencies";
import { COMP_PREP, ROLE_PROFILE } from "@/mocks/role-insight";
import { certName } from "@/features/career-rows";
import { ADD_YEARS, knownYears, NO_YEARS } from "@/features/career-years";

type Status = MatchResult["required"][number]["status"];
export type Verdict = "지금 지원 가능" | "1~2년 준비 후 도전";

const STATUS_SCORE: Record<Status, number> = { 충족: 1, "부분 충족": 0.6, "확인 필요": 0.5, 미충족: 0 };
const yearsIn = (t: string) => { const m = t.match(/(\d+)\s*년\s*이상/); return m ? Number(m[1]) : null; };

/* ── 1. 한눈에 보기: 지금 지원 가능한가 ── */
export function readiness(m: MatchResult, profile: CareerProfile, careerMin = 0) {
  const req = m.required.length ? m.required.reduce((s, r) => s + STATUS_SCORE[r.status], 0) / m.required.length : 1;
  const pref = m.preferred.length ? m.preferred.reduce((s, r) => s + STATUS_SCORE[r.status], 0) / m.preferred.length : 1;
  const years = knownYears(profile), unknown = careerMin > 0 && years === null;
  const yearsGap = Math.max(0, careerMin - (years ?? careerMin));
  const score = Math.round(req * 70 + pref * 20 + (unknown || yearsGap === 1 ? 5 : yearsGap === 0 ? 10 : 0));
  const unmet = m.required.filter((r) => r.status === "미충족").length;
  const verdict: Verdict = score >= 60 && yearsGap <= 1 && unmet <= 1 ? "지금 지원 가능" : "1~2년 준비 후 도전";
  const reasons = [
    `필수 요건 ${m.required.length}개 중 ${m.requiredMet}개 충족${unmet ? ` · ${unmet}개는 근거 없음` : ""}`,
    unknown ? `요구 경력 ${careerMin}년 · ${NO_YEARS}` : careerMin ? `요구 경력 ${careerMin}년 · 내 경력 ${years}년${yearsGap ? ` (${yearsGap}년 부족)` : ""}` : years === null ? "경력 무관" : `경력 무관 · 내 경력 ${years}년`,
    `우대 사항 ${m.preferred.length}개 중 ${m.preferred.filter((r) => r.status === "충족").length}개 충족`,
  ];
  return { verdict, score, yearsGap, reasons };
}

/* ── 2. 요구사항별 비교 ── */
export interface CompareRow { id: string; evidence: MatchResult["required"][number]["evidence"]; note?: string; kind: "필수" | "우대"; text: string; status: Status; have: string[]; lack: string; prep: string; comp?: CompetencyKey; reason?: string; quotes?: { title: string; text: string }[] }

export function compareRows(m: MatchResult, projects: Project[], profile: CareerProfile): CompareRow[] {
  const byId = new Map(projects.map((p) => [p.id, p]));
  const years = knownYears(profile);
  const row = (kind: CompareRow["kind"], r: MatchResult["required"][number]): CompareRow => {
    const comp = r.req.competencies[0] as CompetencyKey | undefined;
    const guide = comp ? COMP_PREP[comp] : undefined;
    const yr = yearsIn(r.req.text);
    const have = r.evidence.map((e) => { const p = byId.get(e.projectId); return p ? `${p.name} — ${p.quantitative[0] ?? p.outcome ?? "성과 미기재"}` : e.why; });
    const short = yr !== null && years !== null && years < yr;
    if (yr !== null && years !== null && !r.note) have.unshift(`내 경력 ${years}년`);
    let lack = "—", prep = "근거 프로젝트를 지원서 앞쪽에 배치하기";
    if (short) { lack = `요구 경력보다 ${Math.round((yr - years) * 10) / 10}년 부족해요`; prep = "부족한 기간을 맡은 일의 범위와 숫자로 된 성과로 보완하기"; }
    else if (yr !== null && years === null && r.status !== "충족") { lack = NO_YEARS; prep = ADD_YEARS; }
    else if (r.status === "미충족") { lack = guide?.lack ?? "관련 근거가 없어요"; prep = guide?.prep ?? "해당하는 경험이나 자격이 있으면 내 경험·내 프로필에 적기"; }
    else if (r.status === "부분 충족") { lack = guide ? `일부만 근거가 있어요 · ${guide.lack}` : "일부만 근거가 있어요"; prep = guide?.prep ?? "부족한 부분을 보완할 경험 정리하기"; }
    else if (r.status === "확인 필요" && !r.evidence.length) { lack = "낱말만으로는 판단할 수 없는 요건이에요"; prep = "이 요건에 맞는 경험이나 자격이 있는지 확인하고 내 경험에 적기"; }
    else if (r.status === "확인 필요") { lack = "근거는 있지만 맡은 역할·성과 수치·근거 자료 중 빠진 게 있어요"; prep = "해당 프로젝트에 역할·숫자·자료를 채우기"; }
    if (r.note && !short) { lack = r.note; prep = r.note; }
    return { id: r.req.id, evidence: r.evidence, note: r.note, kind, text: r.req.text, status: r.status, have: have.length ? have : ["관련 경력·프로젝트가 아직 없어요"], lack, prep, comp, reason: r.reason, quotes: r.quotes };
  };
  return [...m.required.map((r) => row("필수", r)), ...m.preferred.map((r) => row("우대", r))];
}

/* ── 3. 객관적 준비사항: 현재 수준 vs 필요 수준 (1~5) ── */
export interface ObjItem { id: string; name: string; group: "역량" | "기술·도구" | "경력·어학·자격"; need: number; auto: number; current: number; note: string; unit?: "년" }

const has = (list: string[], word: string) => list.some((x) => x.toLowerCase().includes(word.toLowerCase()) || word.toLowerCase().includes(x.toLowerCase()));

export function objectiveItems(args: { roleKey: RoleKey; competencies: { key: CompetencyKey; weight: number }[]; m: MatchResult; projects: Project[]; profile: CareerProfile; careerMin?: number; reqTexts: string[]; levels?: Record<string, number> }): ObjItem[] {
  const { projects, profile, levels = {} } = args;
  const live = projects.filter((p) => !p.archived);
  const reqComps = new Set(args.m.required.flatMap((r) => r.req.competencies));
  const out: ObjItem[] = [];
  for (const c of args.competencies.slice(0, 6)) {
    const need = Math.min(5, (c.weight >= 85 ? 4 : c.weight >= 55 ? 3 : 2) + (reqComps.has(c.key) && c.weight >= 85 ? 1 : 0));
    const ps = live.filter((p) => p.competencies.includes(c.key));
    const strong = ps.filter((p) => p.quantitative.length && p.evidence.length).length;
    const skill = has(profile.skills, compLabel(c.key));
    const auto = Math.max(1, Math.min(5, 1 + strong + Math.min(1, ps.length - strong) + (skill ? 1 : 0)));
    out.push({ id: `c:${c.key}`, name: COMP_PREP[c.key]?.skill ?? compLabel(c.key), group: "역량", need, auto, current: levels[`c:${c.key}`] ?? auto, note: ps.length ? `관련 프로젝트 ${ps.length}개 (성과·자료까지 있는 것 ${strong}개)` : "관련 프로젝트가 아직 없어요" });
  }
  const tools = ROLE_PROFILE[args.roleKey].tools.slice(0, 4);
  for (const t of tools) {
    const name = t.replace(/\(.*\)/, "").trim();
    const inProjects = live.filter((p) => has(p.tools, name.split(/[·\s]/)[0])).length;
    const skill = has(profile.skills, name.split(/[·\s]/)[0]);
    const auto = Math.max(1, Math.min(5, 1 + (skill ? 1 : 0) + Math.min(3, inProjects)));
    const core = ["SQL", "Python", "Excel", "Figma", "Jira"].some((k) => name.startsWith(k));
    out.push({ id: `t:${name}`, name, group: "기술·도구", need: core ? 4 : 3, auto, current: levels[`t:${name}`] ?? auto, note: inProjects ? `프로젝트 ${inProjects}개에서 사용` : skill ? "보유 기술에 있어요" : "사용 근거가 없어요" });
  }
  const years = knownYears(profile);
  if (args.careerMin && years !== null) out.push({ id: "years", name: "요구 경력", group: "경력·어학·자격", need: args.careerMin, auto: years, current: years, note: `공고 기준 ${args.careerMin}년 이상`, unit: "년" });
  const texts = args.reqTexts.join(" ");
  if (/영어|English|글로벌|해외|외국어/.test(texts)) {
    const auto = profile.languages.length ? 3 + (profile.languages.some((l) => /OPIc AL|IH|토익스피킹 (8|7)|TOEIC 9/.test(l)) ? 1 : 0) : 1;
    out.push({ id: "lang", name: "영어·외국어", group: "경력·어학·자격", need: 4, auto, current: levels.lang ?? auto, note: profile.languages.length ? profile.languages.join(", ") : "어학 성적이 없어요" });
  }
  if (/자격|자격증|SQLD|ADsP|정보처리/.test(texts)) {
    const auto = profile.certificates.length ? 3 : 1;
    out.push({ id: "cert", name: "자격증", group: "경력·어학·자격", need: 3, auto, current: levels.cert ?? auto, note: profile.certificates.length ? profile.certificates.map(certName).join(", ") : "자격증이 없어요" });
  }
  return out;
}

/* ── 4. 주관적 준비사항 ── */
export interface SubjItem { name: string; ok: boolean; why: string; how: string; href?: string }

export function subjectiveItems(args: { m: MatchResult; projects: Project[]; practiceCount: number; hasResume: boolean; industry?: string; jobId?: string; companyId?: string }): SubjItem[] {
  const live = args.projects.filter((p) => !p.archived);
  const top = args.m.topProjects;
  const explained = top.filter((t) => t.project.quantitative.length && t.project.role).length;
  const collab = live.filter((p) => /협업|조율|리드|PM|팀|파트너|유관/.test(`${p.role} ${p.process}`)).length;
  const problem = live.filter((p) => p.problem && p.outcome).length;
  const industry = args.industry ? live.filter((p) => p.industries.includes(args.industry!)).length : 0;
  return [
    { name: "프로젝트 설명 능력", ok: explained >= 3, why: `대표 프로젝트 ${top.length}개 중 역할·성과 수치가 있는 것 ${explained}개`, how: "대표 프로젝트를 '문제 → 내 역할 → 숫자로 된 결과' 순서로 3분 안에 말하는 연습", href: "/career/experience" },
    { name: "면접 대응", ok: args.practiceCount > 0, why: args.practiceCount ? `면접 연습 ${args.practiceCount}회 기록` : "아직 면접 연습 기록이 없어요", how: "이 공고 기준 예상 질문으로 모의 면접 1회 해 보기", href: "/interview" },
    { name: "협업·커뮤니케이션 경험", ok: collab >= 2, why: `협업·조율이 드러나는 프로젝트 ${collab}개`, how: "유관 부서·외부와 조율한 장면을 프로젝트에 한 줄씩 추가하기", href: "/career/experience" },
    { name: "관심 산업 이해", ok: industry > 0, why: args.industry ? (industry ? `${args.industry} 프로젝트 ${industry}개` : `${args.industry} 경험이 아직 없어요`) : "직접 입력한 공고라 산업을 알 수 없어요", how: "기업 분석에서 사업 구조와 최근 공시를 읽고 지원 동기에 1줄 넣기", href: args.companyId ? `/companies/${args.companyId}` : undefined },
    { name: "지원서 스토리 구성", ok: args.hasResume, why: args.hasResume ? "이 공고용 지원서가 있어요" : "이 공고용 지원서가 아직 없어요", how: "지원서 작성에서 이 공고에 맞춘 경력기술서 만들기", href: `/studio/resume${args.jobId ? `?job=${args.jobId}&mode=compare` : ""}` },
    { name: "문제 해결 경험", ok: problem >= 3, why: `문제·결과가 모두 적힌 프로젝트 ${problem}개`, how: "프로젝트마다 '어떤 문제였는지'를 한 줄씩 채우기", href: "/career/experience" },
  ];
}

/* ── 6. 앞으로 준비할 것 상위 5개 ── */
export interface PrepItem { title: string; how: string; why: string; href?: string; tag: "필수 요건" | "수준 차이" | "준비 습관" | "우대 사항" }

const WHERE_HREF = (w: string, jobId?: string) => (w === "experience" ? "/career/experience" : w === "resume" ? `/studio/resume${jobId ? `?job=${jobId}&mode=compare` : ""}` : w === "interview" ? "/interview" : undefined);

export function prepTop5(rows: CompareRow[], obj: ObjItem[], subj: SubjItem[], jobId?: string): PrepItem[] {
  const out: PrepItem[] = [];
  const seen = new Set<string>();
  const push = (key: string, it: PrepItem) => { if (seen.has(key) || out.length >= 5) return; seen.add(key); out.push(it); };
  if (rows.some((x) => x.kind === "필수" && x.lack === NO_YEARS)) push("years", { title: "총 경력 적기", how: ADD_YEARS, why: NO_YEARS, href: "/career/profile", tag: "필수 요건" });
  for (const r of rows.filter((x) => x.kind === "필수" && x.lack !== NO_YEARS && (x.status === "미충족" || x.lack.includes("년 부족"))))
    push(r.comp ?? r.text, { title: r.comp ? `${COMP_PREP[r.comp].skill} 근거 만들기` : r.text, how: r.prep, why: `필수 요건 '${r.text}'`, href: r.comp ? WHERE_HREF(COMP_PREP[r.comp].where, jobId) : undefined, tag: "필수 요건" });
  for (const o of obj.filter((x) => !x.unit && x.need - x.current >= 2).sort((a, b) => b.need - b.current - (a.need - a.current)))
    push(o.id.startsWith("c:") ? o.id.slice(2) : o.id, { title: `${o.name} ${o.current} → ${o.need}단계로 올리기`, how: o.id.startsWith("c:") ? COMP_PREP[o.id.slice(2) as CompetencyKey].prep : `${o.name} 활용 경험을 작은 결과물로 만들어 프로젝트에 연결하기`, why: `필요 수준보다 ${o.need - o.current}단계 낮아요`, href: o.id.startsWith("c:") ? WHERE_HREF(COMP_PREP[o.id.slice(2) as CompetencyKey].where, jobId) : "/career/experience", tag: "수준 차이" });
  for (const r of rows.filter((x) => x.kind === "필수" && x.lack !== NO_YEARS && (x.status === "부분 충족" || x.status === "확인 필요")))
    push(r.comp ?? r.text, { title: r.status === "확인 필요" ? `'${r.text}' 근거 채우기` : `'${r.text}' 근거 보강`, how: r.prep, why: r.lack, href: "/career/experience", tag: "필수 요건" });
  for (const s of subj.filter((x) => !x.ok)) push(`s:${s.name}`, { title: s.name, how: s.how, why: s.why, href: s.href, tag: "준비 습관" });
  for (const r of rows.filter((x) => x.kind === "우대" && x.status === "미충족"))
    push(r.comp ?? r.text, { title: r.comp ? `${COMP_PREP[r.comp].skill} 경험 더하기` : r.text, how: r.prep, why: `우대 사항 '${r.text}'`, href: r.comp ? WHERE_HREF(COMP_PREP[r.comp].where, jobId) : undefined, tag: "우대 사항" });
  return out;
}

/* ── 종합 적합도 · 나의 강점 · 보완할 역량 · 지원 전 확인 사항 ── */
const NO_EVIDENCE = "관련 경력·프로젝트가 아직 없어요";
const label = (r: CompareRow) => (r.comp ? COMP_PREP[r.comp].skill : r.text);

/** yearsGap: 모자란 경력 연수. 총 경력을 적지 않아 모르면 null */
export function fitSummary(rows: CompareRow[], args: { companyName: string; responsibilities: string[]; yearsGap: number | null }) {
  const ok = rows.filter((r) => r.status === "충족");
  const notOk = rows.filter((r) => r.status !== "충족");
  const reqMissing = rows.filter((r) => r.kind === "필수" && r.status === "미충족").length;
  const verdict = reqMissing || (args.yearsGap ?? 0) > 0
    ? { text: "핵심 요건 보완 필요", tone: "error" as const }
    : args.yearsGap === null || notOk.some((r) => r.kind === "필수")
      ? { text: "핵심 요건 확인 필요", tone: "warning" as const }
      : notOk.length ? { text: "지원 권장 · 일부 우대 보완", tone: "success" as const } : { text: "지원 권장", tone: "success" as const };

  // 강점: 충족한 요건(필수 먼저)에서 역량이 겹치지 않게 3개
  const strengths: { title: string; desc: string }[] = [];
  const seen = new Set<string>();
  const usedProjects = new Set<string>();
  const usedTasks = new Set<string>();
  // 역량 이름과 단어가 가장 많이 겹치는 업무를 고른다 (없으면 아직 안 쓴 업무)
  const pickTask = (r: CompareRow) => {
    const words = `${label(r)} ${r.text}`.split(/[\s·()/,]+/).filter((w) => w.length >= 2);
    const scored = args.responsibilities.map((t) => ({ t, n: words.filter((w) => t.includes(w)).length }));
    const best = scored.filter((x) => !usedTasks.has(x.t)).sort((x, y) => y.n - x.n)[0];
    return best && best.n > 0 ? best.t : undefined;
  };
  for (const r of [...ok.filter((x) => x.kind === "필수"), ...ok.filter((x) => x.kind === "우대")]) {
    const key = r.comp ?? r.text;
    // 같은 프로젝트를 두 번 강점으로 쓰지 않게
    const ev = r.have.find((h) => !/^내 (경력|프로필)/.test(h) && h !== NO_EVIDENCE && !usedProjects.has(h.split(" — ")[0]));
    if (seen.has(key) || !ev || strengths.length >= 3) continue;
    seen.add(key);
    const [name, ...metric] = ev.split(" — ");
    usedProjects.add(name);
    const task = pickTask(r);
    if (task) usedTasks.add(task);
    strengths.push({ title: label(r), desc: `'${name}'${metric.length ? `(${metric.join(" — ")})` : ""} 경험을 ${task ? `${args.companyName}의 '${task}' 업무와 연결해` : `${args.companyName} 지원서에서 '${r.text}' 요건의 근거로`} 보여 줄 수 있어요.` });
  }

  // 보완·확인할 역량: 충족 못 한 요건을 역량 단위로 묶어서
  const gaps: { name: string; how: string; status: CompareRow["status"]; kind: CompareRow["kind"] }[] = [];
  const gseen = new Set<string>();
  for (const r of [...notOk.filter((x) => x.kind === "필수"), ...notOk.filter((x) => x.kind === "우대")]) {
    const unknown = r.lack === NO_YEARS, years = unknown || r.lack.includes("년 부족");
    const key = years ? "years" : r.comp ?? r.text;
    if (gseen.has(key)) continue;
    gseen.add(key);
    gaps.push({ name: years ? "실무 경력 요건" : label(r), how: years && !unknown ? "과거 업무 중 관련 경험과 기간을 정리하고, 맡은 범위·성과 수치로 보완하기" : r.prep, status: r.status, kind: r.kind });
  }

  const sName = strengths.map((s) => s.title).slice(0, 2).join("·");
  const gName = gaps.map((g) => g.name).slice(0, 3).join(", ");
  const judgment = !gaps.length
    ? `${sName || "핵심 요건"} 경험이 이 직무와 바로 이어져요. 필수·우대 요건을 모두 내 경험으로 뒷받침하고 있으니, 지원서에서는 숫자로 된 성과를 앞에 두세요.`
    : strengths.length
      ? `${sName} 경험은 이 직무와 연관성이 높아요. 다만 ${gName}에 대해서는 근거를 보완하거나 실무 수준을 추가로 확인해야 해요.`
      : `아직 이 직무와 바로 이어지는 근거가 부족해요. ${gName}부터 경험을 정리하거나 준비해 보세요.`;

  const checks = [
    ...(rows.some((r) => /년\s*이상/.test(r.text)) ? ["필수 경력 기간"] : []),
    ...gaps.filter((g) => g.status === "확인 필요" || g.status === "부분 충족").map((g) => `${g.name} 실무 활용 수준`),
  ].slice(0, 3);

  return { verdict, counts: { ok: ok.length, check: notOk.length, total: rows.length }, judgment, strengths, gaps, checks };
}
