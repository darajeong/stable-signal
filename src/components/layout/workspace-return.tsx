"use client";

import { Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { workspaceDestination } from "@/lib/entry-navigation";

function ReturnLink({ fallback }: { fallback: string }) {
  const destination = workspaceDestination(useSearchParams().get("next"));
  return <Link href={destination ?? fallback} className="font-medium text-primary hover:underline">{destination ? "← 보던 화면으로 돌아가기" : "← 처음으로"}</Link>;
}

export function WorkspaceReturn({ fallback = "/" }: { fallback?: string }) {
  return <Suspense><ReturnLink fallback={fallback} /></Suspense>;
}
