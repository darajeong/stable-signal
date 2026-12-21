"use client";
import * as React from "react";
import { useEditor, EditorContent, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Placeholder from "@tiptap/extension-placeholder";
import { Table } from "@tiptap/extension-table";
import TableRow from "@tiptap/extension-table-row";
import TableCell from "@tiptap/extension-table-cell";
import TableHeader from "@tiptap/extension-table-header";
import { Bold, Heading1, Heading2, Heading3, Italic, Link2, List, ListOrdered, Minus, Redo2, Table2, Undo2, Pilcrow, ArrowUp, ArrowDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { Tip } from "@/components/ui/overlay";

function TB({ on, active, label, children, disabled }: { on: () => void; active?: boolean; label: string; children: React.ReactNode; disabled?: boolean }) {
  return (
    <Tip content={label}>
      <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={on} disabled={disabled} aria-label={label} aria-pressed={active} className={cn("inline-flex size-8 items-center justify-center rounded-[7px] text-fg-2 transition hover:bg-surface-2 hover:text-fg disabled:opacity-30 [&_svg]:size-4", active && "bg-surface-3 text-fg")}>{children}</button>
    </Tip>
  );
}

/** 현재 커서가 있는 최상위 블록을 위/아래로 이동 */
function moveBlock(editor: Editor, dir: -1 | 1) {
  const { state } = editor;
  const $from = state.selection.$from;
  if ($from.depth < 1) return;
  const index = $from.index(0);
  const doc = state.doc;
  const target = index + dir;
  if (target < 0 || target >= doc.childCount) return;
  const node = doc.child(index);
  let pos = 0;
  for (let i = 0; i < index; i++) pos += doc.child(i).nodeSize;
  const tr = state.tr.delete(pos, pos + node.nodeSize);
  let insertPos = 0;
  const newDoc = tr.doc;
  for (let i = 0; i < target; i++) insertPos += newDoc.child(i).nodeSize;
  tr.insert(insertPos, node);
  editor.view.dispatch(tr);
  editor.commands.focus(insertPos + 1);
}

export function RichEditor({ html, onChange, editorRef, placeholder = "내용을 입력하세요…", className }: { html: string; onChange: (html: string) => void; editorRef?: React.MutableRefObject<Editor | null>; placeholder?: string; className?: string }) {
  const editor = useEditor({
    immediatelyRender: false,
    extensions: [StarterKit.configure({ link: { openOnClick: false } }), Placeholder.configure({ placeholder }), Table.configure({ resizable: false }), TableRow, TableHeader, TableCell],
    content: html,
    editorProps: { attributes: { class: "ss-prose min-h-[560px] px-8 py-8 md:px-12", "aria-label": "문서 편집기" } },
    onUpdate: ({ editor }) => onChange(editor.getHTML()),
  });
  React.useEffect(() => { if (editorRef) editorRef.current = editor; }, [editor, editorRef]);
  React.useEffect(() => {
    if (editor && html !== editor.getHTML() && !editor.isFocused) editor.commands.setContent(html, { emitUpdate: false });
  }, [html, editor]);
  if (!editor) return <div className="skeleton h-[600px]" />;
  const setLink = () => {
    const prev = editor.getAttributes("link").href as string | undefined;
    const url = window.prompt("링크 URL", prev ?? "https://");
    if (url === null) return;
    if (url === "") editor.chain().focus().unsetLink().run();
    else editor.chain().focus().extendMarkRange("link").setLink({ href: url }).run();
  };
  return (
    <div className={cn("flex flex-col", className)}>
      <div className="sticky top-[var(--app-header)] z-10 flex flex-wrap items-center gap-0.5 border-b border-border bg-surface/95 px-3 py-1.5 backdrop-blur" role="toolbar" aria-label="서식 도구">
        <TB label="실행 취소 (⌘Z)" on={() => editor.chain().focus().undo().run()} disabled={!editor.can().undo()}><Undo2 /></TB>
        <TB label="다시 실행 (⌘⇧Z)" on={() => editor.chain().focus().redo().run()} disabled={!editor.can().redo()}><Redo2 /></TB>
        <span className="mx-1 h-5 w-px bg-border" />
        <TB label="본문" on={() => editor.chain().focus().setParagraph().run()} active={editor.isActive("paragraph")}><Pilcrow /></TB>
        <TB label="제목 1" on={() => editor.chain().focus().toggleHeading({ level: 1 }).run()} active={editor.isActive("heading", { level: 1 })}><Heading1 /></TB>
        <TB label="제목 2" on={() => editor.chain().focus().toggleHeading({ level: 2 }).run()} active={editor.isActive("heading", { level: 2 })}><Heading2 /></TB>
        <TB label="제목 3" on={() => editor.chain().focus().toggleHeading({ level: 3 }).run()} active={editor.isActive("heading", { level: 3 })}><Heading3 /></TB>
        <span className="mx-1 h-5 w-px bg-border" />
        <TB label="굵게 (⌘B)" on={() => editor.chain().focus().toggleBold().run()} active={editor.isActive("bold")}><Bold /></TB>
        <TB label="기울임 (⌘I)" on={() => editor.chain().focus().toggleItalic().run()} active={editor.isActive("italic")}><Italic /></TB>
        <TB label="링크" on={setLink} active={editor.isActive("link")}><Link2 /></TB>
        <span className="mx-1 h-5 w-px bg-border" />
        <TB label="글머리 목록" on={() => editor.chain().focus().toggleBulletList().run()} active={editor.isActive("bulletList")}><List /></TB>
        <TB label="번호 목록" on={() => editor.chain().focus().toggleOrderedList().run()} active={editor.isActive("orderedList")}><ListOrdered /></TB>
        <TB label="표 삽입" on={() => editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}><Table2 /></TB>
        <TB label="구분선" on={() => editor.chain().focus().setHorizontalRule().run()}><Minus /></TB>
        <span className="mx-1 h-5 w-px bg-border" />
        <TB label="블록 위로 이동" on={() => moveBlock(editor, -1)}><ArrowUp /></TB>
        <TB label="블록 아래로 이동" on={() => moveBlock(editor, 1)}><ArrowDown /></TB>
        {editor.isActive("table") && <>
          <span className="mx-1 h-5 w-px bg-border" />
          <button className="h-7 rounded px-2 text-[12px] hover:bg-surface-2" onClick={() => editor.chain().focus().addRowAfter().run()}>+행</button>
          <button className="h-7 rounded px-2 text-[12px] hover:bg-surface-2" onClick={() => editor.chain().focus().addColumnAfter().run()}>+열</button>
          <button className="h-7 rounded px-2 text-[12px] text-error hover:bg-surface-2" onClick={() => editor.chain().focus().deleteTable().run()}>표 삭제</button>
        </>}
      </div>
      <EditorContent editor={editor} />
    </div>
  );
}
