import type { CompetencyKey } from "@/types";

/** 역량 사전 — JD 텍스트 분석과 경력 매칭의 공통 기준 */
export const COMPETENCIES: Record<CompetencyKey, { label: string; en: string; patterns: RegExp[] }> = {
  partnership: { label: "제휴·파트너십", en: "Partnership", patterns: [/제휴/, /파트너/, /partnership/i, /공동\s?프로모션/, /얼라이언스/, /alliance/i] },
  data: { label: "데이터 분석", en: "Data Analysis", patterns: [/데이터/, /분석/, /analytics?/i, /지표/, /인사이트/, /통계/] },
  campaign: { label: "캠페인 기획·운영", en: "Campaign", patterns: [/캠페인/, /프로모션/, /campaign/i, /이벤트\s?기획/] },
  platform: { label: "플랫폼 비즈니스", en: "Platform", patterns: [/플랫폼/, /platform/i, /생태계/, /webOS/i, /앱\s?스토어/, /마켓플레이스/] },
  content: { label: "콘텐츠 비즈니스", en: "Content", patterns: [/콘텐츠/, /OTT/i, /TVOD/i, /VOD/i, /미디어/, /IP\b/] },
  strategy: { label: "전략 기획", en: "Strategy", patterns: [/전략/, /strategy/i, /중장기/, /사업\s?계획/, /로드맵/] },
  research: { label: "시장·리서치", en: "Research", patterns: [/시장\s?조사/, /리서치/, /research/i, /경쟁사/, /트렌드/, /벤치마크/] },
  sql: { label: "SQL·데이터 처리", en: "SQL", patterns: [/SQL/i, /Python/i, /파이썬/, /데이터\s?추출/, /BigQuery/i, /전처리/] },
  ai: { label: "AI·LLM 이해", en: "AI", patterns: [/\bAI\b/i, /LLM/i, /생성형/, /머신러닝/, /에이전트/, /인공지능/, /AX\b/i] },
  pm: { label: "프로덕트 매니지먼트", en: "Product", patterns: [/\bPM\b/, /PO\b/, /프로덕트/, /product/i, /백로그/, /우선순위/, /요구사항/] },
  crm: { label: "CRM·리텐션", en: "CRM", patterns: [/CRM/i, /리텐션/, /retention/i, /고객\s?생애/, /LTV/i, /재구매/, /세그먼트/] },
  global: { label: "글로벌·영어", en: "Global", patterns: [/글로벌/, /해외/, /영어/, /global/i, /비즈니스\s?영어/, /현지/] },
  finance: { label: "손익·수익성 관리", en: "P&L", patterns: [/손익/, /P&L/i, /수익성/, /매출\s?관리/, /예산/, /수익\s?배분/, /정산/] },
  communication: { label: "커뮤니케이션·협업", en: "Communication", patterns: [/커뮤니케이션/, /협업/, /유관\s?부서/, /이해관계자/, /조율/] },
  negotiation: { label: "협상·계약", en: "Negotiation", patterns: [/협상/, /계약/, /조건\s?검토/, /딜/, /negotiat/i] },
  b2b: { label: "B2B 영업·사업개발", en: "B2B", patterns: [/B2B/i, /사업개발/, /BD\b/, /영업/, /신규\s?고객/] },
  ux: { label: "UX·사용자 이해", en: "UX", patterns: [/UX/i, /사용자\s?경험/, /사용자\s?여정/, /고객\s?경험/, /VOC/i, /사용성/] },
  visualization: { label: "시각화·대시보드", en: "Visualization", patterns: [/시각화/, /대시보드/, /Tableau/i, /Power\s?BI/i, /Looker/i, /리포트/] },
  performance: { label: "퍼포먼스 마케팅", en: "Performance", patterns: [/ROAS/i, /CTR/i, /CPA/i, /퍼포먼스/, /광고\s?운영/, /전환율/, /그로스/] },
  newbiz: { label: "신사업·수익모델", en: "New Biz", patterns: [/신사업/, /신규\s?사업/, /수익\s?모델/, /사업화/, /BM\b/, /비즈니스\s?모델/] },
  consulting: { label: "컨설팅·문제해결", en: "Consulting", patterns: [/컨설팅/, /가설/, /문제\s?해결/, /프레임워크/, /진단/] },
  leadership: { label: "리더십·프로젝트 관리", en: "Leadership", patterns: [/리딩/, /리더/, /프로젝트\s?관리/, /PMO/i, /주도/] },
};

export const COMPETENCY_KEYS = Object.keys(COMPETENCIES) as CompetencyKey[];

export function extractCompetencies(text: string): { key: CompetencyKey; hits: number }[] {
  const out: { key: CompetencyKey; hits: number }[] = [];
  for (const key of COMPETENCY_KEYS) {
    let hits = 0;
    for (const p of COMPETENCIES[key].patterns) {
      const g = new RegExp(p.source, p.flags.includes("g") ? p.flags : p.flags + "g");
      hits += (text.match(g) || []).length;
    }
    if (hits > 0) out.push({ key, hits });
  }
  return out.sort((a, b) => b.hits - a.hits);
}

export const compLabel = (k: CompetencyKey) => COMPETENCIES[k]?.label ?? k;
