import type { NextConfig } from "next";

// 프로토타입은 클라이언트 상태(localStorage) 중심이므로 Cache Components를 끈다.
const nextConfig: NextConfig = {
  cacheComponents: false,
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
