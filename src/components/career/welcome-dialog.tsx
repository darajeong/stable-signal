"use client";
/**
 * 처음 로그인한 사람에게 한 번만 묻는 창 (다라 12/24).
 * 깃허브로 로그인하면 이름 대신 아이디가 와서 '아이디님'이라고 불렀다. 이름과, 공고 분석·알림에 바로 쓰이는 값만 묻는다.
 * profile.name이 undefined면 아직 묻지 않은 것이다. 건너뛰면 빈 문자열로 남겨 다시 묻지 않는다. 모두 내 프로필에서 고칠 수 있다.
 */
import * as React from "react";
import { usePathname } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/overlay";
import { Input, Label } from "@/components/ui/primitives";
import { TagInput } from "@/components/ui/tag-input";
import { callName, suggestedName } from "@/lib/my-workspace";
import { useData, useMe, type UserData } from "@/stores/data";
import type { CareerProfile, Segment } from "@/types";
import { cn } from "@/lib/utils";

const ROLES = ["제휴마케팅", "플랫폼 사업개발", "AI 서비스 기획", "데이터 분석", "Product Manager", "신사업 전략"];
const SEGMENTS: { v: Segment; d: string }[] = [{ v: "신입", d: "첫 직장을 준비해요" }, { v: "경력", d: "일해 본 경험이 있어요" }];

export function WelcomeDialog() {
  const path = usePathname();
  const { data, mine } = useMe();
  // 첫 화면에서 붙여넣은 공고를 분석하는 중이면 가리지 않고, 다음 화면에서 묻는다
  if (!mine || !data || data.profile.name !== undefined || path === "/jobs/analyze") return null;
  return <WelcomeForm data={data} />;
}

function WelcomeForm({ data }: { data: UserData }) {
  const p = data.profile;
  const setProfile = useData((s) => s.setProfile);
  const update = useData((s) => s.update);
  const [name, setName] = React.useState(() => suggestedName(data.account));
  const [segment, setSegment] = React.useState(p.segment);
  const [years, setYears] = React.useState(p.totalYears ? String(p.totalYears) : "");
  const [roles, setRoles] = React.useState(p.desiredRoles);
  const called = callName(name.trim());

  const done = (patch: Partial<CareerProfile>) => { setProfile(patch); update(() => ({ onboarded: true })); };
  const save = (e: React.FormEvent) => {
    e.preventDefault();
    done({ name: name.trim(), segment, desiredRoles: roles, totalYears: segment === "신입" ? 0 : Math.min(45, Math.max(0, Number(years) || 0)) });
    toast.success(called ? `${called}님, 반가워요!` : "저장했어요.", { description: "내 프로필에서 언제든 고칠 수 있어요." });
  };

  return (
    <Dialog open onOpenChange={(open) => { if (!open) done({ name: "" }); }}>
      <DialogContent size="sm" keepOpen title="반가워요! 몇 가지만 알려 주세요" desc="비워 둬도 괜찮아요. 내 프로필에서 언제든 고칠 수 있어요."
        footer={<><Button type="button" variant="ghost" onClick={() => done({ name: "" })}>나중에 할게요</Button><Button type="submit" form="welcome-form">시작하기</Button></>}>
        <form id="welcome-form" onSubmit={save} className="space-y-6">
          <div>
            <Label htmlFor="welcome-name">이름</Label>
            <Input id="welcome-name" autoFocus autoComplete="name" maxLength={20} value={name} onChange={(e) => setName(e.target.value)} placeholder="예: 정다라" />
            <p className="mt-1.5 text-[12px] text-muted">{called ? <>홈에서 <b className="font-semibold text-fg-2">{called}님의 커리어 브리핑</b>으로 보여요.</> : "홈 인사말과 경력기술서에 들어가요."}</p>
          </div>
          <div>
            <div id="welcome-segment" className="mb-1.5 text-[13px] font-medium text-fg-2">신입인가요, 경력인가요?</div>
            <div role="group" aria-labelledby="welcome-segment" className="grid grid-cols-2 gap-2">
              {SEGMENTS.map((s) => (
                <button key={s.v} type="button" aria-pressed={segment === s.v} onClick={() => setSegment(s.v)} className={cn("rounded-[12px] border px-4 py-3 text-left transition", segment === s.v ? "border-primary bg-primary-surface" : "border-border hover:border-border-strong")}>
                  <span className="block text-[14px] font-semibold">{s.v}</span><span className="mt-0.5 block text-[12px] text-muted">{s.d}</span>
                </button>
              ))}
            </div>
            {segment === "경력" && (
              <div className="mt-2.5 flex items-center gap-2 text-[13px] text-fg-2">
                <label htmlFor="welcome-years">총 경력</label>
                <Input id="welcome-years" type="number" inputMode="decimal" min={0} max={45} step="0.1" value={years} onChange={(e) => setYears(e.target.value)} placeholder="예: 6" className="h-9 w-[88px]" />년
              </div>
            )}
            <p className="mt-1.5 text-[12px] text-muted">공고를 신입 기준과 경력 기준 중 어느 쪽으로 분석할지 정해요.</p>
          </div>
          <div>
            <Label htmlFor="welcome-roles">희망 직무</Label>
            <TagInput id="welcome-roles" value={roles} onChange={setRoles} suggestions={ROLES} placeholder="고르거나 적고 Enter" />
            <p className="mt-1.5 text-[12px] text-muted">이 직무에 맞는 새 공고를 알려 드려요.</p>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
