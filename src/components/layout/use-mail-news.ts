"use client";
import * as React from "react";
import type { Mails } from "@/features/backend/mails";
import { newsOf, notYet, useMailTalk, type TalkNews } from "@/features/mail-talk";
import { useAccountId } from "@/features/backend/use-backend";
import { useMails } from "@/features/backend/use-mails";
import { exampleMails, useExampleUser } from "@/features/example-home";
import { useMe } from "@/stores/data";

interface News { account: string | null; /** 켠 사람의 메일. 아니면 없음 */ mails?: Mails; items: TalkNews[]; untold: TalkNews[]; /** 서버의 답인지. 지난번에 본 목록이면 false */ fresh: boolean }

/** 메일로 온 공고 중 시그가 아직 말하지 않은 것. 로그인하지 않고 둘러보는 중이면 예시 메일로 말한다(account는 예시 사용자의 이름표). load가 false면 서버를 부르지 않고 이미 읽어 둔 것만 본다 */
export function useMailNews(load: boolean): News {
  const signedIn = useAccountId();
  const { mine } = useMe();
  const own = mine ? signedIn : null, guest = useExampleUser(); // 예시 자료를 보는 중에는 내 메일 이야기를 하지 않는다
  const account = own ?? (guest ? `example:${guest.userId}` : null);
  const { data: read, dataUpdatedAt } = useMails(own, load);
  const data = guest ? exampleMails(guest) : read;
  const told = useMailTalk((s) => (account ? s.told[account] : undefined));
  const mails = account && data?.on ? data : undefined;
  const items = React.useMemo(() => (mails ? newsOf(mails) : []), [mails]);
  const untold = React.useMemo(() => notYet(items, told), [items, told]);
  return { account, mails, items, untold, fresh: !!guest || !!dataUpdatedAt };
}
