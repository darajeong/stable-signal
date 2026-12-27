"use client";
/** 메일 소식을 읽는 곳은 홈과 환경설정 둘이다. 지난번에 본 목록을 먼저 보여 주고, 서버의 답이 오면 바꾼다 */
import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { askAgainIn, keepMails, lastMails, mailsKey, readMails } from "./mails";

export function useMails(account: string) {
  const query = useQuery({
    queryKey: mailsKey(account), queryFn: readMails, retry: 1, refetchInterval: (q) => askAgainIn(q.state.data),
    initialData: () => lastMails(account), initialDataUpdatedAt: 0, // 0: 지난번 것이라 열자마자 다시 묻는다
  });
  const { data, dataUpdatedAt } = query;
  React.useEffect(() => { if (data && dataUpdatedAt) keepMails(account, data); }, [account, data, dataUpdatedAt]);
  /** 아직 지난번 목록이고, 서버의 답을 기다리는 중 */
  return { ...query, waiting: !dataUpdatedAt && !query.isError };
}
