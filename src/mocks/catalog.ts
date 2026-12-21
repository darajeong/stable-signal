/**
 * 내 프로필 자동완성 목록 (보유 기술 · 자격증 · 어학 시험).
 * 채용 사이트 이력서처럼 정해진 이름으로 고르게 해서 "구글 애널리틱스 자격"처럼 제각각 적히는 것을 막는다.
 * aliases: 한글 발음·줄임말로도 찾히게 (예: '파' → 파이썬 → Python)
 */
export interface CatalogItem { name: string; aliases?: string[]; group?: string; issuer?: string }

export const SKILLS: CatalogItem[] = [
  // 데이터·분석
  { name: "SQL", aliases: ["에스큐엘", "쿼리"], group: "데이터" },
  { name: "Python", aliases: ["파이썬"], group: "데이터" },
  { name: "Python (pandas)", aliases: ["파이썬 판다스", "판다스", "pandas"], group: "데이터" },
  { name: "R", aliases: ["알"], group: "데이터" },
  { name: "Excel", aliases: ["엑셀"], group: "업무 도구" },
  { name: "Excel VBA", aliases: ["엑셀 매크로", "VBA"], group: "업무 도구" },
  { name: "BigQuery", aliases: ["빅쿼리"], group: "데이터" },
  { name: "Snowflake", aliases: ["스노우플레이크"], group: "데이터" },
  { name: "Airflow", aliases: ["에어플로우"], group: "데이터" },
  { name: "Spark", aliases: ["스파크"], group: "데이터" },
  { name: "SPSS", aliases: ["에스피에스에스"], group: "데이터" },
  { name: "Tableau", aliases: ["태블로", "타블로"], group: "시각화" },
  { name: "Power BI", aliases: ["파워비아이", "파워 BI"], group: "시각화" },
  { name: "Looker Studio", aliases: ["루커", "데이터 스튜디오"], group: "시각화" },
  { name: "A/B 테스트", aliases: ["에이비 테스트", "AB테스트", "실험 설계"], group: "분석 방법" },
  { name: "통계 분석", aliases: ["통계"], group: "분석 방법" },
  { name: "재무 모델링", aliases: ["재무 모델", "밸류에이션"], group: "분석 방법" },
  { name: "시장 조사", aliases: ["리서치", "시장조사"], group: "분석 방법" },
  { name: "DART 공시 분석", aliases: ["다트", "전자공시", "DART"], group: "분석 방법" },
  // 마케팅·그로스
  { name: "GA4", aliases: ["구글 애널리틱스", "Google Analytics", "지에이포"], group: "마케팅" },
  { name: "Google Tag Manager", aliases: ["구글 태그 매니저", "GTM"], group: "마케팅" },
  { name: "Amplitude", aliases: ["앰플리튜드"], group: "마케팅" },
  { name: "Mixpanel", aliases: ["믹스패널"], group: "마케팅" },
  { name: "Braze", aliases: ["브레이즈"], group: "마케팅" },
  { name: "Salesforce", aliases: ["세일즈포스"], group: "마케팅" },
  { name: "HubSpot", aliases: ["허브스팟"], group: "마케팅" },
  { name: "Google Ads", aliases: ["구글 애즈", "구글 광고"], group: "마케팅" },
  { name: "Meta 광고", aliases: ["메타 광고", "페이스북 광고", "인스타그램 광고"], group: "마케팅" },
  { name: "네이버 검색광고", aliases: ["네이버 광고", "SA"], group: "마케팅" },
  { name: "카카오모먼트", aliases: ["카카오 광고"], group: "마케팅" },
  { name: "SEO", aliases: ["검색엔진 최적화", "에스이오"], group: "마케팅" },
  { name: "CRM 캠페인 자동화", aliases: ["CRM", "마케팅 자동화"], group: "마케팅" },
  // 기획·협업
  { name: "Figma", aliases: ["피그마"], group: "기획·디자인" },
  { name: "Notion", aliases: ["노션"], group: "협업" },
  { name: "Jira", aliases: ["지라"], group: "협업" },
  { name: "Confluence", aliases: ["컨플루언스"], group: "협업" },
  { name: "Slack", aliases: ["슬랙"], group: "협업" },
  { name: "Miro", aliases: ["미로"], group: "협업" },
  { name: "PowerPoint", aliases: ["파워포인트", "피피티", "PPT"], group: "업무 도구" },
  { name: "Word", aliases: ["워드"], group: "업무 도구" },
  { name: "Photoshop", aliases: ["포토샵"], group: "기획·디자인" },
  { name: "Illustrator", aliases: ["일러스트레이터"], group: "기획·디자인" },
  { name: "Canva", aliases: ["캔바"], group: "기획·디자인" },
  { name: "Premiere Pro", aliases: ["프리미어"], group: "기획·디자인" },
  // AI·개발
  { name: "ChatGPT 활용", aliases: ["챗GPT", "챗지피티", "생성형 AI"], group: "AI" },
  { name: "프롬프트 엔지니어링", aliases: ["프롬프트"], group: "AI" },
  { name: "OpenAI API", aliases: ["오픈AI", "오픈에이아이"], group: "AI" },
  { name: "LangChain", aliases: ["랭체인"], group: "AI" },
  { name: "LangGraph", aliases: ["랭그래프"], group: "AI" },
  { name: "Streamlit", aliases: ["스트림릿"], group: "AI" },
  { name: "scikit-learn", aliases: ["사이킷런"], group: "AI" },
  { name: "Git", aliases: ["깃", "깃허브", "GitHub"], group: "개발" },
  { name: "JavaScript", aliases: ["자바스크립트"], group: "개발" },
  { name: "HTML/CSS", aliases: ["에이치티엠엘"], group: "개발" },
  { name: "Zapier", aliases: ["재피어"], group: "업무 자동화" },
  { name: "Airtable", aliases: ["에어테이블"], group: "업무 자동화" },
];

/** 자격증: 넣을 때는 '약칭(정식명)' 하나의 문자열로 저장한다 */
export const CERTIFICATES: CatalogItem[] = [
  { name: "ADsP", aliases: ["데이터분석 준전문가", "에이디에스피"], issuer: "한국데이터산업진흥원", group: "데이터분석 준전문가" },
  { name: "ADP", aliases: ["데이터분석 전문가"], issuer: "한국데이터산업진흥원", group: "데이터분석 전문가" },
  { name: "SQLD", aliases: ["SQL 개발자", "에스큐엘디"], issuer: "한국데이터산업진흥원", group: "SQL 개발자" },
  { name: "SQLP", aliases: ["SQL 전문가"], issuer: "한국데이터산업진흥원", group: "SQL 전문가" },
  { name: "DAsP", aliases: ["데이터아키텍처 준전문가"], issuer: "한국데이터산업진흥원", group: "데이터아키텍처 준전문가" },
  { name: "빅데이터분석기사", aliases: ["빅분기"], issuer: "한국데이터산업진흥원" },
  { name: "정보처리기사", aliases: ["정처기"], issuer: "한국산업인력공단" },
  { name: "사회조사분석사 2급", aliases: ["사조사"], issuer: "한국산업인력공단" },
  { name: "컴퓨터활용능력 1급", aliases: ["컴활 1급", "컴활"], issuer: "대한상공회의소" },
  { name: "컴퓨터활용능력 2급", aliases: ["컴활 2급"], issuer: "대한상공회의소" },
  { name: "유통관리사 2급", aliases: ["유통관리사"], issuer: "대한상공회의소" },
  { name: "전산회계 1급", aliases: ["전산회계"], issuer: "한국세무사회" },
  { name: "투자자산운용사", aliases: ["투운사"], issuer: "금융투자협회" },
  { name: "한국사능력검정 1급", aliases: ["한능검", "한국사"], issuer: "국사편찬위원회" },
  { name: "TESAT", aliases: ["테샛", "경제이해력검증"], issuer: "한국경제신문" },
  { name: "매경TEST", aliases: ["매경 테스트"], issuer: "매일경제신문" },
  { name: "GAIQ", aliases: ["구글 애널리틱스 자격", "Google Analytics 인증", "구글 애널리틱스"], issuer: "Google", group: "Google Analytics 인증" },
  { name: "Google Ads 인증", aliases: ["구글 애즈 인증", "구글 광고 인증"], issuer: "Google" },
  { name: "PMP", aliases: ["프로젝트 관리 전문가"], issuer: "PMI", group: "Project Management Professional" },
  { name: "AWS Cloud Practitioner", aliases: ["AWS", "에이더블유에스"], issuer: "Amazon Web Services" },
];
/** 자격증 저장 문자열: 'ADsP(데이터분석 준전문가)' / '정보처리기사' */
export const certLabel = (c: CatalogItem) => (c.group ? `${c.name}(${c.group})` : c.name);

/** 어학: 언어 → 시험 → 등급(또는 점수) */
export interface LangTest { name: string; grades?: string[]; score?: { min: number; max: number; step?: number } }
export const LANGUAGE_TESTS: Record<string, LangTest[]> = {
  영어: [
    { name: "OPIc", grades: ["AL", "IH", "IM3", "IM2", "IM1", "IL", "NH"] },
    { name: "TOEIC Speaking", grades: ["AL", "IH", "IM3", "IM2", "IM1", "IL"] },
    { name: "TOEIC", score: { min: 10, max: 990, step: 5 } },
    { name: "TOEFL iBT", score: { min: 0, max: 120 } },
    { name: "IELTS", grades: ["9.0", "8.5", "8.0", "7.5", "7.0", "6.5", "6.0", "5.5", "5.0"] },
    { name: "회화", grades: ["비즈니스 가능", "일상 회화", "읽기·쓰기 가능"] },
  ],
  일본어: [
    { name: "JLPT", grades: ["N1", "N2", "N3", "N4", "N5"] },
    { name: "JPT", score: { min: 10, max: 990, step: 5 } },
    { name: "OPIc", grades: ["AL", "IH", "IM3", "IM2", "IM1", "IL"] },
    { name: "회화", grades: ["비즈니스 가능", "일상 회화", "읽기·쓰기 가능"] },
  ],
  중국어: [
    { name: "HSK", grades: ["6급", "5급", "4급", "3급"] },
    { name: "OPIc", grades: ["AL", "IH", "IM3", "IM2", "IM1", "IL"] },
    { name: "회화", grades: ["비즈니스 가능", "일상 회화", "읽기·쓰기 가능"] },
  ],
  기타: [{ name: "회화", grades: ["비즈니스 가능", "일상 회화", "읽기·쓰기 가능"] }],
};
/** '영어 OPIc IH', '영어 회화 비즈니스 가능', '영어 TOEIC 900' */
export const langLabel = (lang: string, test: string, grade: string) => `${lang} ${test} ${grade}`.trim();

const norm = (s: string) => s.toLowerCase().replace(/[\s()·/._-]+/g, "");

/** 입력어로 찾기: 이름·별칭이 입력어로 시작하는 것 먼저, 그다음 포함하는 것 */
export function searchCatalog(list: CatalogItem[], q: string, limit = 8): CatalogItem[] {
  const k = norm(q);
  if (!k) return [];
  const keys = (c: CatalogItem) => [c.name, c.group ?? "", ...(c.aliases ?? [])].map(norm).filter(Boolean);
  const starts = list.filter((c) => keys(c).some((x) => x.startsWith(k)));
  const contains = list.filter((c) => !starts.includes(c) && keys(c).some((x) => x.includes(k)));
  return [...starts, ...contains].slice(0, limit);
}

/** 자유롭게 적은 값 → 목록의 정식 이름 ('구글 애널리틱스 자격' → 'GAIQ(Google Analytics 인증)') */
export function canonical(list: CatalogItem[], value: string, label: (c: CatalogItem) => string = (c) => c.name): string | null {
  const k = norm(value.replace(/\(.*?\)/g, ""));
  const hit = list.find((c) => [c.name, c.group ?? "", ...(c.aliases ?? [])].map(norm).some((x) => x && x === k));
  return hit ? label(hit) : null;
}
