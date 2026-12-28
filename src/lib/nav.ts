import { UserRound, Compass, Building2, PenLine, Mic, KanbanSquare, Radar, MoreHorizontal, type LucideIcon } from "lucide-react";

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
 * 홈은 로고, 환경설정은 프로필 메뉴로 들어간다. 시그 데모(/demo)는 메뉴에서 뺐고(12/28 다라) README의 주소로만 열린다.
 * 시그 레이더(지원 관리와 더보기 사이): 묻지 않아도 알아차리고 준비한 일을 승인받는 곳이라 이 서비스의 핵심이다. 승인 대기 수를 같이 보여 준다.
 */
export const NAV: { group?: string; items: NavItem[] }[] = [
  {
    items: [
      { label: "MY 커리어", href: "/career/profile", match: /^\/career(\/|$)/, icon: UserRound, children: [
        // 내 프로필이 맨 앞: 나에 대한 정보(자료에서 채움) + 희망 조건(공고 알림 조건)
        { label: "내 프로필", href: "/career/profile" },
        // 내 경험 = 자료 올리기·올린 자료(사용 켜기/끄기) + 그 아래 내 프로젝트
        { label: "내 경험", href: "/career/experience", match: /^\/career\/(experience|notion)(\/|$)/ },
      ] },
      { label: "직무 탐색", href: "/jobs", match: /^\/jobs(?!\/mail(\/|$))(\/|$)/, icon: Compass, children: [
        // 공고 하나를 연 화면(/jobs/공고id)도 공고 검색에 속한다
        { label: "공고 검색", href: "/jobs", match: /^\/jobs(\/(?!analyze|history|mail)[^/]+)?\/?$/ },
        { label: "공고 직접 분석", href: "/jobs/analyze" },
        { label: "관심 공고", href: "/jobs/history" },
      ] },
      { label: "기업 분석", href: "/companies", match: /^\/companies(\/|$)/, icon: Building2 },
      { label: "지원서 작성", href: "/studio", match: /^\/studio(\/|$)/, icon: PenLine, children: [
        { label: "문서 홈", href: "/studio", match: /^\/studio\/?$/ },
        { label: "경력기술서", href: "/studio/resume/write", match: /^\/studio\/resume(\/|$)/ },
        { label: "자기소개서", href: "/studio/cover-letter" },
        { label: "문서 보관함", href: "/studio/documents" },
      ] },
      { label: "면접 준비", href: "/interview", match: /^\/interview(\/|$)/, icon: Mic, children: [
        { label: "면접 홈", href: "/interview", match: /^\/interview\/?$/ },
        { label: "예상 질문", href: "/interview/questions" },
        { label: "AI 모의 면접", href: "/interview/practice" },
        { label: "면접 복기", href: "/interview/history" },
      ] },
      { label: "지원 관리", href: "/applications", match: /^\/(applications|jobs\/mail)(\/|$)/, icon: KanbanSquare, children: [
        { label: "지원 현황", href: "/applications", match: /^\/applications\/?$/ },
        // 시그가 고른 공고와 쓰고 있는 공고의 목록. 슬랙 단추가 여는 공고 하나의 화면(/jobs/mail?pick=)도 여기에 속한다
        { label: "공고별 지원 준비", href: "/applications/prepare", match: /^\/(applications\/(?!offers|onboarding)[^/]+|jobs\/mail(\/|$))/ },
        { label: "처우 협의", href: "/applications/offers" },
        { label: "입사 준비", href: "/applications/onboarding" },
      ] },
      { label: "시그 레이더", href: "/inbox", match: /^\/(inbox|demo)(\/|$)/, icon: Radar, badgeKey: "approvals" },
      { label: "더보기", href: "/my/values", match: /^\/my(\/|$)/, icon: MoreHorizontal, hoverMenu: true, children: [
        { label: "강점과 약점 분석", href: "/my/strengths" },
        { label: "가치관 탐색", href: "/my/values" },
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
  [/^\/career\/experience/, ["MY 커리어", "내 경험"]],
  [/^\/career\/notion/, ["MY 커리어", "내 노션 자료"]],
  [/^\/jobs\/analyze/, ["직무 탐색", "공고 직접 분석"]],
  [/^\/jobs\/history/, ["직무 탐색", "관심 공고"]],
  [/^\/jobs\/mail/, ["지원 관리", "공고별 지원 준비"]],
  [/^\/jobs/, ["직무 탐색", "공고 검색"]],
  [/^\/companies\/[^/]+\/finance/, ["기업 분석", "재무 분석"]],
  [/^\/companies\/[^/]+\/disclosures/, ["기업 분석", "공시 분석"]],
  [/^\/companies\/[^/]+\/report/, ["기업 분석", "심층 리포트"]],
  [/^\/companies\/[^/]+/, ["기업 분석", "기업 상세"]],
  [/^\/companies/, ["기업 분석", "기업 검색"]],
  [/^\/studio\/resume/, ["지원서 작성", "경력기술서"]],
  [/^\/studio\/cover-letter/, ["지원서 작성", "자기소개서"]],
  [/^\/studio\/documents/, ["지원서 작성", "문서 보관함"]],
  [/^\/studio/, ["지원서 작성", "문서 홈"]],
  [/^\/interview\/questions/, ["면접 준비", "예상 질문"]],
  [/^\/interview\/practice/, ["면접 준비", "AI 모의 면접"]],
  [/^\/interview\/history/, ["면접 준비", "면접 복기"]],
  [/^\/interview/, ["면접 준비", "면접 홈"]],
  [/^\/applications\/offers/, ["지원 관리", "처우 협의"]],
  [/^\/applications\/onboarding/, ["지원 관리", "입사 준비"]],
  [/^\/applications\/[^/]+/, ["지원 관리", "공고별 지원 준비"]],
  [/^\/applications/, ["지원 관리", "지원 현황"]],
  [/^\/my\/company-fit/, ["더보기", "기업 궁합"]],
  [/^\/my\/values/, ["더보기", "가치관 탐색"]],
  [/^\/my\/strengths/, ["더보기", "강점과 약점 분석"]],
  [/^\/my\/fortune/, ["더보기", "오늘의 면접 운세"]],
  [/^\/settings/, ["환경설정"]],
  [/^\/inbox/, ["시그 레이더", "받은 알림"]],
  [/^\/demo/, ["시그 레이더", "시그 데모"]],
];

export const crumbs = (path: string) => ROUTE_LABELS.find(([re]) => re.test(path))?.[1] ?? [];
