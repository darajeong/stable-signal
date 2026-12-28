import { existsSync, readFileSync } from "node:fs";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { TOUR } from "@/components/tour/feature-tour";
import { PICTURES, TOUR_COMPANY, type PictureName } from "@/components/tour/pictures";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => {} }), usePathname: () => "/dashboard", useSearchParams: () => new URLSearchParams() }));

// 예시 사용자 정다라로 둘러보는 중
vi.mock("@/stores/data", async (load) => {
  const real = await load<typeof import("@/stores/data")>(), { USERS } = await import("@/mocks/users");
  real.ensureSeed();
  const { byUser, currentUserId } = real.useData.getState(), d = byUser[currentUserId], user = USERS.find((x) => x.id === currentUserId)!, me = { user, d, data: d, userId: currentUserId, mine: false };
  return { ...real, useUserData: () => me, useMe: () => me };
});

const names = Object.keys(PICTURES) as PictureName[];
const text = (html: string) => html.replaceAll("&#x27;", "'").replaceAll("&quot;", '"').replaceAll("&amp;", "&").replaceAll("&lt;", "<").replaceAll("&gt;", ">");
const draw = (name: PictureName) => text(renderToStaticMarkup(createElement(QueryClientProvider, { client: new QueryClient() }, createElement(PICTURES[name].View))));
const drawn = Object.fromEntries(names.map((n) => [n, draw(n)])) as Record<PictureName, string>;

/** 그림에 옮겨 적은 글과, 그 글이 있는 실제 화면 */
const COPIED: [PictureName, string, string[]][] = [
  ["alerts", "src/components/settings/alert-settings.tsx", ["저절로 오는 알림", "슬랙으로 받기"]],
  ["alerts", "src/app/(app)/settings/page.tsx", ["연동"]],
  ["alerts", "src/components/settings/connections.tsx", ["내 슬랙 연결", "메일에서 고른 공고, 저절로 오는 알림, 예약한 알림을 내 슬랙으로 받아요."]],
  ["alerts", "src/components/settings/mail-reading.tsx", ["채용 사이트 소식", "채용 사이트가 보낸 메일을 찾아, 메일 속 공고를 모두 홈에 보여 줘요. 마감이 가깝거나 바뀐 공고도 알려 줘요.", "켜면 구글 동의 화면이 열려요. 거기서 메일 읽기에 체크해 주세요."]],
  ["materials", "src/components/career/materials.tsx", ["경력기술서·이력서·포트폴리오를 끌어 놓거나 클릭하세요", "PDF·Word(.docx)·TXT·MD를 여러 개 한꺼번에 올려도 돼요. 한글(HWP) 파일과 포트폴리오 사이트는 PDF로 저장해서 올려 주세요.", "노션 페이지 링크", "https://github.com/내아이디", "공개 저장소의 코드, 문서, 내가 올린 작업 기록을 읽어요.", "자료를 넣으면 바로 분석해요", "프로젝트만 골라 기간·핵심성과·담당 역할·기술로 정리하고, 아래 ‘내 프로젝트’에 저절로 만들어요."]],
  ["jobs", "src/components/jobs/real-jobs.tsx", ["연봉, 학력, 마감일은 회사가 거의 적지 않아서 필터에 없어요. 원문 보기에서 확인해 주세요."]],
  ["company", "src/app/(app)/companies/page.tsx", ["회사 이름으로 찾기 (예: CJ올리브영, 직방)"]],
  ["resume", "src/app/(app)/studio/resume/write/page.tsx", ["경력기술서", "내 경험에 넣은 자료로 써요. 글을 누르면 바로 고칠 수 있고, 다른 곳을 누르면 저장돼요.", "내보내기"]],
  ["resume", "src/components/studio/sheet-outline.tsx", ["적은 그대로"]],
  ["resume", "src/components/studio/sheet-paper.tsx", ["1. 기간", "2. 핵심성과"]],
  ["interview", "src/app/(app)/interview/practice/page.tsx", ["면접관", "난이도", "질문 개수", "면접 시작", "20년 차 팀장", "꼬리 질문", "AI 피드백", "답변을 입력하세요. 결론 → 근거(수치) → 배운 점 순서를 추천해요.", "마이크 입력", "일시정지", "답변 종료", "답변 제출"]],
  ["applications", "src/app/(app)/applications/prepare/page.tsx", ["공고별 지원 준비", "지원서를 쓰고 있는 공고와, 시그가 메일에서 고른 공고를 모았어요."]],
];

describe("기능 안내", () => {
  it("장마다 그 화면으로 가는 주소가 있고, 주소의 화면이 실제로 있다", () => {
    for (const step of TOUR) expect(existsSync(`src/app/(app)${step.href.split("#")[0]}/page.tsx`), step.href).toBe(true);
  });

  it("설명의 번호마다 그림에 점선을 두를 자리가 있다", () => {
    for (const step of TOUR) expect(PICTURES[step.picture].marks, step.picture).toHaveLength(step.how.length);
    for (const name of names) for (const key of PICTURES[name].marks.flat(2)) {
      const found = [`data-mark="${key}"`, `aria-label="${key}"`].some((x) => drawn[name].includes(x)) || [...drawn[name].matchAll(/<(button|a)\b[^>]*>(.*?)<\/\1>/g)].some((x) => x[2].replace(/<[^>]+>/g, "").trim() === key);
      expect(found, `${name}: ${key}`).toBe(true);
    }
  });

  it("그림에 옮겨 적은 글이 실제 화면의 글과 같다", () => {
    for (const [name, file, lines] of COPIED) {
      const source = readFileSync(file, "utf8");
      for (const line of lines) {
        expect(drawn[name], `그림 ${name}: ${line}`).toContain(line);
        expect(source, `${file}: ${line}`).toContain(line);
      }
    }
  });

  it("강점과 약점은 DART에서 받아 둔 글 그대로다", () => {
    const dart = readFileSync(`src/data/dart/${TOUR_COMPANY.id}.json`, "utf8");
    for (const x of [TOUR_COMPANY.strength, TOUR_COMPANY.weakness]) for (const line of [x.text, x.quote]) expect(dart).toContain(line);
  });

  it("사용자 메뉴에는 화면 설정, 기능 안내, 로그인만 있다", () => {
    expect(drawn.menu).toContain("기능 안내");
    for (const gone of ["데모 사용자 전환", "내 프로필", "데모 데이터 초기화", "게스트 체험 종료"]) expect(drawn.menu).not.toContain(gone);
  });
});
