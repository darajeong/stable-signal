import { pageTitle } from "@/lib/page-title";

export const metadata = pageTitle("내 노션 자료");

export default function Layout({ children }: { children: React.ReactNode }) { return children; }
