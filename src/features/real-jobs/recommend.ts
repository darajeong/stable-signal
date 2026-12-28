/**
 * 실제 공고를 내 프로필의 희망 조건으로 고른다. 로그인한 사람의 홈 '맞춤 추천 공고'와 내 프로필의 미리보기가 같은 함수를 쓴다.
 * 순서: 직무 → 경력 → 지역 → 근무 형태. 공고에 적혀 있지 않은 조건으로는 빼지 않는다. 관심 기업은 지역·근무 형태가 달라도 남긴다.
 */
import type { CareerProfile } from "@/types";
import { interestLabel } from "@/mocks/company-directory";
import { ROLE_CATALOG } from "@/mocks/job-options";
import { ROLES } from "@/mocks/roles";
import { knownYears } from "@/features/career-years";
import { workStyleMatches } from "@/features/preferences";
import type { RealJob } from "./boards";
import { jobGroupOf } from "./groups";
import { NO_PLACE } from "./places";

export type JobWish = Pick<CareerProfile, "desiredRoles" | "interestCompanies" | "locations" | "workStyle" | "totalYears" | "segment">;
export type Miss = "직무" | "경력" | "지역" | "근무 형태";
export interface Judged { job: RealJob; miss?: Miss; /** 희망 직무와 이름까지 맞는지. 아니면 같은 분야 */ exact: boolean; /** 이름과 분야가 모두 맞는지 */ sure: boolean; role?: string; interest: boolean }

/** 희망 직무를 공고 제목에서는 영어로도, 다른 말로도 적는다 */
const TITLES: [RegExp, RegExp][] = [
  [/백엔드/, /백엔드|back-?\s?end|서버\s*(개발|엔지니어)|server (engineer|developer)/i], [/프론트엔드/, /프론트|프런트|front-?\s?end|웹\s*개발/i], [/풀스택/, /풀스택|full-?\s?stack/i],
  [/안드로이드/, /안드로이드|android/i], [/iOS/i, /\bios\b/i], [/임베디드/, /임베디드|embedded|펌웨어|firmware/i], [/DevOps/i, /devops|\bSRE\b|site reliability|인프라|cloud engineer/i],
  [/정보 보안/, /보안|security/i], [/^QA$/i, /\bQA\b|테스트|test engineer|quality assurance/i], [/게임 개발/, /게임.*(개발|프로그래머)|game (developer|programmer|engineer)/i],
  [/데이터 분석|BI 분석/, /데이터\s*분석|data analy|business (intelligence|analyst)|\bBI\b|analytics/i], [/데이터 엔지니어/, /데이터\s*엔지니어|data (platform )?engineer/i], [/데이터 사이언티스트/, /데이터\s*사이언|data scien/i],
  [/머신러닝/, /machine learning|머신러닝|\bML\b|딥러닝|deep learning/i], [/AI 리서처/, /research (scientist|engineer)|AI\s*(연구|research)/i], [/LLM/i, /\bLLM\b|agent|에이전트|생성형/i],
  [/Product Manager|Product Owner|서비스 기획/i, /product (manager|owner|lead)|프로덕트\s*(매니저|오너)|\bP[MO]\b|서비스\s*기획|기획자/i], [/프로젝트 매니저/, /pro(ject|gram) manage|프로(젝트|그램)\s*매니저|\bPMO?\b/i],
  [/사업개발/, /사업\s*개발|business development|제휴|partnership|partner (manager|lead|develop)/i], [/제휴마케팅/, /제휴|partner(ship)?\s*(marketing|manager)|affiliate|파트너.*마케/i],
  [/신사업|사업 기획|경영 전략/, /신사업|사업\s*(기획|전략)|strateg|전략|corporate development/i], [/IT 컨설팅|경영 컨설팅/i, /컨설(팅|턴트)|consult/i], [/AX 컨설팅|AI 전략/i, /\bAX\b|AI.{0,12}(전략|기획|strateg|transformation|consult|컨설)|디지털\s*전환|digital transformation/i],
  [/CRM 마케팅/i, /\bCRM\b|lifecycle|retention/i], [/퍼포먼스/, /퍼포먼스|performance marketing|paid (media|search)/i], [/디지털 마케팅|그로스/, /digital marketing|디지털\s*마케|growth|그로스/i], [/콘텐츠 마케팅/, /콘텐츠|content/i], [/브랜드 마케팅/, /브랜드|brand/i],
  [/UX\/UI|프로덕트 디자인/i, /\bU[XI]\b|product design|프로덕트\s*디자이너/i], [/영업/, /영업|세일즈|\bsales\b|account (executive|manager)/i], [/Customer Success/i, /customer success|고객\s*성공/i],
  [/^인사$/, /\bHR(BP)?\b|인사|people partner/i], [/^채용$/, /recruit|sourcer|talent acquisition|채용\s*담당/i], [/^(회계|재무)/, /회계|재무|account(ant|ing)\b|financ|\bFP&A\b/i], [/^법무$/, /법무|legal|counsel|변호사/i],
];
const wordIn = (text: string, word: string) => (/^[a-z&]{1,3}$/i.test(word) ? new RegExp(`(^|[^a-z])${word.replace("&", "\\&")}([^a-z]|$)`, "i").test(text) : text.toLowerCase().replace(/\s/g, "").includes(word.toLowerCase().replace(/\s/g, "")));

/** 앞에 붙은 [회사·부서 이름]에는 다른 직무의 말이 섞여 있다. '[HR Div.] Executive Assistant' */
const bare = (title: string) => title.replace(/\[[^\]]*\]/g, " ").trim() || title;

function matcher(role: string) {
  const known = ROLE_CATALOG.find((r) => r.name === role), names = [role, ...(known?.aliases ?? [])];
  const titles = TITLES.filter(([name]) => name.test(role)).map(([, title]) => title);
  const groups = new Set<string>(names.map(jobGroupOf).filter((g) => g !== "그 밖").slice(0, 1));
  return {
    role,
    exact: (job: RealJob, title = bare(job.title)) => (jobGroupOf(job.title) !== "매장·현장 서비스" || groups.has("매장·현장 서비스")) && (titles.some((t) => t.test(title)) || names.some((n) => n.length > 1 && wordIn(title, n))) || (!!job.role && [ROLES[job.role].name, ...ROLES[job.role].titles].includes(role)),
    near: (job: RealJob) => groups.has(jobGroupOf(job.title)),
  };
}

/** '전남광주'는 공고에서 전남이나 광주로 적힌다 */
const placeFits = (wanted: string[], job: RealJob) => !wanted.length || job.place === NO_PLACE || wanted.some((w) => (w.startsWith("원격") ? job.remote === "원격" : w.startsWith(job.place) || w.includes(job.place) || job.place.startsWith(w)));

export function judgeReal(p: JobWish, jobs: RealJob[]): Judged[] {
  const roles = p.desiredRoles.map(matcher), years = knownYears(p), interests = new Set(p.interestCompanies.map(interestLabel));
  return jobs.map((job) => {
    const interest = interests.has(job.company), role = roles.find((r) => r.exact(job) && r.near(job)) ?? roles.find((r) => r.exact(job)) ?? roles.find((r) => r.near(job)), exact = !!role?.exact(job), sure = exact && !!role?.near(job);
    const out = (miss?: Miss): Judged => ({ job, miss, exact, sure, role: role?.role, interest });
    if (!role) return out("직무");
    if (years !== null && (job.years !== undefined ? job.years > years : (job.entry || job.type === "인턴") && years >= 3)) return out("경력");
    if (!interest && !placeFits(p.locations, job)) return out("지역");
    if (!interest && job.remote && !workStyleMatches(p.workStyle, job.remote)) return out("근무 형태");
    return out();
  });
}

/** 관심 기업 → 이름과 분야가 모두 맞는 공고 → 이름만 맞는 공고 → 같은 분야. 한 회사만 이어지지 않게 회사를 번갈아 놓는다. 서버가 준 최신순은 그대로다 */
export function recommendReal(p: JobWish, jobs: RealJob[], hidden: string[] = []): Judged[] {
  const turns = new Map<string, number>();
  return judgeReal(p, jobs).filter((x) => !x.miss && !hidden.includes(x.job.id)).map((x, i) => {
    const tier = x.interest && x.exact ? 0 : x.sure ? 1 : x.exact ? 2 : 3, key = `${tier}/${x.job.company}`, turn = turns.get(key) ?? 0;
    turns.set(key, turn + 1);
    return { x, order: [tier, turn, i] };
  }).sort((a, b) => a.order[0] - b.order[0] || a.order[1] - b.order[1] || a.order[2] - b.order[2]).map(({ x }) => x);
}
