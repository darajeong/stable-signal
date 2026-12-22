import type { Application, AppStage, CalendarEvent, CareerDocument, CareerProfile, InterviewRecord, Offer, Project, User } from "@/types";
import { JOBS } from "./jobs";

/** 모든 사용자·프로필은 데모용 가상 설정이다. */
export const USERS: (User & { backendId: string })[] = [
  { id: "dara", backendId: "U1", name: "정다라", email: "dara@demo.stablesignal.kr", avatarColor: "#4F46E5", persona: "제휴·데이터 마케팅 6년 → 데이터 분석가 이직 준비", demoNote: "지원서 작성 중이에요. SQL 분석 경험을 근거로 수정안을 준비해요.", expectedDecision: "ACTION" },
  { id: "hyungjun", backendId: "U2", name: "안형준", email: "hyungjun@demo.stablesignal.kr", avatarColor: "#0369A1", persona: "경력 8년 · 플랫폼 제휴 · 동일 공고 지원 완료", demoNote: "이미 지원한 공고 버전이라 추가 작업이 없습니다.", expectedDecision: "SILENT" },
  { id: "jihoon", backendId: "U3", name: "박지훈", email: "jihoon@demo.stablesignal.kr", avatarColor: "#B45309", persona: "물류 데이터 분석 3년 · 지원 포기", demoNote: "지원을 포기한 공고라 변경 사항을 알리지 않아요.", expectedDecision: "SILENT" },
  { id: "seoyun", backendId: "U4", name: "김서윤", email: "seoyun@demo.stablesignal.kr", avatarColor: "#047857", persona: "경력 4년 · 브랜드 마케팅 → 제휴 직무 전환", demoNote: "관련 경력 증빙 자료가 부족해 판단을 보류합니다.", expectedDecision: "HOLD" },
];

export const PROFILES: Record<string, CareerProfile> = {
  dara: {
    userId: "dara", status: "이직 준비", segment: "경력", totalYears: 6.3, currentCompany: "(가상) 스트림온 미디어커머스", currentRole: "제휴마케팅 매니저",
    desiredRoles: ["데이터 분석", "제휴마케팅", "플랫폼 사업개발", "AI 서비스 기획", "신사업 전략"], industries: ["전자·가전", "IT·플랫폼", "미디어·콘텐츠"],
    desiredSalary: 7200, currentSalary: 6100, locations: ["서울", "경기 성남시"], companySize: ["대기업", "유니콘"], workStyle: ["하이브리드"],
    moveTiming: "3개월 이내", moveReason: "제휴 캠페인 성과 분석 경험을 살려 데이터 분석가로 이직하고 싶어서",
    mustHaves: ["플랫폼·콘텐츠 사업", "데이터 기반 의사결정 문화"], interestCompanies: ["lg", "naver", "samsung", "kakao", "toss"],
    skills: ["SQL", "Excel 고급", "Tableau", "Python 기초", "GA4", "Notion", "Figma(뷰어)"], certificates: ["ADsP(데이터분석 준전문가)", "구글 애널리틱스 자격"],
    languages: ["영어 OPIc IH", "비즈니스 이메일·미팅 가능"], awards: ["사내 분기 MVP (2024 Q3)", "KAIST 기업 분석 과정 수료"],
    culture: ["수평적 소통", "성과 중심"], values: ["성장", "신뢰", "자율성"], birthYear: 1993, headline: "제휴·데이터 마케팅 6년 경력을 바탕으로 데이터 분석가 이직 준비 중",
  },
  hyungjun: {
    userId: "hyungjun", status: "경력", segment: "경력", totalYears: 8.1, currentCompany: "(가상) 넥스트플레이", currentRole: "플랫폼 제휴 리드",
    desiredRoles: ["제휴마케팅", "신사업 전략"], industries: ["전자·가전", "미디어·콘텐츠"], desiredSalary: 8600, currentSalary: 7800, locations: ["서울"], companySize: ["대기업"], workStyle: ["출근"],
    moveTiming: "6개월 이내", moveReason: "글로벌 플랫폼 경험", mustHaves: ["글로벌"], interestCompanies: ["lg"], skills: ["협상", "Excel"], certificates: [], languages: ["영어 비즈니스"], awards: [], culture: [], values: ["성취"], headline: "플랫폼 제휴 8년",
  },
  jihoon: {
    userId: "jihoon", status: "경력", segment: "경력", totalYears: 3.1, currentCompany: "(가상) 예시물류", currentRole: "데이터 분석 담당",
    desiredRoles: ["데이터 분석"], industries: ["IT·플랫폼"], desiredSalary: 5200, currentSalary: 4600, locations: ["서울"], companySize: ["대기업"], workStyle: ["출근"],
    moveTiming: "6개월 이내", moveReason: "물류 데이터 분석 전문성 강화", mustHaves: [], interestCompanies: [], skills: ["SQL", "Excel"], certificates: [], languages: [], awards: [], culture: [], values: ["성장"], headline: "반품 사유와 재고 흐름을 분석하는 물류 데이터 분석가",
  },
  seoyun: {
    userId: "seoyun", status: "직무 전환", segment: "경력", totalYears: 4.2, currentCompany: "(가상) 뷰티브랜드 루미", currentRole: "브랜드 마케터",
    desiredRoles: ["제휴마케팅", "신사업 전략"], industries: ["전자·가전", "미디어·콘텐츠"], desiredSalary: 5600, currentSalary: 4800, locations: ["서울"], companySize: ["대기업", "중견"], workStyle: ["하이브리드"],
    moveTiming: "1년 이내", moveReason: "제휴 직무로 전환", mustHaves: [], interestCompanies: ["lg"], skills: ["SNS 운영", "Photoshop"], certificates: [], languages: ["영어 기초"], awards: [], culture: [], values: ["배려"], headline: "브랜드 마케터, 제휴 직무 전환 준비",
  },
};

const P = (u: string, id: string, x: Omit<Project, "id" | "userId" | "updatedAt" | "originalName"> & { originalName?: string }): Project => ({ id, userId: u, updatedAt: "2026-12-01T10:00:00+09:00", originalName: x.originalName ?? x.name, ...x });

export const PROJECTS: Project[] = [
  P("dara", "p-ott", {
    name: "OTT 콘텐츠 제휴 공동 프로모션 운영", originalName: "스튜디오 제휴 시즌 프로모션", period: { start: "2023-03", end: "2024-02" }, org: "(가상) 스트림온 미디어커머스",
    purpose: "TVOD 신작 구매 전환 확대", problem: "신작 출시 후 2주가 지나면 구매가 급감하고 CP별 프로모션 성과 기준이 달라 협상이 반복됨",
    process: "CP 6곳과 공동 할인·번들 구조를 설계하고, 프로모션 효과를 동일 기준(증분 매출)으로 비교하는 리포트를 도입",
    role: "제휴 구조 설계, 할인 조건 협상, 주간 성과 리포트 작성(PM)", outcome: "프로모션 기간 TVOD 매출 전년 동기 대비 38% 증가",
    quantitative: ["TVOD 매출 +38% (전년 동기 대비)", "신규 구매자 2.1만 명", "CP 재계약률 100% (6/6)"], qualitative: ["CP별 성과 기준을 통일해 협상 기간 단축"],
    tools: ["Excel", "SQL", "Tableau"], competencies: ["partnership", "campaign", "content", "platform", "negotiation", "finance", "communication"], industries: ["미디어·콘텐츠"], evidence: ["doc-resume", "doc-portfolio"], aiTags: ["TVOD", "CP 제휴", "증분 매출"], starred: true,
  }),
  P("dara", "p-data", {
    name: "고객 구매 데이터 분석 기반 리타겟팅 개선", originalName: "구매 로그 분석 TF", period: { start: "2024-03", end: "2024-09" }, org: "(가상) 스트림온 미디어커머스",
    purpose: "이탈 고객 재구매 유도", problem: "리타겟팅 대상이 전체 방문자로 설정되어 비용 대비 효율이 낮음",
    process: "SQL로 구매 로그 18개월치를 추출해 RFM 세그먼트를 정의하고, 세그먼트별 메시지·쿠폰을 A/B 테스트",
    role: "데이터 추출·세그먼트 정의·실험 설계 주도", outcome: "리타겟팅 전환율 2.4%p 개선, 쿠폰 비용 21% 절감",
    quantitative: ["전환율 3.1% → 5.5%", "쿠폰 비용 -21%", "재구매율 +12%"], qualitative: ["마케팅팀 최초의 세그먼트 기준 수립"],
    tools: ["SQL(BigQuery)", "Python(pandas)", "Tableau"], competencies: ["data", "sql", "crm", "performance", "visualization"], industries: ["미디어·콘텐츠", "이커머스"], evidence: ["doc-resume", "doc-portfolio"], aiTags: ["RFM", "A/B 테스트", "SQL"], starred: true,
  }),
  P("dara", "p-kaist", {
    name: "KAIST 기업 분석 프로젝트 — 국내 플랫폼 3사 비교", period: { start: "2025-03", end: "2025-06" }, org: "KAIST 경영대학 기업 분석 과정(가상 수료 과제)",
    purpose: "플랫폼 기업의 수익 구조 비교", problem: "광고·커머스·구독 수익 비중이 다른 기업을 같은 기준으로 비교하기 어려움",
    process: "공시 자료로 사업부별 매출 구조를 재분류하고 단위경제(Unit Economics)를 비교하는 프레임 작성",
    role: "재무 분석 및 최종 발표(4인 팀 중 리더)", outcome: "과정 우수 과제 선정", quantitative: ["5개년 재무 데이터 정리", "평가 1위(12팀 중)"], qualitative: ["공시 기반 분석 프레임 습득"],
    tools: ["Excel", "DART", "PowerPoint"], competencies: ["research", "strategy", "finance", "consulting", "leadership"], industries: ["IT·플랫폼"], evidence: ["doc-kaist"], aiTags: ["재무 분석", "플랫폼 비교"],
  }),
  P("dara", "p-youtube", {
    name: "유튜브 댓글 분석 대시보드", period: { start: "2025-07", end: "2025-09" }, org: "개인 프로젝트",
    purpose: "콘텐츠 반응을 정량화", problem: "콘텐츠 반응을 조회수로만 판단해 실제 감정·주제를 놓침",
    process: "YouTube Data API로 댓글 4만 건을 수집하고 LLM으로 감정·주제를 분류해 대시보드로 시각화",
    role: "기획·개발·분석 단독 수행", outcome: "주제별 반응 패턴 리포트 공개", quantitative: ["댓글 4만 건 분석", "주제 분류 정확도 87%(수작업 표본 대비)"], qualitative: ["LLM 활용 텍스트 분석 경험"],
    tools: ["Python", "OpenAI API", "Streamlit"], competencies: ["data", "sql", "ai", "visualization", "ux"], industries: ["미디어·콘텐츠"], link: "github.com/demo/yt-dashboard (가상)", evidence: ["doc-github"], aiTags: ["LLM", "텍스트 분석", "대시보드"],
  }),
  P("dara", "p-agent", {
    name: "AI 에이전트 커리어 서비스 기획", period: { start: "2025-10", end: "2026-02" }, org: "사이드 프로젝트",
    purpose: "채용공고 변화 감지 에이전트 MVP", problem: "구직자가 공고 변경을 놓치고 매번 지원서를 새로 작성함",
    process: "사용자 인터뷰 12명 → 요구사항 정의 → LangGraph 기반 워크플로 설계 → 프로토타입 테스트",
    role: "서비스 기획·PRD 작성·프롬프트 설계", outcome: "베타 사용자 30명 테스트", quantitative: ["인터뷰 12명", "베타 30명", "작성 시간 60% 단축(설문 응답 기준)"], qualitative: ["에이전트 승인 흐름 설계"],
    tools: ["Notion", "Figma", "LangGraph"], competencies: ["ai", "pm", "ux", "newbiz"], industries: ["IT·플랫폼"], evidence: ["doc-portfolio"], aiTags: ["AI 에이전트", "PRD", "HITL"],
  }),
  P("dara", "p-platform", {
    name: "멤버십 플랫폼 서비스 개편 기획", period: { start: "2022-06", end: "2022-12" }, org: "(가상) 스트림온 미디어커머스",
    purpose: "유료 멤버십 가입 전환 개선", problem: "혜택 페이지 이탈률 72%", process: "사용자 여정 분석 → 혜택 구조 재설계 → 화면 개선",
    role: "마케팅 측 요구사항 정의, 혜택 구조 설계", outcome: "가입 전환율 1.6배", quantitative: ["이탈률 72% → 54%", "가입 전환 1.6배"], qualitative: ["PM·디자인과 협업"],
    tools: ["Figma", "Amplitude"], competencies: ["pm", "platform", "ux", "crm"], industries: ["미디어·콘텐츠"], evidence: ["doc-resume"], aiTags: ["멤버십", "사용자 여정"],
  }),
  P("dara", "p-digital", {
    name: "연말 시즌 디지털 마케팅 캠페인", period: { start: "2022-10", end: "2022-12" }, org: "(가상) 스트림온 미디어커머스",
    purpose: "연말 신규 가입 확대", problem: "채널별 성과 기준이 달라 예산 배분 근거 부족", process: "채널별 어트리뷰션 기준 통일 후 예산 재배분",
    role: "캠페인 운영, 매체 예산 배분", outcome: "ROAS 320% → 410%", quantitative: ["ROAS +90%p", "CPA -18%"], qualitative: ["대행사 커뮤니케이션"],
    tools: ["GA4", "Meta 광고", "Google Ads"], competencies: ["performance", "campaign", "data"], industries: ["미디어·콘텐츠"], evidence: ["doc-resume"], aiTags: ["ROAS", "예산 최적화"],
  }),
  P("dara", "p-card", {
    name: "카드사 제휴 파트너십 운영", period: { start: "2021-02", end: "2022-05" }, org: "(가상) 스트림온 미디어커머스",
    purpose: "결제 제휴 혜택으로 신규 가입 확대", problem: "카드사별 혜택 조건이 달라 운영 비용 증가", process: "카드사 3곳과 혜택·정산 조건 표준화",
    role: "제휴 조건 협상·정산 관리", outcome: "제휴 경유 가입 1.4만 명", quantitative: ["제휴 경유 가입 1.4만", "정산 오류 0건"], qualitative: ["정산 프로세스 표준화"],
    tools: ["Excel"], competencies: ["partnership", "b2b", "negotiation", "finance", "communication"], industries: ["핀테크", "미디어·콘텐츠"], evidence: ["doc-resume"], aiTags: ["제휴", "정산"],
  }),
  P("dara", "p-sea", {
    name: "동남아 OTT 시장 조사", period: { start: "2023-01", end: "2023-02" }, org: "(가상) 스트림온 미디어커머스",
    purpose: "해외 진출 검토", problem: "국가별 결제·콘텐츠 선호 데이터 부재", process: "6개국 데스크 리서치와 현지 파트너 인터뷰(영어)",
    role: "리서치 설계·영어 인터뷰", outcome: "진출 우선순위 2개국 제안", quantitative: ["6개국 분석", "인터뷰 8건"], qualitative: ["영어 인터뷰 진행"],
    tools: ["PowerPoint", "Statista"], competencies: ["research", "global", "content", "strategy"], industries: ["미디어·콘텐츠"], evidence: ["doc-resume"], aiTags: ["해외 시장", "리서치"],
  }),
  P("dara", "p-bundle", {
    name: "신규 구독 번들 사업 기획", period: { start: "2024-10", end: "2025-02" }, org: "(가상) 스트림온 미디어커머스",
    purpose: "통신사 번들 상품 출시", problem: "단독 구독 성장 둔화", process: "번들 가격 시뮬레이션과 파트너 수익 배분 구조 설계",
    role: "사업계획서 작성, 손익 시뮬레이션", outcome: "번들 출시 3개월 가입 9천 명", quantitative: ["가입 9,000명", "RS 구조 3안 비교"], qualitative: ["경영진 보고"],
    tools: ["Excel", "PowerPoint"], competencies: ["newbiz", "strategy", "finance", "platform", "partnership"], industries: ["미디어·콘텐츠"], evidence: ["doc-resume"], aiTags: ["번들", "RS"],
  }),
  P("dara", "p-voc", {
    name: "VOC 기반 고객 경험 개선", period: { start: "2023-05", end: "2023-08" }, org: "(가상) 스트림온 미디어커머스",
    purpose: "결제 오류 문의 감소", problem: "결제 관련 VOC 월 1,200건", process: "VOC 분류 체계 수립 후 상위 이슈 3개 개선",
    role: "VOC 분석, 개선 과제 도출", outcome: "결제 문의 41% 감소", quantitative: ["VOC -41%"], qualitative: ["CS팀 협업"],
    tools: ["Excel", "Zendesk"], competencies: ["ux", "data", "crm"], industries: ["미디어·콘텐츠"], evidence: ["doc-resume"], aiTags: ["VOC"],
  }),
  P("dara", "p-dash", {
    name: "마케팅 성과 대시보드 구축", period: { start: "2023-09", end: "2023-11" }, org: "(가상) 스트림온 미디어커머스",
    purpose: "주간 보고 자동화", problem: "보고 작성에 주 6시간 소요", process: "지표 정의서 작성 후 Tableau 대시보드 구축",
    role: "지표 정의·대시보드 설계", outcome: "보고 시간 주 6시간 → 1시간", quantitative: ["보고 시간 -83%"], qualitative: ["팀 공통 지표 정의"],
    tools: ["Tableau", "SQL"], competencies: ["visualization", "data", "sql"], industries: ["미디어·콘텐츠"], evidence: ["doc-resume"], aiTags: ["대시보드", "지표 정의"],
  }),
  P("dara", "p-festival", {
    name: "대학 축제 스폰서십 유치", period: { start: "2016-03", end: "2016-05" }, org: "대학 학생회",
    purpose: "축제 예산 확보", problem: "예산 부족", process: "지역 기업 20곳 제안", role: "스폰서십 제안", outcome: "5개사 후원 유치",
    quantitative: ["5개사 유치"], qualitative: [], tools: ["PowerPoint"], competencies: ["partnership", "b2b"], industries: [], evidence: [], aiTags: ["대학 활동"],
  }),
  P("dara", "p-blog", {
    name: "개인 여행 블로그 운영", period: { start: "2019-01", end: "2021-12" }, org: "개인",
    purpose: "취미", problem: "-", process: "여행 기록 게시", role: "운영", outcome: "월 방문 3천",
    quantitative: ["월 방문 3,000"], qualitative: [], tools: ["블로그"], competencies: ["content"], industries: [], evidence: [], aiTags: ["취미"],
  }),
  // 안형준
  P("hyungjun", "hj-1", { name: "글로벌 OTT CP 제휴 리딩", period: { start: "2019-01", end: "2025-12" }, org: "(가상) 넥스트플레이", purpose: "CP 확대", problem: "CP 부족", process: "CP 20곳 계약", role: "리드", outcome: "매출 2배", quantitative: ["CP 20곳"], qualitative: [], tools: ["Excel"], competencies: ["partnership", "content", "negotiation", "global", "data"], industries: ["미디어·콘텐츠"], evidence: ["hj-doc"], aiTags: [] }),
  P("hyungjun", "hj-2", { name: "TVOD 프로모션 성과 분석", period: { start: "2022-01", end: "2023-06" }, org: "(가상) 넥스트플레이", purpose: "효율", problem: "-", process: "SQL 분석", role: "분석", outcome: "ROI +20%", quantitative: ["ROI +20%"], qualitative: [], tools: ["SQL"], competencies: ["data", "sql", "campaign"], industries: ["미디어·콘텐츠"], evidence: ["hj-doc"], aiTags: [] }),
  P("jihoon", "jh-1", { name: "반품 사유 분석과 재고 보고서 개선", period: { start: "2023-11", end: "2026-10" }, org: "(가상) 예시물류", purpose: "반품 원인 파악", problem: "반품 사유 분류 누락", process: "SQL로 반품 내역을 집계하고 품목별 재고와 비교", role: "데이터 분석 담당", outcome: "주간 재고 보고서에 반품 사유별 추이 반영", quantitative: [], qualitative: ["반품 분류 기준 정리"], tools: ["SQL", "Excel"], competencies: ["data", "sql"], industries: [], evidence: ["jh-doc"], aiTags: [] }),
  // 김서윤 (증빙 부족)
  P("seoyun", "sy-1", { name: "브랜드 SNS 콘텐츠 운영", period: { start: "2022-01", end: "2025-12" }, org: "(가상) 뷰티브랜드 루미", purpose: "인지도", problem: "-", process: "인스타그램 운영", role: "운영", outcome: "팔로워 증가", quantitative: [], qualitative: ["팔로워 증가(수치 미기재)"], tools: ["Instagram"], competencies: ["content", "campaign"], industries: ["패션·리테일"], evidence: [], aiTags: [] }),
  P("seoyun", "sy-2", { name: "인플루언서 협업(역할 미기재)", period: { start: "2023-05", end: "2023-07" }, org: "(가상) 뷰티브랜드 루미", purpose: "-", problem: "-", process: "-", role: "", outcome: "", quantitative: [], qualitative: [], tools: [], competencies: ["partnership"], industries: [], evidence: [], aiTags: [] }),
];

export const DOCUMENTS: CareerDocument[] = [
  { id: "doc-resume", userId: "dara", name: "정다라_경력기술서_2026.pdf", kind: "경력기술서", size: 482133, mime: "application/pdf", uploadedAt: "2026-11-20T21:14:00+09:00", status: "분석 완료", inUse: true, simulated: true, pages: 4 },
  { id: "doc-cv", userId: "dara", name: "정다라_이력서.docx", kind: "이력서", size: 91233, mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", uploadedAt: "2026-11-20T21:15:00+09:00", status: "분석 완료", inUse: true, simulated: true, pages: 2 },
  { id: "doc-portfolio", userId: "dara", name: "제휴·데이터 포트폴리오.pdf", kind: "포트폴리오", size: 6203321, mime: "application/pdf", uploadedAt: "2026-11-21T10:02:00+09:00", status: "분석 완료", inUse: true, simulated: true, pages: 18 },
  { id: "doc-kaist", userId: "dara", name: "KAIST_기업분석_최종보고서.pdf", kind: "프로젝트 기획서", size: 2840012, mime: "application/pdf", uploadedAt: "2026-11-22T09:40:00+09:00", status: "분석 완료", inUse: true, simulated: true, pages: 32 },
  { id: "doc-adsp", userId: "dara", name: "ADsP_합격증.png", kind: "자격증", size: 312004, mime: "image/png", uploadedAt: "2026-11-22T09:41:00+09:00", status: "분석 완료", inUse: false, simulated: true },
  { id: "doc-github", userId: "dara", name: "github.com/demo/yt-dashboard", kind: "GitHub 링크", size: 0, mime: "text/uri-list", uploadedAt: "2026-11-23T13:00:00+09:00", status: "링크", inUse: true, simulated: true, url: "https://github.com/" },
  { id: "doc-notion", userId: "dara", name: "커리어 회고 노트 (Notion)", kind: "Notion 링크", size: 0, mime: "text/uri-list", uploadedAt: "2026-11-24T08:00:00+09:00", status: "링크", inUse: false, simulated: true, url: "https://www.notion.so/" },
  { id: "hj-doc", userId: "hyungjun", name: "안형준_경력기술서.pdf", kind: "경력기술서", size: 300000, mime: "application/pdf", uploadedAt: "2026-10-01T10:00:00+09:00", status: "분석 완료", inUse: true, simulated: true, pages: 3 },
  { id: "jh-doc", userId: "jihoon", name: "박지훈_경력기술서.pdf", kind: "경력기술서", size: 300000, mime: "application/pdf", uploadedAt: "2026-10-01T10:00:00+09:00", status: "분석 완료", inUse: true, simulated: true, pages: 3 },
];

const job = (id: string) => JOBS.find((j) => j.id === id)!;
const A = (u: string, jobId: string, stage: AppStage, extra: Partial<Application> = {}): Application => {
  const j = job(jobId);
  return {
    id: `app-${u}-${jobId}`, userId: u, jobId, companyId: j.companyId, stage, jobVersion: extra.jobVersion ?? j.currentVersion,
    createdAt: "2026-11-25T10:00:00+09:00", updatedAt: extra.updatedAt ?? "2026-12-12T18:20:00+09:00", deadline: j.deadline, starred: !!extra.starred,
    notes: extra.notes ?? "", history: extra.history ?? [{ at: "2026-11-25T10:00:00+09:00", to: "관심 기업" }, ...(stage !== "관심 기업" ? [{ at: "2026-12-05T10:00:00+09:00", from: "관심 기업" as AppStage, to: stage }] : [])],
    aiStatus: extra.aiStatus ?? "최신", hrMails: extra.hrMails ?? [], outcome: extra.outcome,
  };
};

export const APPLICATIONS: Application[] = [
  A("dara", "lg-tvod", "지원 준비", { jobVersion: 1, starred: true, aiStatus: "검토 대기", notes: "webOS 플랫폼 TVOD — 대표 지원 건. 포트폴리오 제출 검토." }),
  A("dara", "samsung-gbs", "관심 기업", { aiStatus: "최신", starred: true }),
  A("dara", "naver-ai-svc", "지원 준비", { aiStatus: "확인 필요", jobVersion: 1 }),
  A("dara", "kakao-dmkt", "지원 완료", { hrMails: [{ id: "m1", at: "2026-12-11T15:02:00+09:00", from: "recruit@kakao.demo", subject: "[카카오] 서류 전형 결과 안내", body: "안녕하세요 정다라님, 서류 전형에 합격하셨습니다. 1차 면접은 12월 19일(목) 14:00 판교 아지트에서 진행됩니다.", direction: "수신" }] }),
  A("dara", "toss-pm", "지원 완료", {}),
  A("dara", "cjenm-partner-mkt", "면접 진행", { jobVersion: 1 }),
  A("dara", "coupang-crm-mkt", "불합격", { outcome: { reason: "1차 실무 면접 불합격 — 세그먼트 기준을 왜 그렇게 잡았는지, SQL 분석을 어떻게 했는지 근거 설명이 부족했음 (면접 복기 기록)", weakComps: ["sql", "data"] } }),
  A("dara", "lg-platform-bd", "관심 기업", { jobVersion: 1 }),
  A("dara", "musinsa-global-mkt", "지원 완료", {}),
  A("dara", "baemin-customer-insight", "최종 합격", {}),
  A("dara", "daangn-platform-bd", "처우 협의", { hrMails: [{ id: "m2", at: "2026-12-10T11:30:00+09:00", from: "people@daangn.demo", subject: "[당근] 처우 제안 안내", body: "기본 연봉 7,400만원, 성과급 연봉의 0~20%, 복지포인트 연 300만원, 스톡옵션 2,000주(행사가 추후 안내), 입사 예정일 2027년 2월 2일, 수습 3개월(급여 100%)을 제안드립니다.", direction: "수신" }] }),
  A("dara", "hyundai-service-planner", "지원 철회", {}),
  A("dara", "skhynix-new-biz", "관심 기업", {}),
  A("dara", "kakao-crm-mkt", "지원 완료", {}),
  A("dara", "naver-pm", "서류 합격", {}),
  A("dara", "coupang-pm", "면접 진행", {}),
  A("hyungjun", "lg-tvod", "지원 완료", { jobVersion: 2 }),
  A("hyungjun", "samsung-gbs", "지원 완료", { jobVersion: 2 }),
  A("jihoon", "lg-tvod", "지원 철회", { jobVersion: 1, notes: "지원 포기" }),
  A("jihoon", "samsung-gbs", "지원 철회", { jobVersion: 1, notes: "지원 포기" }),
  A("seoyun", "lg-tvod", "지원 준비", { jobVersion: 1 }),
  A("seoyun", "samsung-gbs", "지원 준비", { jobVersion: 1 }),
];

export const CALENDAR: CalendarEvent[] = [
  { id: "c1", userId: "dara", title: "카카오 1차 면접", date: "2026-12-19", time: "14:00", kind: "면접", applicationId: "app-dara-kakao-dmkt" },
  { id: "c2", userId: "dara", title: "LG전자 TVOD 제휴마케팅 마감", date: JOBS.find((j) => j.id === "lg-tvod")!.deadline.slice(0, 10), kind: "마감", applicationId: "app-dara-lg-tvod" },
  { id: "c3", userId: "dara", title: "CJ ENM 2차 면접", date: "2026-12-17", time: "10:30", kind: "면접", applicationId: "app-dara-cjenm-partner-mkt" },
  { id: "c4", userId: "dara", title: "쿠팡 PM 과제 제출", date: "2026-12-16", time: "23:59", kind: "과제", applicationId: "app-dara-coupang-pm" },
  { id: "c5", userId: "dara", title: "당근 처우 협의 회신", date: "2026-12-18", time: "18:00", kind: "처우", applicationId: "app-dara-daangn-platform-bd" },
  { id: "c6", userId: "dara", title: "네이버 PM 1차 면접", date: "2026-12-22", time: "15:00", kind: "면접", applicationId: "app-dara-naver-pm" },
  { id: "c7", userId: "dara", title: "당근 입사 예정일(제안)", date: "2027-02-02", kind: "입사", applicationId: "app-dara-daangn-platform-bd" },
  { id: "c8", userId: "dara", title: "네이버 AI 서비스 기획 마감", date: JOBS.find((j) => j.id === "naver-ai-svc")!.deadline.slice(0, 10), kind: "마감", applicationId: "app-dara-naver-ai-svc" },
  { id: "c9", userId: "dara", title: "삼성전자 글로벌 사업 전략 마감", date: job("samsung-gbs").deadline.slice(0, 10), kind: "마감", applicationId: "app-dara-samsung-gbs" },
];

export const INTERVIEW_RECORDS: InterviewRecord[] = [
  {
    id: "ir1", userId: "dara", companyId: "coupang", role: "와우 멤버십 CRM", stage: "1차 실무", date: "2026-11-28", result: "불합격",
    items: [
      { question: "리텐션을 높인 경험을 말해주세요.", answer: "RFM 세그먼트를 만들어 재구매율을 12% 올렸습니다.", regret: "세그먼트 기준을 왜 그렇게 잡았는지 설명이 부족했음", tag: "근거 설명" },
      { question: "메시지 피로도는 어떻게 관리하나요?", answer: "주 2회 이하로 제한했습니다.", regret: "데이터 근거 없이 답함", tag: "근거 설명" },
      { question: "SQL로 어떤 분석을 해봤나요?", answer: "구매 로그 추출과 코호트 분석을 했습니다.", regret: "쿼리 구조를 구체적으로 설명하지 못함", tag: "기술 깊이" },
    ],
    improve: "결론 → 근거 → 수치 순서로 답변하기", practice: ["세그먼트 기준 설정 근거를 1분으로", "피로도 지표(수신거부율) 예시 준비"],
  },
  {
    id: "ir2", userId: "dara", companyId: "cjenm", role: "OTT 콘텐츠 제휴마케팅", stage: "1차 실무", date: "2026-12-09", result: "합격",
    items: [
      { question: "CP와 갈등이 있었던 경험은?", answer: "할인율 분담 이슈를 증분 매출 데이터로 설득해 합의했습니다.", regret: "결과 수치를 먼저 말했으면 더 좋았을 것", tag: "구조화" },
      { question: "윈도잉 전략을 아시나요?", answer: "극장-TVOD-SVOD 순서를 설명했습니다.", regret: "FAST까지 언급 못함", tag: "산업 지식" },
    ],
    improve: "산업 용어를 최신 흐름까지 확장", practice: ["FAST와 TVOD 관계 설명", "CP 수익 배분 사례"],
  },
  {
    id: "ir3", userId: "dara", companyId: "baemin", role: "Customer Insight 매니저", stage: "2차 임원", date: "2026-12-03", result: "합격",
    items: [
      { question: "왜 우리 회사인가요?", answer: "고객 경험을 데이터로 다루는 문화가 맞다고 생각했습니다.", regret: "회사 고유 사례를 들지 못함", tag: "기업 이해" },
      { question: "가장 의미 있었던 고객 인사이트는?", answer: "결제 VOC 41% 감소 사례", regret: "", tag: "구조화" },
    ],
    improve: "지원 동기에 기업 고유 사례 1개 포함", practice: ["기업별 지원 동기 30초 버전"],
  },
];

export const OFFERS: Offer[] = [
  { id: "o-current", label: "현재 회사", company: "(가상) 스트림온", base: 6100, fixedAllowance: 240, bonus: 400, welfare: 120, signing: 0, stock: "없음", workType: "하이브리드(주 2회 재택)", title: "매니저", hours: "09:00–18:00", probation: "-", startDate: "-", isCurrent: true, unknown: [] },
  { id: "o-daangn", label: "당근 제안", company: "당근", base: 7400, fixedAllowance: 0, bonus: 740, welfare: 300, signing: 0, stock: "스톡옵션 2,000주 (행사가 미정)", workType: "확인 필요", title: "확인 필요", hours: "확인 필요", probation: "3개월 (급여 100%)", startDate: "2027-02-02", unknown: ["직급", "근무 형태", "출퇴근 시간", "스톡옵션 행사가·베스팅"] },
  { id: "o-baemin", label: "배달의민족 제안", company: "배달의민족", base: 7000, fixedAllowance: 120, bonus: 500, welfare: 200, signing: 300, stock: "없음", workType: "하이브리드", title: "매니저", hours: "자율 출퇴근(코어 10–16)", probation: "3개월", startDate: "2027-01-19", unknown: ["성과급 지급 기준"] },
];
