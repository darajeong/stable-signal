"use client";
import * as React from "react";
import Link from "next/link";
import { Copy, Download, FileText, MoreHorizontal, PenLine, Search, Trash2 } from "lucide-react";
import { useData, useUserData } from "@/stores/data";
import { Badge, Card, Chip, Empty, Input, PageHeader } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { Dropdown, DropdownContent, DropdownItem, DropdownSeparator, DropdownTrigger } from "@/components/ui/overlay";
import { Sig } from "@/components/brand/sig";
import { blocksToMarkdown, htmlToBlocks } from "@/features/resume";
import { exportDocx } from "@/lib/export";
import { co } from "@/lib/lookup";
import { downloadText, fmtDateTime, uid } from "@/lib/utils";
import { toast } from "sonner";

export default function DocumentsArchive() {
  const { d } = useUserData();
  const update = useData((s) => s.update);
  const [q, setQ] = React.useState("");
  const [kind, setKind] = React.useState<"전체" | "경력기술서" | "자기소개서">("전체");
  const rows = [
    ...d.resumes.map((r) => ({ id: r.id, type: "경력기술서" as const, title: r.title, at: r.updatedAt, versions: r.versions.length, company: r.jobId ? co(r.jobId.split("-")[0])?.name : r.custom?.companyName ?? "마스터", href: `/studio/resume?doc=${r.id}&mode=edit`, html: r.html })),
    ...d.coverLetters.map((c) => ({ id: c.id, type: "자기소개서" as const, title: c.question, at: c.updatedAt, versions: 1, company: co(c.companyId)?.name, href: `/studio/cover-letter?id=${c.id}`, html: `<p>${c.text}</p>` })),
  ].filter((r) => (kind === "전체" || r.type === kind) && (!q || r.title.includes(q))).sort((a, b) => b.at.localeCompare(a.at));
  const rename = (id: string, type: string) => { const t = window.prompt("새 이름"); if (!t) return; update((dd) => type === "경력기술서" ? { resumes: dd.resumes.map((r) => (r.id === id ? { ...r, title: t } : r)) } : { coverLetters: dd.coverLetters.map((c) => (c.id === id ? { ...c, question: t } : c)) }); };
  return (
    <div>
      <PageHeader title="문서 보관함" desc="모든 지원 문서와 버전 기록을 관리해요." />
      <div className="mb-4 flex flex-col gap-2 md:flex-row"><div className="relative flex-1"><Search className="absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted" /><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="문서 검색" className="pl-10" /></div><div className="flex gap-1.5">{(["전체", "경력기술서", "자기소개서"] as const).map((k) => <Chip key={k} active={kind === k} onClick={() => setKind(k)}>{k}</Chip>)}</div></div>
      {rows.length === 0 ? <Card><Empty icon={<Sig mood="sleepy" size={56} />} title="문서가 없어요." action={<Link href="/studio/cover-letter"><Button size="sm">자기소개서 작성</Button></Link>} /></Card> : (
        <Card className="overflow-x-auto"><table className="w-full min-w-[720px] text-[13px]"><thead><tr className="border-b border-border text-left text-[12px] text-muted">{["문서", "유형", "기업", "버전", "최근 수정", ""].map((h) => <th key={h} className="px-4 py-2.5 font-medium">{h}</th>)}</tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={r.id} className="border-b border-border last:border-0 hover:bg-surface-2/40">
              <td className="px-4 py-3"><Link href={r.href} className="flex items-center gap-2 font-medium hover:text-primary"><FileText className="size-4 text-muted" />{r.title}</Link></td>
              <td className="px-4 py-3"><Badge size="sm" tone="outline">{r.type}</Badge></td>
              <td className="px-4 py-3 text-fg-2">{r.company ?? "-"}</td>
              <td className="num px-4 py-3">{r.versions}</td>
              <td className="px-4 py-3 text-muted">{fmtDateTime(r.at)}</td>
              <td className="px-4 py-3 text-right"><Dropdown><DropdownTrigger asChild><Button size="icon-sm" variant="ghost" aria-label="더 보기"><MoreHorizontal /></Button></DropdownTrigger><DropdownContent>
                <DropdownItem icon={<PenLine />} onSelect={() => rename(r.id, r.type)}>이름 바꾸기</DropdownItem>
                {r.type === "경력기술서" && <DropdownItem icon={<Copy />} onSelect={() => { const src = d.resumes.find((x) => x.id === r.id)!; update((dd) => ({ resumes: [...dd.resumes, { ...src, id: uid("resume"), title: `${src.title} (복제)`, applicationId: undefined, updatedAt: new Date().toISOString() }] })); toast("복제했어요."); }}>복제</DropdownItem>}
                <DropdownItem icon={<Download />} onSelect={() => exportDocx(r.title, htmlToBlocks(r.html), r.title)}>Word 다운로드</DropdownItem>
                <DropdownItem icon={<Download />} onSelect={() => downloadText(blocksToMarkdown(htmlToBlocks(r.html)), `${r.title}.md`)}>Markdown 다운로드</DropdownItem>
                <DropdownSeparator />
                <DropdownItem danger icon={<Trash2 />} onSelect={() => { if (!window.confirm("문서를 삭제할까요?")) return; update((dd) => r.type === "경력기술서" ? { resumes: dd.resumes.filter((x) => x.id !== r.id) } : { coverLetters: dd.coverLetters.filter((x) => x.id !== r.id) }); toast("삭제했어요."); }}>삭제</DropdownItem>
              </DropdownContent></Dropdown></td>
            </tr>
          ))}</tbody></table></Card>
      )}
    </div>
  );
}
