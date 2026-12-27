/**
 * 경력기술서에서 프로젝트가 아닌 부분 (12/27 다라가 준 형식).
 *   맨 위: Personal Information / Education / Professional Development / Strengths / Experience
 *   맨 뒤: Certificates / Activities / Skills. 어학과 수상은 적은 것이 있을 때만 그 사이에 넣는다
 * 문서의 글을 눌러 바로 고치거나(components/studio/sheet-paper.tsx) 왼쪽의 고치기에서 칸으로 고친다(intro-edit.tsx). 비어 있는 부분은 넣지 않는다.
 */
import type { CareerProfile } from "@/types";
import { groupSkills, parseSkills } from "@/features/career-rows";

export const INTRO_PARTS = [
  { key: "personal", label: "인적 사항", title: "Personal Information", empty: "생년월일, 성별" },
  { key: "education", label: "학력", title: "Education", empty: "학교, 전공, 학점" },
  { key: "learned", label: "교육 과정", title: "Professional Development", empty: "없으면 비워 두세요" },
  { key: "strengths", label: "강점", title: "Strengths", empty: "내세울 역량 3~5개" },
  { key: "work", label: "회사 경력", title: "Experience", empty: "회사와 재직 기간" },
  { key: "certificates", label: "자격증·어학", title: "Certificates", empty: "자격증, 기관, 딴 날" },
  { key: "activities", label: "활동·수상", title: "Activities", empty: "대외활동, 봉사, 상" },
  { key: "skills", label: "기술", title: "Skills", empty: "분야별로 묶은 도구" },
] as const;
export type IntroPart = (typeof INTRO_PARTS)[number]["key"];
/** 프로젝트 뒤에 넣는 부분 */
export const TAIL_PARTS: readonly IntroPart[] = ["certificates", "activities", "skills"];
export const PERSONAL = "Personal Information";

type Line = { tag: "h1" | "h2" | "h3" | "p" | "li"; text: string };
export type IntroFacts = Partial<Pick<CareerProfile, "resumeBirth" | "gender" | "education" | "learned" | "strengths" | "work" | "certificates" | "languages" | "awards" | "activities" | "skills" | "skillGroups">>;

export const GENDER = { 여성: "Female", 남성: "Male" } as const;
/** '이름 (기간) | 설명'을 제목과 설명으로. 막대가 없으면 설명은 빈 글 */
export function splitEntry(line: string): { head: string; body: string } {
  const [head = "", ...rest] = line.split(/\s*[|｜]\s*/).filter(Boolean);
  return { head, body: rest.join(" · ") };
}
/** '과정 이름 (기간): 배운 주제'를 제목과 설명으로 */
export function splitCourse(line: string): { head: string; body: string } {
  const m = line.match(/^([^:：]+)[:：]\s+(.+)$/);
  return m ? { head: m[1].trim(), body: m[2].trim() } : splitEntry(line);
}
const two = ({ head, body }: { head: string; body: string }): Line[] => (head ? [{ tag: "h3", text: head }, ...(body ? [{ tag: "p" as const, text: body }] : [])] : []);
const li = (text: string): Line => ({ tag: "li", text });
/** 수상 칸에 적어 둔 교육 수료. 교육 과정으로 옮겨 보여 준다 */
export const isCourse = (text: string) => /과정|수료|교육|부트캠프|연수/.test(text) && !/수상|상(?![가-힣])/.test(text);
/** 문서에 보이는 교육 과정과 상 */
export const coursesOf = (p: IntroFacts) => [...(p.learned ?? []), ...(p.awards ?? []).filter(isCourse)];
export const prizesOf = (p: IntroFacts) => (p.awards ?? []).filter((x) => !isCourse(x));
/** 문서에 보이는 기술 묶음. 따로 정하지 않았으면 내 프로필의 보유 기술을 묶어서 보여 준다 */
export const skillGroupsOf = (p: IntroFacts) => p.skillGroups ?? groupSkills(p.skills ?? []);

/** 부분마다 문서에 넣을 줄. 비어 있으면 빈 목록 */
export function introLines(p: IntroFacts): Record<IntroPart, Line[]> {
  const personal = [p.resumeBirth && `DOB : ${p.resumeBirth.replaceAll("-", ".")}`, p.gender && `Gender : ${GENDER[p.gender]}`].filter((x): x is string => !!x);
  const part = (title: string, lines: Line[]): Line[] => (lines.length ? [{ tag: "h2", text: title }, ...lines] : []);
  return {
    personal: part(PERSONAL, personal.map((text) => ({ tag: "p", text }))),
    education: part("Education", (p.education ?? []).flatMap((x) => two(splitEntry(x)))),
    learned: part("Professional Development", coursesOf(p).flatMap((x) => two(splitCourse(x)))),
    strengths: part("Strengths", (p.strengths ?? []).map(li)),
    work: part("Experience", (p.work ?? []).flatMap((x) => two(splitEntry(x)))),
    certificates: [...part("Certificates", (p.certificates ?? []).map(li)), ...part("Languages", (p.languages ?? []).map(li))],
    activities: [...part("Activities", (p.activities ?? []).map(li)), ...part("Awards", prizesOf(p).map(li))],
    skills: part("Skills", skillGroupsOf(p).flatMap((x) => { const g = parseSkills(x); return [...(g.name ? [{ tag: "h3" as const, text: g.name }] : []), ...g.items.map(li)]; })),
  };
}

/** 인적 사항은 AI에게 보내지 않는다 */
export const withoutPersonal = (html: string) => html.replace(/<h2>Personal Information<\/h2>[\s\S]*?(?=<h2|$)/, "");
