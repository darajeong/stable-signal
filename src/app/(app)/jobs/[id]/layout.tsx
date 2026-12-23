import { job } from "@/lib/lookup";
import { pageTitle } from "@/lib/page-title";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return pageTitle(job(id)?.title ?? "공고 분석");
}

export default function Layout({ children }: { children: React.ReactNode }) { return children; }
