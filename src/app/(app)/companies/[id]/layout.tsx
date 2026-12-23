import { co } from "@/lib/lookup";
import { pageTitle } from "@/lib/page-title";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return pageTitle(co(id)?.name ?? "기업 상세");
}

export default function Layout({ children }: { children: React.ReactNode }) { return children; }
