"use client";
/** 희망 직무 고르기: 이름으로 검색하거나, 분야를 고른 뒤 아래 버튼에서 여러 개 고른다. 목록에 없으면 적은 그대로 추가한다 */
import * as React from "react";
import { ROLE_CATALOG, ROLE_GROUPS } from "@/mocks/job-options";
import { CatalogTagInput } from "@/components/ui/catalog-input";
import { Chip, NativeSelect } from "@/components/ui/primitives";

export function RolePicker({ id, value, onChange }: { id?: string; value: string[]; onChange: (v: string[]) => void }) {
  const [group, setGroup] = React.useState(ROLE_GROUPS[0].group);
  const roles = ROLE_GROUPS.find((g) => g.group === group)?.roles ?? [];
  const toggle = (role: string) => onChange(value.includes(role) ? value.filter((x) => x !== role) : [...value, role]);
  return (
    <div>
      <CatalogTagInput id={id} value={value} onChange={onChange} list={ROLE_CATALOG} placeholder="직무 이름 검색 (예: 백엔드, 인사, 간호사)" />
      <div className="mt-2.5">
        <NativeSelect aria-label="직무 분야" value={group} onChange={(e) => setGroup(e.target.value)} className="sm:w-[220px]">
          {ROLE_GROUPS.map((g) => <option key={g.group} value={g.group}>{g.group}</option>)}
        </NativeSelect>
        <div className="mt-2.5 flex flex-wrap gap-1.5">{roles.map((r) => <Chip key={r} active={value.includes(r)} onClick={() => toggle(r)}>{r}</Chip>)}</div>
      </div>
    </div>
  );
}
