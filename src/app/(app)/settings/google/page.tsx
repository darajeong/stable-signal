"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { finishGoogle, googleBack } from "@/features/backend/reminders";
import { Card } from "@/components/ui/primitives";

/** 구글 연결을 마치고 돌아오는 화면. 주소의 code는 읽자마자 지운다 */
export default function GoogleConnectedPage() {
  const router = useRouter();
  const [error, setError] = React.useState("");
  const started = React.useRef(false);
  React.useEffect(() => {
    if (started.current) return; // code는 한 번만 쓸 수 있다
    started.current = true;
    const search = window.location.search;
    window.history.replaceState(null, "", window.location.pathname);
    finishGoogle(search)
      .then((g) => { toast.success("구글을 연결했어요.", { description: g.email ?? undefined }); router.replace(googleBack()); })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : "연결하지 못했어요."));
  }, [router]);
  return (
    <Card className="mx-auto mt-10 max-w-md p-8 text-center">
      <h1 className="text-[17px] font-semibold">{error ? "구글을 연결하지 못했어요" : "구글을 연결하는 중…"}</h1>
      <p role="status" className="mt-2 text-[13px] text-muted">{error || "서버가 쉬고 있었으면 1분쯤 걸려요. 이 화면을 닫지 말아 주세요."}</p>
      {error && <Link href="/settings#integrations" className="mt-4 inline-block text-[13px] font-medium text-primary hover:underline">환경설정으로 돌아가기</Link>}
    </Card>
  );
}
