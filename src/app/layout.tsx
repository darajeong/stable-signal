import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { GeistSans } from "geist/font/sans";
import "./globals.css";
import { Providers } from "@/components/layout/providers";

const pretendard = localFont({
  src: "./fonts/PretendardVariable.woff2",
  variable: "--font-pretendard",
  weight: "45 920",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL("https://stable-signal.vercel.app"),
  title: { default: "Stable Signal — 당신의 경험을, 기업이 원하는 언어로", template: "%s · Stable Signal" },
  description: "채용공고 하나로 알아보는 나의 다음 커리어. 공고 변화를 감지하고 근거가 포함된 지원 전략을 준비하는 AI 커리어 매니저.",
  icons: { icon: "/favicon.svg" },
  // 링크를 보낼 때 보이는 그림은 옆의 opengraph-image.png
  openGraph: { type: "website", siteName: "Stable Signal", locale: "ko_KR" },
};

export const viewport: Viewport = { themeColor: [{ media: "(prefers-color-scheme: light)", color: "#F8F9FB" }, { media: "(prefers-color-scheme: dark)", color: "#09090B" }] };

const themeInit = `(function(){try{var s=JSON.parse(localStorage.getItem('ss-ui')||'{}');var t=(s.state&&s.state.theme)||'light';var d=t==='dark'||(t==='system'&&matchMedia('(prefers-color-scheme: dark)').matches);if(d){document.documentElement.classList.add('dark');document.documentElement.style.colorScheme='dark'}}catch(e){}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko" className={`${pretendard.variable} ${GeistSans.variable} h-full antialiased`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInit }} />
      </head>
      <body className="min-h-full">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
