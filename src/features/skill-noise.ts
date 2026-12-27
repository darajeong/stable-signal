/**
 * 기술·수상 칸에 잘못 들어간 것 가려내기.
 * 자료를 규칙으로 훑던 때에 127.0.0.1 같은 주소나 '## MVP Flow' 같은 문서 제목이 기술과 수상으로 들어갔다.
 * 기준은 서버(backend/app/site_ai.py의 NOT_TOOL, MINOR)와 같다.
 */
import type { CareerDocument, CareerProfile, Project } from "@/types";

const NOT_TOOL = /^[\d.:/\s-]+$|^v?\d+(\.\d+)+$|:\/\/|@|^www\.|^localhost|^[./~](?!net\b)|\.(?:py|tsx?|json|md|env|ya?ml|csv|xlsx?|ipynb|txt|toml|sh|html?)$/i;
const MINOR = new Set(["json", "csv", "markdown", "npm", "npx", "yarn", "pnpm", "pip", "venv", "dotenv", "pythondotenv", "windows", "macos", "powershell", "cmd", "terminal", "터미널", "notebook", "datatables", "gptweb", "chrome", "브라우저"]);
/** 주소, 파일 이름, 버전 번호처럼 기술이 아닌 것 */
export const notTool = (value: string) => NOT_TOOL.test(value.trim());
/** 틀린 말은 아니지만 이력서의 기술 칸에는 잘 적지 않는 것 */
export const isMinor = (value: string) => MINOR.has(value.replace(/[\s-]+/g, "").toLowerCase());
export const realTool = (value: string) => !notTool(value) && !isMinor(value);

/** 보유 기술에서 다시 볼 만한 것. 한 글자 기술(R, C)은 자료를 읽은 AI도 프로젝트도 말하지 않았으면 잘못 들어간 것일 수 있다 */
export function doubtfulSkills(skills: string[], docs: Pick<CareerDocument, "aiFacts">[], projects: Pick<Project, "tools">[]): string[] {
  const known = new Set([...docs.flatMap((d) => d.aiFacts?.skills ?? []), ...projects.flatMap((p) => p.tools)]);
  return skills.filter((s) => !realTool(s) || s.length === 1 && docs.some((d) => d.aiFacts) && !known.has(s));
}

const MARKUP = /^(?:#{1,6}\s|>\s|→|```|\|)|^(?:feat|fix|docs|chore|refactor|test|style|build|ci|perf)(?:\([^)]*\))?:\s/i;
const AWARD = /수상(?!한\s)|표창|장학|(?:최우수|우수|장려|금|은|동|특별|공로|혁신)상(?![가-힣])|(?:공모전|대회|경진|해커톤|어워드|시상)[^\n]*대상|(?<!수)수료(?!율)|MVP\s*(?:선정|수상|$)/;
/** 글 한 줄이 수상이나 교육 수료를 적은 것인지 */
export const isAward = (line: string) => !MARKUP.test(line) && !/[다요]\.$/.test(line) && AWARD.test(line);

/** 전에 잘못 들어간 것을 뺀다. 직접 적은 것을 지우지 않게, 수상은 문서 표시가 붙은 것과 올린 자료의 한 줄이 그대로 들어온 것만 본다 */
export function dropNoise<T extends { profile?: CareerProfile; projects?: Project[]; documents?: CareerDocument[] }>(d: T): T {
  const { profile, projects, documents } = d;
  const wrong = (a: string) => MARKUP.test(a) || /대상|MVP|수료/.test(a) && !isAward(a) && !!documents?.some((x) => x.extractedText?.includes(a));
  const badProfile = !!profile && ((profile.skills ?? []).some(notTool) || (profile.awards ?? []).some(wrong)), badProject = !!projects?.some((p) => p.tools?.some(notTool));
  if (!badProfile && !badProject) return d;
  return {
    ...d,
    ...(badProfile && { profile: { ...profile, skills: (profile.skills ?? []).filter((x) => !notTool(x)), awards: (profile.awards ?? []).filter((x) => !wrong(x)) } }),
    ...(badProject && { projects: projects!.map((p) => (p.tools?.some(notTool) ? { ...p, tools: p.tools.filter((x) => !notTool(x)) } : p)) }),
  };
}
