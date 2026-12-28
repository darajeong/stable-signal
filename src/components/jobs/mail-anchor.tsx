"use client";
import * as React from "react";
import { toast } from "sonner";

/** 받은 메일을 여는 링크. 둘러보기의 예시 메일은 주소가 없어서(features/example-home.ts), 누르면 예시라고 알린다 */
export function MailAnchor({ href, ...props }: { href: string; className?: string; children: React.ReactNode }) {
  if (href) return <a href={href} target="_blank" rel="noreferrer" {...props} />;
  return <button type="button" onClick={() => exampleOnly("예시라서 열어 볼 메일이 없어요.")} {...props} />;
}
export const exampleOnly = (title: string) => toast(title, { description: "로그인하고 환경설정에서 메일 읽기를 켜면 내 메일로 볼 수 있어요." });
