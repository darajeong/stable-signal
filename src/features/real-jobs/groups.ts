/**
 * 실제 공고의 직무 묶음. 채용 API는 직무를 따로 주지 않아서 공고 제목을 보고 나눈다. 알 수 없으면 '그 밖'.
 * 이름과 나누는 정도는 사람인·잡코리아의 직무 분류(21가지)를 참고했다.
 */
export const JOB_GROUPS = [
  "서비스 기획·PM", "사업 기획·운영", "마케팅·홍보", "콘텐츠·미디어", "디자인", "데이터 분석", "AI·머신러닝", "소프트웨어 개발", "인프라·보안", "QA·테스트", "반도체·하드웨어", "자동차·로봇",
  "영업", "제휴·사업 개발", "상품 기획·MD", "매장·현장 서비스", "물류·구매", "생산·품질·안전", "고객 상담·지원", "인사·총무", "회계·재무", "법무·준법", "의료·제약", "그 밖",
] as const;
export type JobGroup = (typeof JOB_GROUPS)[number];

/** 위에서부터 처음 맞는 묶음. 하는 일을 똑똑히 말하는 이름(기획자, 마케터, 디자이너)을 앞에, 넓은 말(전략, 운영)을 뒤에 둔다 */
const RULES: [JobGroup, RegExp][] = [
  ["의료·제약", /medical (science|representative|director|advisor|manager)|\bMSL\b|clinical|임상|제약\s*영업|pharmacovigilance|regulatory affairs|hematology|oncology|immunology|aesthetics|patient experience|간호사|약사/i],
  ["마케팅·홍보", /product marketing|프로덕트\s*마케/i],
  ["콘텐츠·미디어", /콘텐츠\s*(기획|제작|마케|매니저|디자이너|에디터|크리에이터)|에디터|\beditor\b|카피라이터|copywriter|영상\s*(제작|편집|\bPD\b)|video (editor|producer)|voice over|보이스|성우|locali[sz]ation|번역|통역|통번역|translat|linguist|스토리\s*작가|시나리오|narrative|sound design|사운드|크리에이터|\bcreator\b|스타일리스트|photographer|포토/i],
  ["QA·테스트", /\bQA\b|\bSDET\b|\bSQA\b|테스터|\btester\b|quality assurance|test (engineer|automation|lead)|테스트\s*(엔지니어|자동화)/i],
  ["디자인", /디자이너|디자인|designer|product design|\bUX\b|\bUI\b|artist|아티스트|art director|아트\s*디렉터|원화|모델러|레벨러|애니메이터|animator|모션\s*그래픽|visual merchandis/i],
  ["상품 기획·MD", /상품\s?기획|\bMD\b|머천다이저|merchandis|category manager|e-?commerce manager|카테고리\s*매니저|바이어|\bbuyer\b|brand manager|브랜드\s*매니저|vendor manage|inventory analyst/i],
  ["서비스 기획·PM", /product (manage|owner|planning|lead)|porduct manage|program manage|project manage|프로덕트\s*(매니저|오너|리드)|프로그램\s*매니저|프로젝트\s*매니저|\bP[MO]\b|\bTPM\b|서비스\s?기획|기획자|게임\s*(기획|디자이너)|game design/i],
  ["마케팅·홍보", /마케|marketing|marketer|public relations|\bPR\b|홍보|브랜드\s*전략|brand (strateg|communicat)|social media|커뮤니티\s*매니저|community manager|developer (evangelist|relations)|devrel|\bCRM\b|growth lead/i],
  ["영업", /영업|세일즈|\bsales\b|account (executive|manage|director|partner|specialist|development)|key account|relationship manager|country manager|head of korea$|regional vice president|셀러\s*(광고|영업)|client partner/i],
  ["제휴·사업 개발", /사업\s*개발|business development|제휴|partnership|partner (manage|lead|sales|develop)|alliance|파트너\s*(매니저|개발|관리)/i],
  ["데이터 분석", /데이터\s*(분석|사이언|과학)|data (analy|scien)|분석가|analytics|business intelligence|\bBI\b|quantitative/i],
  ["AI·머신러닝", /machine learning|\bML\b|\bMLOps\b|\bLLM\b|\bAI\b.{0,24}(engineer|scientist|architect|엔지니어|연구|모델|research|transformation|delivery|product dev)|applied scientist|응용 과학자|머신러닝|딥러닝|deep learning|computer vision|research scientist|perception|autonomy|컴퓨터\s*비전/i],
  ["반도체·하드웨어", /hardware|하드웨어|firmware|펌웨어|\bFPGA\b|\bSoC\b|\bRTL\b|\bASIC\b|\bPCB\b|silicon|반도체|회로|physical design|\bNPU\b|\bRF\b|electrical|electronics|wireless|compiler engineer|kernel/i],
  ["자동차·로봇", /기구\s*설계|mechanical|전장|embedded|임베디드|sensor|센서|vehicle|차량|automotive|자율\s*주행|robot|로봇|\bADAS\b|\bAUTOSAR\b|adaptive|bsw|brakes?|calibration|캘리브레이션/i],
  ["인프라·보안", /devops|\bSRE\b|site reliability|인프라|infrastructure|cybersecurity|정보\s*보안|보안\s*(담당|엔지니어|운영|관제)|security|\bCISO\b|\bDBA\b|database|network engineer|네트워크\s*엔지니어|system(s)? engineer|시스템\s*엔지니어|클라우드\s*엔지니어|cloud (engineer|infra)|\bIT\b\s*(infra|specialist|operations|support|운영|지원|consultant)/i],
  ["고객 상담·지원", /고객\s*(지원|상담|경험|센터|서비스|응대|민원|성공)|상담|customer (support|service|experience|care|success|engineer|solution|education|onboarding)|\bCS\b|\bCX\b|support (specialist|agent|associate|engineer)|technical support|기술\s*지원|trust (&|and) safety|training manager/i],
  ["소프트웨어 개발", /개발자|개발\s*(팀|리드|엔지니어)|software|developer|programmer|프로그래머|back-?end|front-?end|full-?\s?stack|백엔드|프론트엔드|풀스택|서버|안드로이드|android|\biOS\b|solutions? (architect|engineer)|솔루션\s*(엔지니어|아키텍트)|forward deployed|데이터\s*엔지니어|data (engineer|platform)|platform engineer|아키텍트|\bCTO\b|클라이언트/i],
  ["생산·품질·안전", /생산|제조|manufactur|production operator|maintenance|설비\s*보전|품질|quality (engineer|manage|control)|manager, quality|보건\s*관리|산업\s*안전|안전\s*(관리|보건)|\bEHS\b|safety|health officer|공정(?!\s*거래)|process (engineer|manage)|npd|\bR&D\b|건축|설비/i],
  ["인사·총무", /recruit|sourcer|talent|people|\bHR(BP|D|M|IS)?\b|human resources|payroll|total rewards|learning & development|총무|인사|채용\s*(담당|매니저|리드|운영)|노무|\bER manager|조직문화|workplace|office manager|executive assistan|personal assistant|비서/i],
  ["법무·준법", /법무|변호사|변리사|법규|준법|컴플라이언스|legal|counsel|compliance|privacy|data protection|개인(\(신용\))?정보|policy|정책|대관|public affairs|government (affairs|relations)/i],
  ["회계·재무", /회계|재무|세무|자금|정산|내부\s?통제|감사|공시|account(ant|ing)\b|financ|\bFP&A\b|\btax\b|treasury|cash management|audit|\bIR\b|\brisk\b|리스크|investment|투자|controller/i],
  ["매장·현장 서비스", /매장|점장|store manager|sales advisor|barista|바리스타|bartender|카페|\bF&B\b|director of rooms|호텔|product guide|가이드|floor manager|현장\s*(관리|운영)|주방/i],
  ["물류·구매", /물류|배송|풀필먼트|fulfil?lment|logistics|supply chain|\bSCM\b|창고|warehouse|구매|procurement|purchas|소싱|sourcing|재고|inventory|지게차/i],
  ["소프트웨어 개발", /엔지니어|engineer|architect\b/i],
  ["사업 기획·운영", /기획|전략|strategy|strategist|컨설턴트|consultant|chief of staff|ceo staff|신사업|business (analyst|operation)|biz ?ops|planning|producer|프로듀서|corporate development|운영|오퍼레이션|operations?\b|\bops\b|go-?to-?market|\bGTM\b|enablement|specification/i],
  ["마케팅·홍보", /브랜드|brand|커뮤니케이션|communications?\b|퍼포먼스|growth|광고|콘텐츠|content/i],
  ["제휴·사업 개발", /파트너|partner|vendor|셀러/i],
];
/** 매장 판매직은 이름에 sales가 있어도 영업이 아니다. 앞에 붙은 [회사·부서 이름]과 괄호 속 설명에는 다른 직무의 말이 섞여 있어서 먼저 빼고 본다 */
const STORE = /sales advisor|floor manager|product guide|store manager|department manager/i;
export function jobGroupOf(title: string): JobGroup {
  if (STORE.test(title)) return "매장·현장 서비스";
  const short = title.replace(/\[[^\]]*\]/g, " ").replace(/\([^)]*\)/g, " ").trim();
  const find = (text: string) => RULES.find(([, words]) => words.test(text))?.[0];
  return find(short) ?? find(title.replace(/^(\[[^\]]*\]\s*)+/, "")) ?? "그 밖";
}
