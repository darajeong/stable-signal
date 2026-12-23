import { pageTitle } from "@/lib/page-title";

export const metadata = pageTitle("문서 보관함");

export default function Layout({ children }: { children: React.ReactNode }) { return children; }
