import { UserRound, Compass, Building2, PenLine, Mic, KanbanSquare, BellRing, MoreHorizontal, type LucideIcon } from "lucide-react";

export interface NavChild {
  label: string;
  href: string;
  /** 이 탭이 켜지는 주소. 없으면 href로 시작하는 주소 */
  match?: RegExp;
}
export interface NavItem {
  label: string;
  href: string;
  /** 이 상단 메뉴에 밑줄이 그어지는 주소 */
  match: RegExp;
  children?: NavChild[];
  icon: LucideIcon;
  badgeKey?: "approvals" | "hold";
  /** true면 PC에서 하위 탭 줄 대신 마우스를 올렸을 때 가로 메뉴로 보인다 (더보기) */
  hoverMenu?: boolean;
}

/**
 * 상단 메뉴 8개 (2026-12 개편). 누르면 첫 화면(href)으로 가고, 하위 메뉴는 헤더 아래 탭 줄에 보인다.
 * 홈은 로고, 환경설정은 프로필 메뉴, 데모 시뮬레이터는 '데모 모드' 배지로 들어간다.
 */
export const NAV: { group?: string; items: NavItem[] }[] = [
  {
    items: [
      { label: "MY 커리어", href: "/career/profile", match: /^\/career(\/|$)/, icon: UserRound, children: [
        { label: "내 프로필", href: "/career/profile" },
        // 프로젝트 보관함은 자료 등록의 다음 화면이라 같은 탭에 속한다
        { label: "자료 등록", href: "/career/documents", match: /^\/career\/(documents|projects)(\/|$)/ },
      ] },
      { label: "직무 탐색", href: "/jobs", match: /^\/jobs(\/|$)/, icon: Compass, children: [
        // 공고 하나를 연 화면(직무 체험·적합도 분석)은 공고 검색에서 들어온 것으로 본다
        { label: "공고 검색", href: "/jobs", match: /^\/jobs(\/(?!analyze|recommendations|history)[^/]+\/(preview|match))?\/?$/ },
        { label: "공고 분석", href: "/jobs/analyze" },
        { label: "추천 직무", href: "/jobs/recommendations" },
        { label: "분석 기록", href: "/jobs/history" },
      ] },
      { label: "기업 분석", href: "/companies", match: /^\/companies(\/|$)/, icon: Building2 },
      { label: "지원서 작성", href: "/studio", match: /^\/studio(\/|$)/, icon: PenLine, children: [
        { label: "문서 홈", href: "/studio", match: /^\/studio\/?$/ },
        { label: "경력기술서", href: "/studio/resume" },
        { label: "자기소개서", href: "/studio/cover-letter" },
        { label: "소제목 생성", href: "/studio/headlines" },
        { label: "문서 보관함", href: "/studio/documents" },
      ] },
      { label: "면접 준비", href: "/interview", match: /^\/interview(\/|$)/, icon: Mic, children: [
        { label: "면접 홈", href: "/interview", match: /^\/interview\/?$/ },
        { label: "예상 질문", href: "/interview/questions" },
        { label: "AI 모의 면접", href: "/interview/practice" },
        { label: "면접 복기", href: "/interview/history" },
      ] },
      { label: "지원 관리", href: "/applications", match: /^\/applications(\/|$)/, icon: KanbanSquare, children: [
        { label: "지원 현황", href: "/applications", match: /^\/applications\/?$/ },
        { label: "기업별 작업 공간", href: "/applications/app-dara-lg-tvod", match: /^\/applications\/(?!offers|onboarding)[^/]+/ },
        { label: "처우 협의", href: "/applications/offers" },
        { label: "입사 준비", href: "/applications/onboarding" },
      ] },
      { label: "알림·승인", href: "/inbox", match: /^\/inbox(\/|$)/, icon: BellRing },
      { label: "더보기", href: "/my/values", match: /^\/my(\/|$)/, icon: MoreHorizontal, hoverMenu: true, children: [
        { label: "가치관 탐색", href: "/my/values" },
        { label: "강점과 약점 분석", href: "/my/strengths" },
        { label: "오늘의 면접 운세", href: "/my/fortune" },
      ] },
    ],
  },
];

export const NAV_ITEMS: NavItem[] = NAV.flatMap((s) => s.items);

/** 지금 주소가 속한 상단 메뉴 */
export function navSection(path: string): NavItem | undefined {
  return NAV_ITEMS.find((i) => i.match.test(path));
}

/** 지금 주소에 해당하는 하위 탭 (없으면 undefined) */
export function navChild(path: string, item: NavItem): NavChild | undefined {
  return item.children?.find((c) => (c.match ? c.match.test(path) : path === c.href || path.startsWith(c.href + "/")));
}

export const ROUTE_LABELS: [RegExp, string[]][] = [
  [/^\/dashboard/, ["홈"]],
  [/^\/career\/profile/, ["MY 커리어", "내 프로필"]],
  [/^\/career\/documents/, ["MY 커리어", "자료 등록"]],
  [/^\/career\/projects/, ["MY 커리어", "프로젝트 보관함"]],
  [/^\/career\/notion/, ["MY 커리어", "내 노션 자료"]],
  [/^\/jobs\/analyze/, ["직무 탐색", "공고 분석"]],
  [/^\/jobs\/recommendations/, ["직무 탐색", "추천 직무"]],
  [/^\/jobs\/history/, ["직무 탐색", "분석 기록"]],
  [/^\/jobs\/[^/]+\/preview/, ["직무 탐색", "직무 체험"]],
  [/^\/jobs\/[^/]+\/match/, ["직무 탐색", "적합도 분석"]],
  [/^\/jobs/, ["직무 탐색", "공고 검색"]],
  [/^\/companies\/[^/]+\/finance/, ["기업 분석", "재무 분석"]],
  [/^\/companies\/[^/]+\/disclosures/, ["기업 분석", "공시 분석"]],
  [/^\/companies\/[^/]+\/report/, ["기업 분석", "심층 리포트"]],
  [/^\/companies\/[^/]+/, ["기업 분석", "기업 상세"]],
  [/^\/companies/, ["기업 분석", "기업 탐색"]],
  [/^\/studio\/resume/, ["지원서 작성", "경력기술서"]],
  [/^\/studio\/cover-letter/, ["지원서 작성", "자기소개서"]],
  [/^\/studio\/headlines/, ["지원서 작성", "소제목 생성"]],
  [/^\/studio\/documents/, ["지원서 작성", "문서 보관함"]],
  [/^\/studio/, ["지원서 작성", "문서 홈"]],
  [/^\/interview\/questions/, ["면접 준비", "예상 질문"]],
  [/^\/interview\/practice/, ["면접 준비", "AI 모의 면접"]],
  [/^\/interview\/history/, ["면접 준비", "면접 복기"]],
  [/^\/interview/, ["면접 준비", "면접 홈"]],
  [/^\/applications\/offers/, ["지원 관리", "처우 협의"]],
  [/^\/applications\/onboarding/, ["지원 관리", "입사 준비"]],
  [/^\/applications\/[^/]+/, ["지원 관리", "기업별 작업 공간"]],
  [/^\/applications/, ["지원 관리", "지원 현황"]],
  [/^\/my\/values/, ["더보기", "가치관 탐색"]],
  [/^\/my\/strengths/, ["더보기", "강점과 약점 분석"]],
  [/^\/my\/fortune/, ["더보기", "오늘의 면접 운세"]],
  [/^\/settings/, ["환경설정"]],
  [/^\/inbox/, ["알림·승인"]],
  [/^\/demo/, ["데모", "이벤트 시뮬레이터"]],
];

export const crumbs = (path: string) => ROUTE_LABELS.find(([re]) => re.test(path))?.[1] ?? [];
