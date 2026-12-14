import {
  Home, UserRound, Compass, Building2, PenLine, Mic, KanbanSquare, Sparkles, Activity, Settings, FlaskConical, CreditCard, type LucideIcon,
} from "lucide-react";

export interface NavItem { label: string; href: string; children?: { label: string; href: string }[]; icon: LucideIcon; badgeKey?: "approvals" | "hold" }

export const NAV: { group?: string; items: NavItem[] }[] = [
  { items: [{ label: "홈", href: "/dashboard", icon: Home }] },
  {
    group: "커리어",
    items: [
      { label: "MY 커리어", href: "/career/profile", icon: UserRound, children: [
        { label: "내 프로필", href: "/career/profile" }, { label: "자료 등록", href: "/career/documents" }, { label: "프로젝트 보관함", href: "/career/projects" }, { label: "강점과 약점", href: "/career/personality" }, { label: "추천 직무", href: "/career/recommendations" },
      ] },
      { label: "직무 탐색", href: "/jobs", icon: Compass, children: [
        { label: "공고 검색", href: "/jobs" }, { label: "공고 분석", href: "/jobs/analyze" }, { label: "직무 체험", href: "/jobs/lg-tvod/preview" }, { label: "적합도 분석", href: "/jobs/lg-tvod/match" },
      ] },
      { label: "기업 분석", href: "/companies", icon: Building2, children: [
        { label: "기업 탐색", href: "/companies" }, { label: "기업 상세", href: "/companies/lg" }, { label: "재무 분석", href: "/companies/lg/finance" }, { label: "공시 분석", href: "/companies/lg/disclosures" }, { label: "심층 리포트", href: "/companies/lg/report" },
      ] },
    ],
  },
  {
    group: "지원",
    items: [
      { label: "지원서 스튜디오", href: "/studio", icon: PenLine, children: [
        { label: "문서 홈", href: "/studio" }, { label: "경력기술서", href: "/studio/resume" }, { label: "자기소개서", href: "/studio/cover-letter" }, { label: "소제목 생성", href: "/studio/headlines" }, { label: "문서 보관함", href: "/studio/documents" },
      ] },
      { label: "면접 준비", href: "/interview", icon: Mic, children: [
        { label: "면접 홈", href: "/interview" }, { label: "예상 질문", href: "/interview/questions" }, { label: "AI 모의 면접", href: "/interview/practice" }, { label: "면접 복기", href: "/interview/history" },
      ] },
      { label: "지원 관리", href: "/applications", icon: KanbanSquare, children: [
        { label: "지원 현황", href: "/applications" }, { label: "기업별 작업 공간", href: "/applications/app-dara-lg-tvod" }, { label: "처우 협의", href: "/applications/offers" }, { label: "입사 준비", href: "/applications/onboarding" },
      ] },
    ],
  },
  {
    group: "AI 활동",
    items: [
      { label: "승인 요청", href: "/approvals", icon: Sparkles, badgeKey: "approvals" },
      { label: "처리 기록", href: "/activity", icon: Activity, children: [{ label: "처리 기록", href: "/activity" }, { label: "모의 발송함", href: "/outbox" }] },
    ],
  },
  {
    group: "MY",
    items: [
      { label: "MY & 설정", href: "/my/values", icon: Settings, children: [
        { label: "가치관 탐색", href: "/my/values" }, { label: "오늘의 면접 운세", href: "/my/fortune" }, { label: "기업 궁합", href: "/my/compatibility" }, { label: "환경설정", href: "/settings" },
      ] },
      { label: "요금제", href: "/pricing", icon: CreditCard },
      { label: "데모 시뮬레이터", href: "/demo", icon: FlaskConical },
    ],
  },
];

export const ROUTE_LABELS: [RegExp, string[]][] = [
  [/^\/dashboard/, ["홈"]],
  [/^\/career\/profile/, ["MY 커리어", "내 프로필"]],
  [/^\/career\/documents/, ["MY 커리어", "자료 등록"]],
  [/^\/career\/projects/, ["MY 커리어", "프로젝트 보관함"]],
  [/^\/career\/personality/, ["MY 커리어", "강점과 약점"]],
  [/^\/career\/recommendations/, ["MY 커리어", "추천 직무"]],
  [/^\/jobs\/analyze/, ["직무 탐색", "공고 분석"]],
  [/^\/jobs\/[^/]+\/preview/, ["직무 탐색", "직무 체험"]],
  [/^\/jobs\/[^/]+\/match/, ["직무 탐색", "적합도 분석"]],
  [/^\/jobs/, ["직무 탐색", "공고 검색"]],
  [/^\/companies\/[^/]+\/finance/, ["기업 분석", "재무 분석"]],
  [/^\/companies\/[^/]+\/disclosures/, ["기업 분석", "공시 분석"]],
  [/^\/companies\/[^/]+\/report/, ["기업 분석", "심층 리포트"]],
  [/^\/companies\/[^/]+/, ["기업 분석", "기업 상세"]],
  [/^\/companies/, ["기업 분석", "기업 탐색"]],
  [/^\/studio\/resume/, ["지원서 스튜디오", "경력기술서"]],
  [/^\/studio\/cover-letter/, ["지원서 스튜디오", "자기소개서"]],
  [/^\/studio\/headlines/, ["지원서 스튜디오", "소제목 생성"]],
  [/^\/studio\/documents/, ["지원서 스튜디오", "문서 보관함"]],
  [/^\/studio/, ["지원서 스튜디오", "문서 홈"]],
  [/^\/interview\/questions/, ["면접 준비", "예상 질문"]],
  [/^\/interview\/practice/, ["면접 준비", "AI 모의 면접"]],
  [/^\/interview\/history/, ["면접 준비", "면접 복기"]],
  [/^\/interview/, ["면접 준비", "면접 홈"]],
  [/^\/applications\/offers/, ["지원 관리", "처우 협의"]],
  [/^\/applications\/onboarding/, ["지원 관리", "입사 준비"]],
  [/^\/applications\/[^/]+/, ["지원 관리", "기업별 작업 공간"]],
  [/^\/applications/, ["지원 관리", "지원 현황"]],
  [/^\/my\/values/, ["MY & 설정", "가치관 탐색"]],
  [/^\/my\/fortune/, ["MY & 설정", "오늘의 면접 운세"]],
  [/^\/my\/compatibility/, ["MY & 설정", "기업 궁합"]],
  [/^\/settings/, ["MY & 설정", "환경설정"]],
  [/^\/activity/, ["AI 활동", "처리 기록"]],
  [/^\/approvals/, ["AI 활동", "승인 요청"]],
  [/^\/outbox/, ["AI 활동", "모의 발송함"]],
  [/^\/demo/, ["데모", "이벤트 시뮬레이터"]],
];

export const crumbs = (path: string) => ROUTE_LABELS.find(([re]) => re.test(path))?.[1] ?? [];
