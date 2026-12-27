"use client";
/** 관심 기업 별표. 기업 검색의 카드·표와 기업 화면의 이름 옆에서 똑같이 누른다 */
import { Star } from "lucide-react";
import { toast } from "sonner";
import { isCorpCode } from "@/features/dart/data";
import { useData, useUserData } from "@/stores/data";
import { cn } from "@/lib/utils";

export function FavoriteStar({ id, name, size = "sm", className }: { id: string; name: string; size?: "sm" | "lg"; className?: string }) {
  const { d } = useUserData();
  const update = useData((s) => s.update);
  const on = d.favoriteCompanies.includes(id);
  return (
    <button
      type="button" aria-pressed={on} aria-label={`${name} 관심 기업`} title={on ? "관심 기업에서 빼기" : "관심 기업으로 등록"}
      onClick={() => {
        update((dd) => ({ favoriteCompanies: on ? dd.favoriteCompanies.filter((x) => x !== id) : [...dd.favoriteCompanies, id], ...(isCorpCode(id) && { companyNames: { ...dd.companyNames, [id]: name } }) }));
        toast(on ? "관심 기업에서 뺐어요." : "관심 기업으로 등록했어요.", { description: name });
      }}
      className={cn("inline-flex shrink-0 items-center justify-center rounded-[8px] transition hover:bg-surface-2", size === "lg" ? "size-10" : "size-8", className)}
    >
      <Star className={cn(size === "lg" ? "size-6" : "size-[18px]", on ? "fill-warning text-warning" : "text-muted")} aria-hidden />
    </button>
  );
}
