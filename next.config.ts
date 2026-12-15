import type { NextConfig } from "next";

// 프로토타입은 클라이언트 상태(localStorage) 중심이므로 Cache Components를 끈다.
const nextConfig: NextConfig = {
  cacheComponents: false,
  // 알림·발송 통합: 예전 주소는 /inbox의 해당 탭으로 이동 (쿼리 focus·run은 그대로 전달됨)
  async redirects() {
    return [
      { source: "/approvals", destination: "/inbox?tab=approvals", permanent: false },
      { source: "/outbox", destination: "/inbox?tab=outbox", permanent: false },
      { source: "/activity", destination: "/inbox?tab=activity", permanent: false },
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
