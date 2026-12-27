/**
 * 경력기술서에서 프로젝트가 아닌 부분 (12/27 다라가 준 형식).
 *   맨 위: Personal Information / Education / Professional Development / Strengths / Experience
 *   맨 뒤: Certificates & Languages / Awards
 * 경력기술서 화면에서 고친다(components/studio/intro-edit.tsx). 비어 있는 부분은 넣지 않는다.
 */
import type { CareerProfile } from "@/types";

export const INTRO_PARTS = [
  { key: "personal", label: "인적 사항", title: "Personal Information", empty: "생년월일, 성별" },
  { key: "education", label: "학력", title: "Education", empty: "학교, 전공, 학점" },
  { key: "learned", label: "교육 과정", title: "Professional Development", empty: "없으면 비워 두세요" },
  { key: "strengths", label: "강점", title: "Strengths", empty: "내세울 역량 3~5개" },
  { key: "work", label: "회사 경력", title: "Experience", empty: "회사와 재직 기간" },
  { key: "extra", label: "자격증·어학·수상", title: "Certificates, Awards", empty: "자격증, 어학 점수" },
] as const;
export type IntroPart = (typeof INTRO_PARTS)[number]["key"];
export const PERSONAL = "Personal Information";

type Line = { tag: "h1" | "h2" | "h3" | "p" | "li"; text: string };
export type IntroFacts = Partial<Pick<CareerProfile, "resumeBirth" | "gender" | "education" | "learned" | "strengths" | "work" | "certificates" | "languages" | "awards">>;

const GENDER = { 여성: "Female", 남성: "Male" } as const;
const has = <T,>(list?: T[]): list is T[] => !!list?.length;
/** '이름 (기간) | 설명'을 두 줄로. 막대가 없으면 한 줄 */
const entry = (line: string): Line[] => {
  const [head, ...rest] = line.split(/\s*[|｜]\s*/).filter(Boolean);
  return head ? [{ tag: "h3", text: head }, ...(rest.length ? [{ tag: "p" as const, text: rest.join(" · ") }] : [])] : [];
};
/** '과정 이름 (기간): 배운 주제'를 두 줄로 */
const course = (line: string): Line[] => { const m = line.match(/^([^:：]+)[:：]\s+(.+)$/); return m ? [{ tag: "h3", text: m[1].trim() }, { tag: "p", text: m[2].trim() }] : entry(line); };
const li = (text: string): Line => ({ tag: "li", text });
/** 수상 칸에 적어 둔 교육 수료. 교육 과정으로 옮겨 보여 준다 */
export const isCourse = (text: string) => /과정|수료|교육|부트캠프|연수/.test(text) && !/수상|상(?![가-힣])/.test(text);

/** 부분마다 문서에 넣을 줄. 비어 있으면 빈 목록 */
export function introLines(p: IntroFacts): Record<IntroPart, Line[]> {
  const awards = p.awards ?? [], courses = awards.filter(isCourse), prizes = awards.filter((x) => !isCourse(x)), tests = [...(p.certificates ?? []), ...(p.languages ?? [])];
  const personal = [p.resumeBirth && `DOB : ${p.resumeBirth.replaceAll("-", ".")}`, p.gender && `Gender : ${GENDER[p.gender]}`].filter((x): x is string => !!x);
  const part = (title: string, lines: Line[]): Line[] => (lines.length ? [{ tag: "h2", text: title }, ...lines] : []);
  return {
    personal: part(PERSONAL, personal.map((text) => ({ tag: "p", text }))),
    education: part("Education", (p.education ?? []).flatMap(entry)),
    learned: part("Professional Development", [...(p.learned ?? []), ...courses].flatMap(course)),
    strengths: part("Strengths", (p.strengths ?? []).map(li)),
    work: part("Experience", (p.work ?? []).flatMap(entry)),
    extra: [...part("Certificates & Languages", tests.map(li)), ...part("Awards", has(prizes) ? prizes.map(li) : [])],
  };
}

/** 인적 사항은 AI에게 보내지 않는다 */
export const withoutPersonal = (html: string) => html.replace(/<h2>Personal Information<\/h2>[\s\S]*?(?=<h2|$)/, "");
