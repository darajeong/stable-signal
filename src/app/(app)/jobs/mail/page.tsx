"use client";
/** 메일에서 고른 공고(?pick=): 슬랙 단추와 홈 카드가 여는 화면. 여기서 공고 분석과 지원 준비로 이어진다 */
import * as React from "react";
import { MailPickScreen } from "@/components/jobs/mail-pick-screen";

export default function MailPickPage() {
  return <React.Suspense><MailPickScreen /></React.Suspense>;
}
