/** 실제 공고의 직무 묶음. 채용 API는 직무를 따로 주지 않아서 공고 제목을 보고 나눈다. 알 수 없으면 '그 밖' */
export const JOB_GROUPS = ["기획·PM", "마케팅·콘텐츠", "데이터·AI", "개발", "디자인", "영업·제휴", "운영·물류", "고객 지원", "인사·총무", "재무·법무", "연구·하드웨어", "그 밖"] as const;
export type JobGroup = (typeof JOB_GROUPS)[number];

/** 위에서부터 처음 맞는 묶음. 하는 일을 똑똑히 말하는 이름(기획자, 마케터, 디자이너)을 앞에, 넓은 말(전략, 운영)을 뒤에 둔다 */
const RULES: [JobGroup, RegExp][] = [
  ["기획·PM", /product (manage|owner|planning)|porduct manage|program manage|project manage|프로덕트\s*(매니저|오너|리드)|프로그램\s*매니저|프로젝트\s*매니저|\bP[MO]\b|\bTPM\b|기획자|상품\s?기획|서비스\s?기획/i],
  ["마케팅·콘텐츠", /마케|marketing|marketer|public relations|\bPR\b|홍보|브랜드\s*(매니저|전략)|brand (manage|strateg)|콘텐츠|content|에디터|editor|카피|social media|커뮤니티\s*매니저|community manager|크리에이터|creator|\bPD\b|스타일리스트/i],
  ["디자인", /디자이너|디자인|designer|product design|\bUX\b|\bUI\b|artist|아티스트|art director|아트\s*디렉터|원화|모델러|레벨러|애니메이터|animator|모션\s*그래픽/i],
  ["영업·제휴", /영업|세일즈|\bsales\b|account (executive|manage|director)|relationship manager|사업\s*개발|business development|제휴|partnership|country manager|head of korea$/i],
  ["데이터·AI", /데이터\s*(분석|엔지니어|사이언|과학)|data (scien|analy|engineer|platform|& analytics)|machine learning|\bML\b|\bMLOps\b|\bLLM\b|\bAI\b.{0,24}(engineer|scientist|architect|엔지니어|연구|모델)|분석가|analytics|business intelligence|\bBI\b|머신러닝|딥러닝|computer vision|research scientist/i],
  ["연구·하드웨어", /hardware|하드웨어|firmware|펌웨어|\bFPGA\b|\bSoC\b|\bRTL\b|\bASIC\b|\bPCB\b|silicon|반도체|회로|기구\s*설계|mechanical|electrical|전장|embedded|임베디드|sensor|센서\s*(개발|엔지니어)|vehicle|차량\s*(개발|제어|검증)|manufactur|생산\s*기술|physical design|\bNPU\b|robot|로봇|research engineer|연구원|validation/i],
  ["개발", /개발자|개발\s*(팀|리드|엔지니어)|엔지니어|engineer|developer|programmer|프로그래머|back-?end|front-?end|백엔드|프론트엔드|서버|안드로이드|android|\biOS\b|devops|\bSRE\b|\bQA\b|테스터|cybersecurity|정보\s*보안|보안\s*(담당|운영)|architect|아키텍트|인프라|\bDBA\b|\bCTO\b|\bIT\b/i],
  ["인사·총무", /recruit|sourcer|talent|people|\bHR(BP|D|M|IS)?\b|human resources|payroll|total rewards|learning & development|총무|인사|채용\s*(담당|매니저|리드|운영)|노무|조직문화|workplace|office manager|executive assistan|비서|보건관리|산업안전|safety planning|안전\s*관리/i],
  ["재무·법무", /회계|재무|세무|자금|정산|법무|변호사|변리사|법규|준법|컴플라이언스|내부\s?통제|감사|공시|account(ant|ing)\b|financ|\bFP&A\b|\btax\b|treasury|cash management|legal|counsel|compliance|audit|\bIR\b|privacy|data protection|개인(\(신용\))?정보|\brisk\b|리스크|investment|투자/i],
  ["고객 지원", /고객\s*(지원|상담|경험|센터|서비스|응대|민원)|상담|customer (support|service|experience|care)|\bCS\b|\bCX\b|support (specialist|agent|associate)|trust (&|and) safety/i],
  ["기획·PM", /기획|전략|strategy|strategist|컨설턴트|consultant|chief of staff|신사업|business analyst|planning|producer|프로듀서|corporate development|policy|정책/i],
  ["마케팅·콘텐츠", /브랜드|brand|커뮤니케이션|communications?\b|\bCRM\b|퍼포먼스|growth|광고/i],
  ["영업·제휴", /파트너|partner|alliance|\bMD\b|머천다이저|category manager|카테고리\s*매니저|바이어|buyer|vendor|소싱|sourcing|go-?to-?market|\bGTM\b|customer (success|activation|engagement)|고객\s*성공|셀러|enablement/i],
  ["운영·물류", /물류|배송|풀필먼트|fulfil?lment|logistics|supply chain|\bSCM\b|창고|warehouse|운영|오퍼레이션|operations?\b|\bops\b|구매|procurement|현장|매장|점장|store manager|공정|지게차|간호|시설|설비|facilit|process/i],
];
/** 앞에 붙은 [회사·부서 이름]과 괄호 속 설명에는 다른 직무의 말이 섞여 있어서 먼저 빼고 본다 */
export function jobGroupOf(title: string): JobGroup {
  const short = title.replace(/\[[^\]]*\]/g, " ").replace(/\([^)]*\)/g, " ").trim();
  const find = (text: string) => RULES.find(([, words]) => words.test(text))?.[0];
  return find(short) ?? find(title.replace(/^(\[[^\]]*\]\s*)+/, "")) ?? "그 밖";
}
