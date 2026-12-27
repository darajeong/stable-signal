"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { checkMails, mailsKey } from "@/features/backend/mails";
import { useAccountId } from "@/features/backend/use-backend";
import { askedMail, finishGoogle, googleBack } from "@/features/backend/reminders";
import { Card } from "@/components/ui/primitives";

/** 구글 연결을 마치고 돌아오는 화면. 주소의 code는 읽자마자 지운다 */
export default function GoogleConnectedPage() {
  const router = useRouter();
  const client = useQueryClient();
  const account = useAccountId();
  const [error, setError] = React.useState("");
  const started = React.useRef(false);
  React.useEffect(() => {
    if (started.current) return; // code는 한 번만 쓸 수 있다
    started.current = true;
    const search = window.location.search;
    window.history.replaceState(null, "", window.location.pathname);
    finishGoogle(search)
      .then((g) => {
        if (!askedMail()) toast.success("구글을 연결했어요.", { description: g.email ?? undefined });
        else if (!g.mail) toast.error("Gmail 읽기가 켜지지 않았어요.", { description: "구글 동의 화면에서 메일 읽기에 체크해야 해요. 다시 켜 주세요." });
        else {
          toast.success("Gmail 읽기를 켰어요.", { description: "지금 처음 확인하고 있어요. 홈에서 볼 수 있어요." });
          // 다 읽기를 기다리지 않고 돌아간다. 실패한 이유는 서버가 남겨 두어 다시 읽으면 보인다
          void checkMails().then((mails) => client.setQueryData(mailsKey(account), mails)).catch(() => client.invalidateQueries({ queryKey: mailsKey(account) }));
        }
        router.replace(googleBack());
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : "연결하지 못했어요."));
  }, [router, client, account]);
  return (
    <Card className="mx-auto mt-10 max-w-md p-8 text-center">
      <h1 className="text-[17px] font-semibold">{error ? "구글을 연결하지 못했어요" : "구글을 연결하는 중…"}</h1>
      <p role="status" className="mt-2 text-[13px] text-muted">{error || "서버가 쉬고 있었으면 1분쯤 걸려요. 이 화면을 닫지 말아 주세요."}</p>
      {error && <Link href="/settings#channels" className="mt-4 inline-block text-[13px] font-medium text-primary hover:underline">환경설정으로 돌아가기</Link>}
    </Card>
  );
}
