import type { NextConfig } from "next";

// 프로토타입은 클라이언트 상태(localStorage) 중심이므로 Cache Components를 끈다.
const nextConfig: NextConfig = {
  cacheComponents: false,
  // 알림·발송 통합: 예전 주소는 /inbox의 해당 탭으로 이동 (쿼리 focus·run은 그대로 전달됨)
  async redirects() {
    return [
      { source: "/approvals", destination: "/inbox?tab=approvals", permanent: false },
      { source: "/outbox", destination: "/inbox?tab=approvals", permanent: false },
      { source: "/activity", destination: "/inbox?tab=activity", permanent: false },
      // 2026-12 메뉴 개편: 옮기거나 없앤 화면의 예전 주소
      { source: "/career/personality", destination: "/my/strengths", permanent: false },
      // 공고 화면 하나로: 예전 미리보기·적합도 주소는 공고 분석 화면으로
      { source: "/jobs/:id/preview", destination: "/jobs/:id", permanent: false },
      { source: "/jobs/:id/match", destination: "/jobs/:id?tab=match", permanent: false },
      // MY 커리어 개편: 자료 등록 + 프로젝트 보관함 → 내 경험, 추천 직무는 MY 커리어로
      { source: "/career/documents", destination: "/career/experience", permanent: false },
      { source: "/career/projects", destination: "/career/experience", permanent: false },
      { source: "/jobs/recommendations", destination: "/career/experience?tab=recommend", permanent: false },
      { source: "/career/recommendations", destination: "/career/experience?tab=recommend", permanent: false },
      { source: "/my/compatibility", destination: "/my/values", permanent: false },
      // 소제목 생성은 자기소개서 화면의 패널로 들어갔다
      { source: "/studio/headlines", destination: "/studio/cover-letter?headlines=1", permanent: false },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
