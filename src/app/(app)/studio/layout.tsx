import { pageTitle } from "@/lib/page-title";

export const metadata = pageTitle("문서 홈");

export default function Layout({ children }: { children: React.ReactNode }) { return children; }
