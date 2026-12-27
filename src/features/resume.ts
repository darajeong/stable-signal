import { fixJosa } from "@/lib/josa";
import { lgRevision } from "@/features/lg-tvod";
import type { CareerProfile, CompetencyKey, JobPosting, JobVersion, MatchResult, Project, SentenceChange } from "@/types";
import { introLines } from "@/features/career-intro";
import { linesOf, sheetLines, sheetOf } from "@/features/project-format";
import { compLabel } from "@/mocks/competencies";
import { currentVersion } from "@/mocks/jobs";
import { COMPANIES } from "@/mocks/companies";

export type Block = { id: string; tag: "h1" | "h2" | "h3" | "p" | "li"; text: string; section: string };
export type Change = SentenceChange & { /** 이 제안이 채우려는 역량 */ comp?: CompetencyKey; /** AI 제안: 채우려는 핵심의 순서(0부터), 없으면 -1 */ focus?: number; targets?: string[]; anchor?: { id: string; where: "before" | "after" }; addBlocks?: Omit<Block, "id" | "section">[] };

/** 소제목. 프로젝트 하나는 소제목부터 다음 소제목 앞까지다 */
export const isHeading = (b: Pick<Block, "tag">) => b.tag === "h1" || b.tag === "h2" || b.tag === "h3";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const unesc = (s: string) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&");

export function projectBlock(p: Project, opts?: { lead?: string }): Omit<Block, "id" | "section">[] {
  // 역할을 줄로 나눠 적은 프로젝트는 정해 둔 형식(기간, 핵심성과, 담당 역할, 기술)으로 쓴다
  if (p.roles?.length) { const s = sheetOf(p); return sheetLines({ ...s, outcome: opts?.lead ?? s.outcome }); }
  const lines: Omit<Block, "id" | "section">[] = [
    { tag: "h3", text: `${p.name} (${p.period.start.replace("-", ".")} – ${p.period.end.replace("-", ".")})` },
    { tag: "li", text: `핵심성과: ${opts?.lead ?? (p.quantitative.join(", ") || linesOf(p.outcome).join(", "))}` },
    { tag: "li", text: `담당 역할: ${p.role || "(역할 미기재)"}` },
    { tag: "li", text: `활용 기술: ${p.tools.join(", ") || "-"}` },
  ];
  return lines;
}

/** 원본 경력기술서 (사용자가 등록한 기존 문서를 재구성한 형태). */
export function buildBaseResumeHtml(profile: CareerProfile, name: string, projects: Project[]) {
  const ordered = [...projects].filter((p) => !p.archived && p.role).sort((a, b) => {
    // 원본은 캠페인·제휴 중심 순서 (사용자 기존 문서 기준)
    const pri = (p: Project) => (p.competencies.includes("campaign") ? 0 : p.competencies.includes("partnership") ? 1 : 2);
    return pri(a) - pri(b) || b.period.end.localeCompare(a.period.end);
  }).slice(0, 7);
  const dara = profile.userId === "dara";
  const h: string[] = [];
  h.push(`<h1>${esc(name)} · 경력기술서</h1>`);
  h.push(`<h2>기본 정보</h2>`);
  // 아직 적지 않은 칸은 '0년 0개월'처럼 채우지 않고 뺀다
  h.push(`<p>${esc([`${profile.currentCompany} ${profile.currentRole}`.trim(), profile.totalYears > 0 && `총 경력 ${Math.floor(profile.totalYears)}년 ${Math.round((profile.totalYears % 1) * 12)}개월`].filter(Boolean).join(" · "))}</p>`);
  h.push(`<h2>Professional Summary</h2>`);
  h.push(`<p>${esc(!dara ? profile.headline || profile.currentRole : "콘텐츠 플랫폼에서 제휴 캠페인과 프로모션을 기획·운영해 온 6년 차 마케터입니다. 다양한 파트너사와 협업하며 매출 성장에 기여했습니다.")}</p>`);
  h.push(`<h2>Core Competencies</h2>`);
  if (!dara && !profile.skills.length) h.push("<p></p>");
  else if (!dara) h.push(`<ul>${profile.skills.map(skill => `<li><p>${esc(skill)}</p></li>`).join("")}</ul>`);
  else h.push(`<ul><li><p>제휴마케팅</p></li><li><p>캠페인 기획·운영</p></li><li><p>파트너 커뮤니케이션</p></li><li><p>성과 리포트 작성</p></li></ul>`);
  const intro = introLines(dara ? {} : profile);
  if (intro.strengths.length) h.push(blocksToHtml(intro.strengths));
  h.push(`<h2>Work Experience</h2>`);
  const work = [profile.currentCompany, profile.currentRole].filter(Boolean).join(" · ");
  if (intro.work.length) h.push(blocksToHtml(intro.work.slice(1)));
  else if (work) h.push(`<h3>${esc(work)}${dara ? " (2020.09 – 현재)" : ""}</h3>`);
  if (dara) h.push(`<ul><li><p>OTT·TVOD 콘텐츠 제휴 프로모션 기획 및 운영</p></li><li><p>카드사·통신사 제휴 혜택 운영 및 정산 관리</p></li><li><p>마케팅 성과 리포트 작성</p></li></ul>`);
  h.push(`<h2>Project Experience</h2>`);
  for (const p of ordered) h.push(blocksToHtml(projectBlock(p)));
  if (dara) h.push(`<h2>Education</h2><p>OO대학교 경영학과 졸업 (2016)</p><p>KAIST 기업 분석 과정 수료 (2025)</p>`);
  else h.push(blocksToHtml(intro.education));
  if (profile.certificates.length) h.push(`<h2>Certificates</h2><ul>${profile.certificates.map((c) => `<li><p>${esc(c)}</p></li>`).join("")}</ul>`);
  h.push(`<h2>Skills</h2><p>${esc(profile.skills.join(" · "))}</p>`);
  // 내 프로필의 어학·수상 (자료에서 채웠거나 직접 적은 값). 비어 있으면 넣지 않는다
  if (profile.languages?.length) h.push(`<h2>Languages</h2><ul>${profile.languages.map((c) => `<li><p>${esc(c)}</p></li>`).join("")}</ul>`);
  if (profile.awards?.length) h.push(`<h2>Awards &amp; Training</h2><ul>${profile.awards.map((c) => `<li><p>${esc(c)}</p></li>`).join("")}</ul>`);
  if (profile.learned?.length) h.push(blocksToHtml(introLines({ learned: profile.learned }).learned));
  return h.join("");
}

/** HTML → 블록 (서버/테스트 환경에서도 동작하는 정규식 파서) */
export function htmlToBlocks(html: string): Block[] {
  const out: Block[] = [];
  const re = /<(h1|h2|h3|li|p)(?:\s[^>]*)?>([\s\S]*?)<\/\1>/g;
  let section = "";
  let m: RegExpExecArray | null;
  let i = 0;
  // li 내부의 p 중복을 막기 위해 li 를 먼저 처리하고, li 바깥의 p 만 취한다
  const consumed: [number, number][] = [];
  const liRe = /<li(?:\s[^>]*)?>([\s\S]*?)<\/li>/g;
  while ((m = liRe.exec(html))) consumed.push([m.index, m.index + m[0].length]);
  while ((m = re.exec(html))) {
    const tag = m[1] as Block["tag"];
    if (tag === "p" && consumed.some(([s, e]) => m!.index > s && m!.index < e)) continue;
    const text = unesc(m[2].replace(/<[^>]+>/g, "")).trim();
    if (!text) continue;
    if (tag === "h2") section = text;
    out.push({ id: `b${i++}`, tag, text, section: tag === "h2" ? text : section });
  }
  return out;
}

export function blocksToHtml(blocks: Omit<Block, "id" | "section">[]) {
  const h: string[] = [];
  let inList = false;
  for (const b of blocks) {
    if (b.tag === "li") {
      if (!inList) { h.push("<ul>"); inList = true; }
      h.push(`<li><p>${esc(b.text)}</p></li>`);
    } else {
      if (inList) { h.push("</ul>"); inList = false; }
      h.push(`<${b.tag}>${esc(b.text)}</${b.tag}>`);
    }
  }
  if (inList) h.push("</ul>");
  return h.join("");
}

export function blocksToMarkdown(blocks: Omit<Block, "id" | "section">[]) {
  return blocks.map((b) => (b.tag === "h1" ? `# ${b.text}` : b.tag === "h2" ? `\n## ${b.text}` : b.tag === "h3" ? `\n### ${b.text}` : b.tag === "li" ? `- ${b.text}` : b.text)).join("\n");
}

const HYPE = ["최고", "혁신적", "압도적", "완벽", "획기적", "독보적", "누구보다", "모든", "항상", "100%", "극대화", "업계 최초"];
export function findHype(text: string) {
  return HYPE.filter((w) => text.includes(w));
}

/** 공고 기준 AI 수정안 생성 — 실제 등록된 프로젝트 데이터만 사용 (없는 성과·경험을 추가하지 않음) */
export function generateChanges(args: { blocks: Block[]; job: JobPosting; match: MatchResult; projects: Project[]; version?: JobVersion }): Change[] {
  const { blocks, job, match } = args;
  const projects = args.projects.filter((project) => project.userId === match.userId && !project.archived);
  const v = args.version ?? currentVersion(job);
  const coName = COMPANIES.find((c) => c.id === job.companyId)?.name ?? job.companyId.replace(/^custom:/, "");
  const changes: Change[] = [];
  let n = 0;
  const id = () => `chg${++n}`;
  // 데이터 문구는 그 근거가 되는 프로젝트(p-data)가 있을 때만 쓴다
  const needData = v.required.some((r) => r.competencies.includes("data")) && projects.some((p) => p.id === "p-data");
  const top = match.topProjects;
  const lg = lgRevision(v, projects, match.userId);

  // 1) Summary
  const summary = blocks.find((b) => b.section === "Professional Summary" && b.tag === "p");
  const samsungSources = job.id === "samsung-gbs"
    ? projects.filter((project) => ["p-sea", "p-kaist"].includes(project.id) && project.role && project.evidence.length)
    : [];
  if (summary && samsungSources.length) {
    const source = samsungSources.find((project) => project.id === "p-sea") ?? samsungSources[0];
    const competency = source.id === "p-sea" ? "research" : "finance";
    const after = samsungSources.map((project) => fixJosa(`${project.name}에서 ${project.role}을(를) 담당했습니다. ${project.outcome}.`)).join(" ");
    changes.push({ id: id(), type: "변경", before: summary.text, after, targets: [summary.id], reason: "시장 조사와 재무 분석에 직접 연결되는 근거를 요약 앞에 배치했습니다. 전략·신사업 실무 기간은 별도로 확인해야 합니다.", jdQuote: v.required.find((r) => r.competencies.includes(competency))?.text ?? "", evidence: { projectId: source.id, text: samsungSources.map((p) => p.process).join(" · ") }, status: "대기", alternatives: [] });
  } else if (summary && match.userId === "dara" && job.id !== "samsung-gbs") {
    const leads = top.slice(0, 2).map((t) => `'${t.project.name}'${t.project.quantitative[0] ? `(${t.project.quantitative[0]})` : ""}`);
    const metric = top.map((t) => t.project.quantitative[0]).filter(Boolean).slice(0, 2).join(", ");
    const after = needData
      ? `콘텐츠 플랫폼에서 CP 제휴와 고객 데이터 분석을 결합해 TVOD 매출을 성장시켜 온 6년 차 마케터입니다. ${metric ? `${metric} 등의 성과를 ` : ""}데이터로 설계하고 검증했습니다.`
      : leads.length ? `${leads.join(", ")} 등을 직접 맡아 온 6년 차 마케터입니다.` : summary.text;
    if (after !== summary.text) changes.push({ id: id(), type: "변경", before: summary.text, after, targets: [summary.id], reason: "공고의 핵심 요구 역량을 첫 문장에 배치하고, 추상 표현('매출 성장에 기여')을 실제 성과 수치로 바꿨습니다.", jdQuote: v.required[0]?.text ?? "", evidence: { projectId: top[0]?.project.id, text: top.map((t) => t.project.name).slice(0, 2).join(", ") }, status: "대기", alternatives: [
      `CP 제휴와 데이터 분석을 함께 다루는 6년 차 마케터로, ${top[0]?.project.quantitative[0] ?? ""} 성과를 만들었습니다.`,
      `제휴 구조 설계부터 성과 분석까지 직접 수행해 온 6년 차 마케터입니다.`,
    ] });
  }

  // 2) Core Competencies
  const firstComp = blocks.find((b) => b.section === "Core Competencies" && b.tag === "li");
  if (firstComp && lg) {
    changes.push({
      id: id(), comp: "data", type: "변경", before: firstComp.text, after: lg.skill, targets: [firstComp.id],
      reason: lg.reason, jdQuote: lg.requirement.text,
      evidence: { projectId: lg.project.id, text: lg.evidence }, status: "대기",
      alternatives: ["제휴마케팅 × 데이터 분석", "파트너십 성과 분석(SQL)"],
    });
  } else if (match.userId === "dara" && firstComp && needData && job.id !== "lg-tvod") {
    changes.push({ id: id(), comp: "data", type: "변경", before: firstComp.text, after: "데이터 기반 제휴마케팅 (SQL·세그먼트 분석)", targets: [firstComp.id], reason: "공고 필수 요건에 데이터 분석이 있어, 핵심 역량명을 데이터 기반으로 구체화했습니다.", jdQuote: v.required.find((r) => r.competencies.includes("data"))?.text ?? "", evidence: { projectId: "p-data", text: projects.find((p) => p.id === "p-data")?.quantitative.join(", ") ?? "" }, status: "대기", alternatives: ["제휴마케팅 × 데이터 분석", "파트너십 성과 분석(SQL)"] });
  }
  const compLis = blocks.filter((b) => b.section === "Core Competencies" && b.tag === "li");
  const lastComp = compLis[compLis.length - 1];
  const missingComp = (v.required.flatMap((r) => r.competencies) as CompetencyKey[]).find((c) => !compLis.some((b) => b.text.includes(compLabel(c).split("·")[0])) && projects.some((p) => p.competencies.includes(c) && p.evidence.length));
  if (lastComp && missingComp) {
    const ev = projects.find((p) => p.competencies.includes(missingComp) && p.evidence.length)!;
    changes.push({ id: id(), comp: missingComp, type: "추가", after: `${compLabel(missingComp)} — ${ev.name}`, anchor: { id: lastComp.id, where: "after" }, addBlocks: [{ tag: "li", text: `${compLabel(missingComp)} — ${ev.name}` }], reason: `공고 필수 역량 '${compLabel(missingComp)}'이 핵심 역량 목록에 없어 근거가 확인된 프로젝트와 함께 추가했습니다.`, jdQuote: v.required.find((r) => r.competencies.includes(missingComp))?.text ?? "", evidence: { projectId: ev.id, text: ev.quantitative[0] ?? ev.outcome }, status: "대기", alternatives: [compLabel(missingComp)] });
  }

  // 3) 첫 번째 프로젝트 재배치: 최상위 추천 프로젝트를 맨 앞으로
  const projHeads = blocks.filter((b) => b.section === "Project Experience" && b.tag === "h3");
  const firstHead = projHeads[0];
  const topProject = lg?.project ?? (needData ? (top.find((t) => ["data", "sql"].every((c) => t.project.competencies.includes(c as CompetencyKey)))?.project ?? top[0]?.project) : top[0]?.project);
  if (firstHead && topProject && !firstHead.text.startsWith(topProject.name)) {
    const lead = topProject.quantitative.join(", ");
    changes.push({ id: id(), type: "추가", after: `${topProject.name} — 첫 번째 프로젝트로 배치`, anchor: { id: firstHead.id, where: "before" }, addBlocks: projectBlock(topProject, { lead }), reason: lg?.reason ?? `${coName} 공고 기준 적합도 1순위 프로젝트를 가장 앞에 배치했습니다. 기존 첫 프로젝트는 두 번째로 이동합니다.`, jdQuote: lg?.requirement.text ?? top.find((t) => t.project.id === topProject.id)?.jdQuote ?? "", evidence: { projectId: topProject.id, text: lead }, status: "대기", alternatives: [] });
    const oldHead = projHeads.find((h) => h.text.startsWith(topProject.name));
    if (oldHead) {
      const idx = blocks.indexOf(oldHead);
      const ids = [oldHead.id];
      for (let k = idx + 1; k < blocks.length && !isHeading(blocks[k]); k++) ids.push(blocks[k].id);
      changes.push({ id: id(), type: "삭제", before: oldHead.text, targets: ids, reason: "같은 프로젝트를 첫 번째 위치로 옮겼기 때문에 기존 위치의 중복 항목을 정리합니다.", jdQuote: "", evidence: { projectId: topProject.id, text: "위치 이동" }, status: "대기", alternatives: [] });
    }
  }

  // 4) 성과 문장 구체화 (제휴 프로젝트)
  const ott = job.id === "lg-tvod" ? projects.find((p) => p.id === "p-ott" && p.evidence.length) : undefined;
  const ottHead = ott ? projHeads.find((h) => h.text.startsWith(`${ott.name} (`)) : undefined;
  if (ottHead) {
    const idx = blocks.indexOf(ottHead);
    const outcome = blocks[idx + 1];
    const p = ott;
    if (/^핵심 ?성과/.test(outcome?.text ?? "") && p?.quantitative.length) {
      changes.push({ id: id(), type: "변경", before: outcome.text, after: `핵심성과: ${p.quantitative.join(", ")}${p.process.includes("증분 매출") ? " — 증분 매출 기준 성과 리포트 도입" : ""}`, targets: [outcome.id], reason: "결과 수치 뒤에 측정 기준(증분 매출)을 붙여 면접에서 '시장이 좋아서 아니냐'는 질문에 대비했습니다.", jdQuote: v.required.find((r) => r.competencies.includes("partnership"))?.text ?? "", evidence: { projectId: p.id, text: p.process }, status: "대기", alternatives: [`핵심성과: ${p.quantitative.join(" · ")}`] });
    }
  }

  // 5) 제외 추천 프로젝트 삭제
  for (const ex of match.excludeProjects.slice(0, 2)) {
    const head = projHeads.find((h) => h.text.startsWith(ex.project.name));
    if (!head) continue;
    const idx = blocks.indexOf(head);
    const ids = [head.id];
    for (let k = idx + 1; k < blocks.length && !isHeading(blocks[k]); k++) ids.push(blocks[k].id);
    changes.push({ id: id(), type: "삭제", before: head.text, targets: ids, reason: `${ex.kind}: ${ex.reason} (원본 프로젝트 데이터는 보관함에 그대로 남습니다.)`, jdQuote: "", evidence: { projectId: ex.project.id, text: ex.project.name }, status: "대기", alternatives: [] });
  }
  return changes.filter((change) => change.type !== "변경" || change.before !== change.after);
}

/** 원본 블록에 변경을 적용 */
export function applyChanges(blocks: Block[], changes: Change[], mode: "accepted" | "all" = "accepted"): Omit<Block, "id" | "section">[] {
  const active = changes.filter((c) => (mode === "all" ? c.status !== "거절" : c.status === "적용" || c.status === "직접 수정"));
  const out: Omit<Block, "id" | "section">[] = [];
  for (const b of blocks) {
    for (const c of active) if (c.type === "추가" && c.anchor?.id === b.id && c.anchor.where === "before") out.push(...(c.addBlocks ?? []));
    const del = active.find((c) => c.type === "삭제" && c.targets?.includes(b.id));
    const chg = active.find((c) => c.type === "변경" && c.targets?.includes(b.id));
    if (!del) out.push(chg ? { tag: b.tag, text: chg.after ?? b.text } : { tag: b.tag, text: b.text });
    for (const c of active) if (c.type === "추가" && c.anchor?.id === b.id && c.anchor.where === "after") out.push(...(c.addBlocks ?? []));
  }
  return out;
}
