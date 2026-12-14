import type { Company, FinancialStatement, FinancialYear } from "@/types";

/**
 * 주의: 실제 기업명을 사용하지만 모든 수치·공시·채용 정보는 데모용 가상 데이터다.
 * 실제 기업의 재무 성과, 채용 상태, 내부 정보가 아니다.
 */

type Seed = {
  rev2021: number; growth: number[]; gm: number[]; om: number[]; rnd: number; nonOp: number;
  assetMul: number; debtRatio: number[]; capex: number; segGrowthBias: number[];
};

const RAW: (Omit<Company, "segments"> & { segments: { name: string; share: number }[]; seed: Seed })[] = [
  {
    id: "lg", name: "LG전자", nameEn: "LG Electronics", ticker: "066570", market: "KOSPI", industry: "전자·가전",
    founded: 1958, employees: 36200, hq: "서울 영등포구", ceo: "(가상) 대표이사",
    products: ["TV·webOS 플랫폼", "생활가전", "전장(VS)", "B2B 솔루션", "HVAC"],
    customers: ["글로벌 소비자", "TV 제조 파트너(webOS 라이선스)", "완성차 OEM", "콘텐츠 제공사(CP)"],
    segments: [{ name: "H&A(생활가전)", share: 0.38 }, { name: "HE·MS(TV·플랫폼)", share: 0.27 }, { name: "VS(전장)", share: 0.13 }, { name: "BS(B2B)", share: 0.08 }, { name: "기타·이노텍", share: 0.14 }],
    markets: ["북미", "유럽", "한국", "아시아", "중남미"], color: "#A50034",
    summary: "하드웨어 판매 중심에서 webOS 플랫폼·콘텐츠·서비스 수익을 키우는 '라이프스 굿 솔루션' 기업으로 전환 중인 종합 전자 기업(가상 시나리오).",
    businessModel: "TV·가전 하드웨어 판매 + webOS 광고·콘텐츠(FAST, TVOD) 수익 + 타사 TV 대상 webOS 라이선스 + 전장 수주",
    moat: ["전 세계 누적 webOS 기기 기반", "프리미엄 OLED 브랜드", "가전·전장 수직 계열 역량"],
    risks: ["TV 수요 정체와 패널 가격 변동", "플랫폼 경쟁(구글·로쿠·삼성)", "물류·환율 비용"],
    strategy: ["플랫폼 기반 서비스 매출 확대", "B2B·전장 비중 확대", "구독·케어 서비스", "AI 가전"],
    competitors: ["samsung"], competitorNames: ["삼성전자", "Roku(가상 비교)", "TCL(가상 비교)"],
    culture: [{ workStyle: "사업부별 목표 관리, 보고 체계 명확", growth: "직무 순환·사내 교육 체계", stability: "대기업 수준 고용 안정성", env: "여의도·마곡 근무, 일부 하이브리드", reward: "성과급 사업부 실적 연동", verified: false }],
    hiringThemes: [
      { change: "플랫폼(webOS) 서비스 사업 확대", need: "제휴마케팅·CP 파트너십", strategy: "OTT·콘텐츠 제휴 프로젝트를 첫 번째로 배치", source: "사업보고서(가상) II. 사업의 내용 — HE 부문 플랫폼 매출" },
      { change: "데이터 기반 운영 강화", need: "데이터 분석·KPI 관리", strategy: "고객 데이터 분석 프로젝트의 지표 개선 수치 강조", source: "채용공고 v2 필수사항 변경" },
      { change: "콘텐츠 수익성 개선", need: "성과·손익 관리", strategy: "프로모션 비용 대비 매출 개선 경험 강조", source: "분기보고서(가상) 경영진 논의" },
    ],
    swot: { s: ["글로벌 TV 설치 기반", "프리미엄 브랜드"], w: ["하드웨어 의존 매출", "플랫폼 인지도"], o: ["FAST·광고 시장 성장", "타사 TV webOS 라이선스"], t: ["빅테크 OS 경쟁", "중국 업체 가격 공세"] },
    seed: { rev2021: 742000, growth: [0.064, -0.012, 0.031, 0.045], gm: [0.255, 0.236, 0.248, 0.252, 0.258], om: [0.052, 0.048, 0.042, 0.039, 0.043], rnd: 0.041, nonOp: -0.004, assetMul: 0.8, debtRatio: [1.62, 1.55, 1.48, 1.41, 1.36], capex: 0.042, segGrowthBias: [0, 0.02, 0.07, 0.04, -0.03] },
  },
  {
    id: "samsung", name: "삼성전자", nameEn: "Samsung Electronics", ticker: "005930", market: "KOSPI", industry: "반도체",
    founded: 1969, employees: 125000, hq: "경기 수원시", ceo: "(가상) 대표이사",
    products: ["메모리 반도체", "파운드리", "스마트폰", "TV·가전", "디스플레이"],
    customers: ["글로벌 IT 기업", "통신사", "소비자"], segments: [{ name: "DS(반도체)", share: 0.36 }, { name: "MX·네트워크", share: 0.36 }, { name: "VD·DA(영상·가전)", share: 0.2 }, { name: "SDC·하만", share: 0.08 }],
    markets: ["미주", "중국", "유럽", "아시아", "한국"], color: "#1428A0",
    summary: "메모리·파운드리·모바일·가전을 아우르는 글로벌 종합 전자 기업. AI 반도체 수요 대응과 사업 포트폴리오 재편이 주요 과제(가상 시나리오).",
    businessModel: "부품(반도체·디스플레이) B2B 판매 + 완제품(모바일·가전) B2C 판매",
    moat: ["메모리 원가 경쟁력", "수직 계열화", "글로벌 브랜드"], risks: ["메모리 업황 사이클", "파운드리 경쟁", "지정학 리스크"],
    strategy: ["AI 메모리(HBM) 경쟁력", "온디바이스 AI", "신사업 M&A"], competitors: ["skhynix", "lg"], competitorNames: ["SK하이닉스", "LG전자", "Apple(가상 비교)"],
    culture: [{ workStyle: "체계적 프로세스, 글로벌 협업", growth: "사내 MBA·지역전문가", stability: "높음", env: "수원·기흥·서초", reward: "OPI·TAI 성과 연동(가상)", verified: false }],
    hiringThemes: [
      { change: "AI 전환 가속", need: "글로벌 사업 전략", strategy: "시장 분석·사업 계획 수립 경험 강조", source: "사업보고서(가상) 경영 전략" },
      { change: "B2B 솔루션 확대", need: "사업개발", strategy: "파트너십 운영 경험 연결", source: "채용공고(가상)" },
    ],
    swot: { s: ["규모의 경제", "기술 리더십"], w: ["업황 민감도"], o: ["AI 서버 수요"], t: ["경쟁사 추격"] },
    seed: { rev2021: 2796000, growth: [0.081, -0.143, 0.161, 0.052], gm: [0.402, 0.371, 0.302, 0.378, 0.391], om: [0.183, 0.141, 0.025, 0.109, 0.118], rnd: 0.09, nonOp: 0.012, assetMul: 1.5, debtRatio: [0.39, 0.26, 0.25, 0.27, 0.28], capex: 0.18, segGrowthBias: [0.04, -0.01, -0.02, 0.01] },
  },
  {
    id: "naver", name: "네이버", nameEn: "NAVER", ticker: "035420", market: "KOSPI", industry: "IT·플랫폼",
    founded: 1999, employees: 4800, hq: "경기 성남시", ceo: "(가상) 대표이사",
    products: ["검색·광고", "커머스", "핀테크", "콘텐츠(웹툰)", "클라우드·AI(하이퍼클로바X)"],
    customers: ["이용자", "광고주", "스마트스토어 판매자", "기업 고객"], segments: [{ name: "서치플랫폼", share: 0.37 }, { name: "커머스", share: 0.27 }, { name: "핀테크", share: 0.14 }, { name: "콘텐츠", share: 0.16 }, { name: "클라우드", share: 0.06 }],
    markets: ["한국", "일본", "북미"], color: "#03C75A",
    summary: "검색·커머스·핀테크·콘텐츠·클라우드로 구성된 국내 대표 인터넷 플랫폼. 생성형 AI 서비스 고도화가 핵심 전략(가상 시나리오).",
    businessModel: "광고 + 커머스 수수료 + 결제 수수료 + 콘텐츠 유료화 + 클라우드 구독",
    moat: ["국내 검색 점유율", "판매자 생태계", "자체 LLM"], risks: ["글로벌 플랫폼 경쟁", "규제", "AI 인프라 비용"],
    strategy: ["AI 서비스 전면 적용", "커머스 멤버십", "글로벌 웹툰"], competitors: ["kakao", "coupang"], competitorNames: ["카카오", "쿠팡", "Google(가상 비교)"],
    culture: [{ workStyle: "자율·책임 기반, 서비스 조직 단위", growth: "사내 기술 컨퍼런스", stability: "높음", env: "1784 사옥, 커넥티드 워크", reward: "스톡그랜트(가상)", verified: false }],
    hiringThemes: [{ change: "생성형 AI 서비스 확대", need: "AI 서비스 기획", strategy: "AI 에이전트 기획 경험 첫 배치", source: "사업보고서(가상)" }],
    swot: { s: ["검색 지배력", "AI 자체 모델"], w: ["해외 확장성"], o: ["B2B AI"], t: ["규제 강화"] },
    seed: { rev2021: 68176, growth: [0.206, 0.082, 0.112, 0.094], gm: [0.62, 0.6, 0.59, 0.6, 0.61], om: [0.195, 0.159, 0.156, 0.18, 0.186], rnd: 0.24, nonOp: 0.05, assetMul: 5.2, debtRatio: [0.62, 0.6, 0.58, 0.55, 0.52], capex: 0.08, segGrowthBias: [-0.03, 0.03, 0.02, 0.01, 0.06] },
  },
  {
    id: "kakao", name: "카카오", nameEn: "Kakao", ticker: "035720", market: "KOSPI", industry: "IT·플랫폼",
    founded: 1995, employees: 3900, hq: "제주 제주시", ceo: "(가상) 대표이사",
    products: ["카카오톡·톡비즈", "모빌리티", "페이", "엔터테인먼트", "AI"],
    customers: ["이용자", "광고주", "가맹점", "콘텐츠 이용자"], segments: [{ name: "톡비즈", share: 0.26 }, { name: "포털·기타 플랫폼", share: 0.24 }, { name: "콘텐츠(게임·뮤직·스토리)", share: 0.5 }],
    markets: ["한국", "일본", "동남아"], color: "#FFCD00",
    summary: "메신저 기반의 광고·커머스·콘텐츠 플랫폼. 핵심 사업 집중과 AI 서비스 연계로 수익성 회복을 추진(가상 시나리오).",
    businessModel: "톡비즈 광고·선물하기 + 플랫폼 수수료 + 콘텐츠 판매",
    moat: ["국민 메신저 트래픽", "IP 포트폴리오"], risks: ["계열사 거버넌스", "광고 경기"], strategy: ["톡 중심 AI 에이전트", "비핵심 정리"],
    competitors: ["naver"], competitorNames: ["네이버", "라인(가상 비교)"],
    culture: [{ workStyle: "수평적 호칭, 크루 문화", growth: "자율 학습 지원", stability: "중간", env: "판교 아지트", reward: "성과 연동(가상)", verified: false }],
    hiringThemes: [{ change: "광고 효율화", need: "데이터 기반 마케팅", strategy: "퍼포먼스·CRM 성과 강조", source: "채용공고(가상)" }],
    swot: { s: ["트래픽"], w: ["수익성 변동"], o: ["AI 메이트"], t: ["규제"] },
    seed: { rev2021: 61367, growth: [0.162, 0.075, 0.025, 0.041], gm: [0.45, 0.44, 0.43, 0.44, 0.45], om: [0.097, 0.083, 0.061, 0.066, 0.072], rnd: 0.14, nonOp: 0.02, assetMul: 4.1, debtRatio: [0.82, 0.8, 0.77, 0.74, 0.7], capex: 0.06, segGrowthBias: [0.03, 0.01, -0.02] },
  },
  {
    id: "hyundai", name: "현대자동차", nameEn: "Hyundai Motor", ticker: "005380", market: "KOSPI", industry: "모빌리티",
    founded: 1967, employees: 72000, hq: "서울 서초구", ceo: "(가상) 대표이사",
    products: ["승용·SUV", "전기차(아이오닉)", "제네시스", "커넥티드카 서비스", "금융"],
    customers: ["글로벌 소비자", "법인 플릿"], segments: [{ name: "차량", share: 0.78 }, { name: "금융", share: 0.16 }, { name: "기타", share: 0.06 }],
    markets: ["북미", "유럽", "한국", "인도"], color: "#002C5F",
    summary: "전동화·소프트웨어 중심 자동차(SDV)로 전환 중인 완성차 기업(가상 시나리오).",
    businessModel: "완성차 판매 + 할부금융 + 커넥티드 서비스 구독",
    moat: ["글로벌 생산·판매망", "전기차 플랫폼 E-GMP"], risks: ["관세·환율", "EV 수요 둔화"], strategy: ["SDV 전환", "수소 모빌리티"],
    competitors: [], competitorNames: ["Toyota(가상 비교)", "Tesla(가상 비교)"],
    culture: [{ workStyle: "제조 기반 체계적 프로세스", growth: "글로벌 순환", stability: "높음", env: "양재·남양", reward: "성과급(가상)", verified: false }],
    hiringThemes: [{ change: "커넥티드 서비스 확장", need: "서비스 기획·데이터", strategy: "고객 경험 개선 프로젝트 강조", source: "채용공고(가상)" }],
    swot: { s: ["생산 효율"], w: ["SW 역량"], o: ["SDV"], t: ["관세"] },
    seed: { rev2021: 1176106, growth: [0.211, 0.144, 0.077, 0.034], gm: [0.18, 0.192, 0.204, 0.198, 0.195], om: [0.057, 0.069, 0.093, 0.086, 0.081], rnd: 0.03, nonOp: 0.01, assetMul: 2.0, debtRatio: [1.85, 1.8, 1.77, 1.72, 1.7], capex: 0.06, segGrowthBias: [0, 0.03, 0.01] },
  },
  {
    id: "skhynix", name: "SK하이닉스", nameEn: "SK hynix", ticker: "000660", market: "KOSPI", industry: "반도체",
    founded: 1983, employees: 31000, hq: "경기 이천시", ceo: "(가상) 대표이사",
    products: ["DRAM", "HBM", "NAND", "eSSD"], customers: ["AI 서버 기업", "모바일 제조사", "PC 제조사"],
    segments: [{ name: "DRAM", share: 0.68 }, { name: "NAND", share: 0.28 }, { name: "기타", share: 0.04 }], markets: ["미주", "중국", "아시아"], color: "#EA002C",
    summary: "AI 메모리(HBM) 중심으로 성장하는 메모리 반도체 기업(가상 시나리오).",
    businessModel: "메모리 반도체 B2B 판매", moat: ["HBM 기술 선도"], risks: ["업황 사이클", "고객 집중"], strategy: ["HBM 차세대", "AI 솔루션"],
    competitors: ["samsung"], competitorNames: ["삼성전자", "Micron(가상 비교)"],
    culture: [{ workStyle: "기술 중심", growth: "기술 교육", stability: "높음", env: "이천·청주·분당", reward: "PS 연동(가상)", verified: false }],
    hiringThemes: [{ change: "AI 고객 확대", need: "글로벌 사업 전략", strategy: "시장 분석 경험", source: "채용공고(가상)" }],
    swot: { s: ["HBM"], w: ["업황 민감"], o: ["AI 서버"], t: ["경쟁"] },
    seed: { rev2021: 429978, growth: [0.035, -0.267, 1.021, 0.18], gm: [0.42, 0.35, -0.01, 0.48, 0.5], om: [0.288, 0.157, -0.237, 0.35, 0.37], rnd: 0.1, nonOp: -0.01, assetMul: 2.2, debtRatio: [0.47, 0.64, 0.86, 0.6, 0.48], capex: 0.3, segGrowthBias: [0.05, -0.03, 0] },
  },
  {
    id: "cjenm", name: "CJ ENM", nameEn: "CJ ENM", ticker: "035760", market: "KOSDAQ", industry: "미디어·콘텐츠",
    founded: 1994, employees: 3400, hq: "서울 마포구", ceo: "(가상) 대표이사",
    products: ["방송·OTT(티빙)", "영화", "음악", "커머스"], customers: ["시청자", "광고주", "글로벌 OTT"],
    segments: [{ name: "미디어플랫폼", share: 0.3 }, { name: "영화·드라마", share: 0.32 }, { name: "음악", share: 0.12 }, { name: "커머스", share: 0.26 }], markets: ["한국", "북미", "아시아"], color: "#E50012",
    summary: "콘텐츠 제작·유통과 OTT 플랫폼을 운영하는 미디어 기업(가상 시나리오).",
    businessModel: "광고 + 콘텐츠 판매·유통 + OTT 구독 + 커머스", moat: ["K-콘텐츠 IP"], risks: ["제작비 상승", "OTT 경쟁"], strategy: ["글로벌 IP", "OTT 수익화"],
    competitors: [], competitorNames: ["Netflix(가상 비교)", "스튜디오드래곤(가상 비교)"],
    culture: [{ workStyle: "프로젝트 단위", growth: "콘텐츠 현장 경험", stability: "중간", env: "상암", reward: "프로젝트 성과(가상)", verified: false }],
    hiringThemes: [{ change: "OTT 제휴 확대", need: "콘텐츠 제휴", strategy: "콘텐츠 마케팅 경험", source: "채용공고(가상)" }],
    swot: { s: ["IP 제작"], w: ["수익 변동"], o: ["글로벌 유통"], t: ["제작비"] },
    seed: { rev2021: 35524, growth: [0.341, 0.031, 0.028, 0.05], gm: [0.32, 0.27, 0.25, 0.27, 0.28], om: [0.084, 0.031, 0.003, 0.025, 0.04], rnd: 0.005, nonOp: -0.02, assetMul: 2.6, debtRatio: [1.1, 1.3, 1.35, 1.28, 1.2], capex: 0.04, segGrowthBias: [0.03, 0.01, 0.02, -0.04] },
  },
  {
    id: "coupang", name: "쿠팡", nameEn: "Coupang", ticker: "CPNG", market: "NYSE", industry: "이커머스",
    founded: 2010, employees: 80000, hq: "서울 송파구", ceo: "(가상) 대표이사",
    products: ["로켓배송", "와우 멤버십", "쿠팡이츠", "쿠팡플레이"], customers: ["소비자", "판매자"],
    segments: [{ name: "프로덕트 커머스", share: 0.86 }, { name: "성장 사업", share: 0.14 }], markets: ["한국", "대만"], color: "#E52528",
    summary: "물류 인프라 기반의 이커머스 플랫폼. 멤버십 생태계 확장(가상 시나리오).",
    businessModel: "직매입·마켓플레이스 + 멤버십 + 광고", moat: ["자체 물류망"], risks: ["규제", "인건비"], strategy: ["멤버십 번들", "대만 확장"],
    competitors: ["naver"], competitorNames: ["네이버", "알리익스프레스(가상 비교)"],
    culture: [{ workStyle: "데이터·속도 중심", growth: "빠른 책임 확대", stability: "중간", env: "잠실", reward: "RSU(가상)", verified: false }],
    hiringThemes: [{ change: "멤버십 리텐션", need: "CRM 마케팅", strategy: "리텐션 지표 경험", source: "채용공고(가상)" }],
    swot: { s: ["물류"], w: ["저마진"], o: ["광고"], t: ["경쟁"] },
    seed: { rev2021: 222567, growth: [0.12, 0.2, 0.24, 0.18], gm: [0.17, 0.22, 0.26, 0.28, 0.29], om: [-0.07, -0.01, 0.019, 0.02, 0.025], rnd: 0.01, nonOp: 0.0, assetMul: 0.55, debtRatio: [2.2, 2.4, 2.1, 1.9, 1.75], capex: 0.04, segGrowthBias: [0, 0.08] },
  },
  {
    id: "toss", name: "토스", nameEn: "Viva Republica", market: "비상장", industry: "핀테크",
    founded: 2013, employees: 3100, hq: "서울 강남구", ceo: "(가상) 대표이사",
    products: ["간편송금", "토스뱅크", "토스증권", "토스페이먼츠", "광고"], customers: ["이용자", "가맹점", "광고주"],
    segments: [{ name: "플랫폼·광고", share: 0.32 }, { name: "페이먼츠", share: 0.38 }, { name: "증권·기타", share: 0.3 }], markets: ["한국"], color: "#0064FF",
    summary: "금융 슈퍼앱. 사용자 경험 중심의 제품 조직(가상 시나리오).",
    businessModel: "금융 상품 중개 + 결제 수수료 + 광고", moat: ["UX·브랜드", "MAU"], risks: ["금융 규제"], strategy: ["슈퍼앱 확장", "해외"],
    competitors: ["kakao"], competitorNames: ["카카오페이(가상 비교)", "네이버페이(가상 비교)"],
    culture: [{ workStyle: "사일로(Silo) 단위 자율", growth: "높은 권한 위임", stability: "중간", env: "역삼", reward: "높은 처우(공개 자료 확인 필요)", verified: false }],
    hiringThemes: [{ change: "신규 금융 상품", need: "Product Manager", strategy: "가설·실험 경험 강조", source: "채용공고(가상)" }],
    swot: { s: ["UX"], w: ["수익성"], o: ["해외"], t: ["규제"] },
    seed: { rev2021: 7808, growth: [0.48, 0.38, 0.29, 0.25], gm: [0.5, 0.52, 0.55, 0.56, 0.57], om: [-0.22, -0.18, -0.04, 0.02, 0.05], rnd: 0.12, nonOp: 0.0, assetMul: 2.8, debtRatio: [3.1, 3.4, 3.2, 3.0, 2.8], capex: 0.03, segGrowthBias: [0.02, 0, 0.04] },
  },
  {
    id: "daangn", name: "당근", nameEn: "Daangn", market: "비상장", industry: "로컬·커뮤니티",
    founded: 2015, employees: 600, hq: "서울 서초구", ceo: "(가상) 대표이사",
    products: ["중고거래", "동네생활", "당근페이", "지역 광고", "알바"], customers: ["이웃 이용자", "동네 가게", "광고주"],
    segments: [{ name: "광고", share: 0.86 }, { name: "페이·기타", share: 0.14 }], markets: ["한국", "캐나다·영국·일본"], color: "#FF6F0F",
    summary: "하이퍼로컬 커뮤니티 플랫폼. 지역 광고 기반 수익화(가상 시나리오).",
    businessModel: "로컬 광고 + 페이", moat: ["지역 네트워크 효과"], risks: ["광고 의존"], strategy: ["로컬 커머스", "글로벌"],
    competitors: [], competitorNames: ["번개장터(가상 비교)"],
    culture: [{ workStyle: "자율 팀, 문서 문화", growth: "넓은 오너십", stability: "중간", env: "서초", reward: "스톡옵션(확인 필요)", verified: false }],
    hiringThemes: [{ change: "로컬 광고 확대", need: "B2B 사업개발", strategy: "소상공인 파트너십 경험", source: "채용공고(가상)" }],
    swot: { s: ["MAU"], w: ["BM 단일"], o: ["로컬 커머스"], t: ["경쟁"] },
    seed: { rev2021: 257, growth: [1.0, 0.94, 0.45, 0.3], gm: [0.8, 0.82, 0.83, 0.84, 0.85], om: [-1.37, -0.5, 0.0, 0.05, 0.09], rnd: 0.3, nonOp: 0.05, assetMul: 6, debtRatio: [0.2, 0.22, 0.25, 0.23, 0.2], capex: 0.02, segGrowthBias: [0, 0.05] },
  },
  {
    id: "musinsa", name: "무신사", nameEn: "MUSINSA", market: "비상장", industry: "패션·리테일",
    founded: 2001, employees: 1700, hq: "서울 성동구", ceo: "(가상) 대표이사",
    products: ["온라인 편집숍", "29CM", "무신사 스탠다드", "오프라인 스토어"], customers: ["MZ 소비자", "입점 브랜드"],
    segments: [{ name: "플랫폼 수수료", share: 0.46 }, { name: "PB·직매입", share: 0.42 }, { name: "기타", share: 0.12 }], markets: ["한국", "일본"], color: "#000000",
    summary: "패션 버티컬 플랫폼. 오프라인·글로벌 확장(가상 시나리오).",
    businessModel: "입점 수수료 + PB 판매", moat: ["브랜드 큐레이션"], risks: ["재고"], strategy: ["글로벌", "오프라인"],
    competitors: ["coupang"], competitorNames: ["W컨셉(가상 비교)", "에이블리(가상 비교)"],
    culture: [{ workStyle: "빠른 실행", growth: "브랜드 협업 경험", stability: "중간", env: "성수", reward: "확인 필요", verified: false }],
    hiringThemes: [{ change: "글로벌 진출", need: "글로벌 마케팅", strategy: "해외 캠페인 경험", source: "채용공고(가상)" }],
    swot: { s: ["MZ 충성도"], w: ["카테고리 집중"], o: ["일본"], t: ["경쟁"] },
    seed: { rev2021: 4667, growth: [0.517, 0.42, 0.21, 0.16], gm: [0.45, 0.44, 0.46, 0.47, 0.48], om: [0.116, 0.0, 0.08, 0.1, 0.11], rnd: 0.03, nonOp: 0.0, assetMul: 2.1, debtRatio: [0.9, 1.1, 1.0, 0.92, 0.85], capex: 0.05, segGrowthBias: [0, 0.04, 0] },
  },
  {
    id: "baemin", name: "배달의민족", nameEn: "Woowa Brothers", market: "비상장", industry: "푸드테크",
    founded: 2010, employees: 2500, hq: "서울 송파구", ceo: "(가상) 대표이사",
    products: ["배달 앱", "배민1", "B마트", "배민상회"], customers: ["이용자", "외식업주", "라이더"],
    segments: [{ name: "광고·중개", share: 0.52 }, { name: "배달 서비스", share: 0.36 }, { name: "커머스", share: 0.12 }], markets: ["한국"], color: "#2AC1BC",
    summary: "음식 배달 플랫폼과 퀵커머스(가상 시나리오).",
    businessModel: "중개 수수료 + 광고 + 배달비", moat: ["점유율", "브랜드"], risks: ["수수료 규제"], strategy: ["퀵커머스", "AI 추천"],
    competitors: ["coupang"], competitorNames: ["쿠팡이츠(가상 비교)", "요기요(가상 비교)"],
    culture: [{ workStyle: "송파구에서 일 잘하는 방법(공개 문화 문서)", growth: "기술 블로그 문화", stability: "중간", env: "송파", reward: "확인 필요", verified: false }],
    hiringThemes: [{ change: "고객 경험 고도화", need: "Customer Insight", strategy: "VOC 분석 경험", source: "채용공고(가상)" }],
    swot: { s: ["점유율"], w: ["규제"], o: ["퀵커머스"], t: ["쿠팡이츠"] },
    seed: { rev2021: 20113, growth: [0.47, 0.15, 0.1, 0.08], gm: [0.3, 0.32, 0.36, 0.38, 0.39], om: [-0.038, 0.12, 0.18, 0.17, 0.16], rnd: 0.06, nonOp: 0.01, assetMul: 0.9, debtRatio: [1.6, 1.3, 1.0, 0.9, 0.85], capex: 0.03, segGrowthBias: [0, 0.02, 0.05] },
  },
];

function buildYears(seedCo: (typeof RAW)[number]): FinancialYear[] {
  const s = seedCo.seed;
  const years: FinancialYear[] = [];
  let revenue = s.rev2021;
  let shares = seedCo.segments.map((x) => x.share);
  for (let i = 0; i < 5; i++) {
    const year = 2021 + i;
    if (i > 0) {
      revenue = Math.round(revenue * (1 + s.growth[i - 1]));
      shares = shares.map((sh, idx) => sh * (1 + (s.segGrowthBias[idx] ?? 0)));
      const tot = shares.reduce((a, b) => a + b, 0);
      shares = shares.map((sh) => sh / tot);
    }
    revenue = Math.round(revenue);
    const cogs = Math.round(revenue * (1 - s.gm[i]));
    const grossProfit = revenue - cogs;
    const operatingIncome = Math.round(revenue * s.om[i]);
    const sga = grossProfit - operatingIncome;
    const rnd = Math.min(Math.round(revenue * s.rnd), Math.max(0, Math.round(sga * 0.6)));
    const nonOperating = Math.round(revenue * s.nonOp);
    const pretaxIncome = operatingIncome + nonOperating;
    const tax = pretaxIncome > 0 ? Math.round(pretaxIncome * 0.22) : 0;
    const netIncome = pretaxIncome - tax;
    const totalAssets = Math.round(revenue * s.assetMul * (1 + i * 0.03));
    const dr = s.debtRatio[i];
    const totalLiabilities = Math.round((totalAssets * dr) / (1 + dr));
    const equity = totalAssets - totalLiabilities;
    const currentAssets = Math.round(totalAssets * 0.44);
    const cash = Math.round(currentAssets * 0.34);
    const currentLiabilities = Math.round(totalLiabilities * 0.58);
    const capex = Math.round(revenue * s.capex);
    const cfo = Math.round(netIncome + revenue * 0.045);
    const cfi = -(capex + Math.round(revenue * 0.008));
    const cff = Math.round(-(cfo + cfi) * 0.45);
    const segs = seedCo.segments.map((sg, idx) => ({ name: sg.name, revenue: Math.round(revenue * shares[idx]) }));
    const diff = revenue - segs.reduce((a, b) => a + b.revenue, 0);
    segs[segs.length - 1].revenue += diff;
    years.push({ year, revenue, cogs, grossProfit, sga, rnd, operatingIncome, nonOperating, pretaxIncome, tax, netIncome, totalAssets, currentAssets, cash, totalLiabilities, currentLiabilities, equity, cfo, cfi, cff, capex, segments: segs });
  }
  return years;
}

export const COMPANIES: Company[] = RAW.map((c) => {
  const { seed, ...rest } = c;
  void seed;
  return rest;
});

export const FINANCIALS: Record<string, FinancialStatement> = Object.fromEntries(
  RAW.map((c) => [c.id, { companyId: c.id, basis: "연결", currency: "KRW", unit: "억원", fiscalMonth: 12, asOf: "2025-12-31", restated: c.id === "cjenm", years: buildYears(c) } satisfies FinancialStatement]),
);

/** 별도 재무제표: 연결의 일정 비율로 축소 (합계 일관성 유지) */
export function toSeparate(fs: FinancialStatement): FinancialStatement {
  const k = 0.62;
  return {
    ...fs,
    basis: "별도",
    years: fs.years.map((y) => {
      const revenue = Math.round(y.revenue * k);
      const cogs = Math.round(y.cogs * k);
      const grossProfit = revenue - cogs;
      const operatingIncome = Math.round(y.operatingIncome * k * 0.9);
      const sga = grossProfit - operatingIncome;
      const rnd = Math.min(Math.round(y.rnd * k), Math.max(0, sga));
      const nonOperating = Math.round(y.nonOperating * k);
      const pretaxIncome = operatingIncome + nonOperating;
      const tax = pretaxIncome > 0 ? Math.round(pretaxIncome * 0.22) : 0;
      const netIncome = pretaxIncome - tax;
      const totalAssets = Math.round(y.totalAssets * 0.7);
      const totalLiabilities = Math.round(y.totalLiabilities * 0.66);
      const equity = totalAssets - totalLiabilities;
      const segs = y.segments.map((s) => ({ name: s.name, revenue: Math.round(s.revenue * k) }));
      segs[segs.length - 1].revenue += revenue - segs.reduce((a, b) => a + b.revenue, 0);
      const capex = Math.round(y.capex * k);
      const cfo = Math.round(netIncome + revenue * 0.045);
      const cfi = -(capex + Math.round(revenue * 0.008));
      return { ...y, revenue, cogs, grossProfit, operatingIncome, sga, rnd, nonOperating, pretaxIncome, tax, netIncome, totalAssets, totalLiabilities, equity, currentAssets: Math.round(totalAssets * 0.44), cash: Math.round(totalAssets * 0.15), currentLiabilities: Math.round(totalLiabilities * 0.58), capex, cfo, cfi, cff: Math.round(-(cfo + cfi) * 0.45), segments: segs };
    }),
  };
}

export const QUARTER_WEIGHTS = [0.235, 0.248, 0.244, 0.273];
export function splitQuarter(v: number) {
  const q = QUARTER_WEIGHTS.map((w) => Math.round(v * w));
  q[3] = v - q[0] - q[1] - q[2];
  return q;
}

export function ratios(y: FinancialYear, prev?: FinancialYear) {
  return {
    opMargin: (y.operatingIncome / y.revenue) * 100,
    netMargin: (y.netIncome / y.revenue) * 100,
    grossMargin: (y.grossProfit / y.revenue) * 100,
    growth: prev ? ((y.revenue - prev.revenue) / prev.revenue) * 100 : 0,
    debtRatio: (y.totalLiabilities / y.equity) * 100,
    roe: (y.netIncome / y.equity) * 100,
    roa: (y.netIncome / y.totalAssets) * 100,
    currentRatio: (y.currentAssets / y.currentLiabilities) * 100,
    rndRatio: (y.rnd / y.revenue) * 100,
    fcf: y.cfo - y.capex,
  };
}
