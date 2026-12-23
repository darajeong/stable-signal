import { pageTitle } from "@/lib/page-title";

export const metadata = pageTitle("내 프로필");

export default function Layout({ children }: { children: React.ReactNode }) { return children; }
