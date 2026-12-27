"use client";
/** 경력기술서 문서에서 누르면 바로 고쳐지는 글. 다른 곳을 누르면 저장하고, Esc를 누르면 고치기 전으로 돌아간다 */
import * as React from "react";
import { linesOf } from "@/features/project-format";
import { cn } from "@/lib/utils";

const esc = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const STYLE = "cursor-text rounded-[4px] outline-none transition-colors hover:bg-primary-surface/70 focus:bg-primary-surface/70 focus:ring-2 focus:ring-primary/35";
const read = (text: string, many: boolean) => { const lines = linesOf(text.replace(/\u00a0/g, " ")); return many ? lines.join("\n") : lines.join(" "); };

function useEdit(value: string, many: boolean, disabled: boolean | undefined, onSave: (text: string) => void) {
  /** 고치는 동안에는 밖에서 글이 바뀌어도(AI가 쓰기를 마쳐도) 치던 글을 지우지 않는다 */
  const [held, setHeld] = React.useState<string | null>(null);
  /** 끝낼 때마다 새로 그려서, 브라우저가 남긴 빈 줄이나 서식을 치운다 */
  const [turn, setTurn] = React.useState(0);
  const saved = React.useRef(""), cancel = React.useRef(false);
  const props = {
    contentEditable: !disabled || held !== null, suppressContentEditableWarning: true, role: "textbox", "aria-multiline": many, spellCheck: false,
    onFocus: () => { if (held === null) { saved.current = read(value, many); setHeld(value); } },
    onBlur: (e: React.FocusEvent<HTMLElement>) => {
      const el = e.currentTarget, next = cancel.current ? saved.current : read(el.innerText, many);
      cancel.current = false;
      if (next !== saved.current) { saved.current = next; onSave(next); }
      // 다른 창으로 잠깐 간 것이면 돌아와서 이어 칠 수 있게 그대로 둔다
      if (document.activeElement !== el) { setHeld(null); setTurn((n) => n + 1); }
    },
    onKeyDown: (e: React.KeyboardEvent<HTMLElement>) => {
      if (e.nativeEvent.isComposing || e.keyCode === 229) return;
      if (e.key === "Escape") { e.stopPropagation(); cancel.current = true; e.currentTarget.blur(); }
      else if (e.key === "Enter" && !many) { e.preventDefault(); e.currentTarget.blur(); }
      else if ((e.metaKey || e.ctrlKey) && /^[biu]$/i.test(e.key)) e.preventDefault();
    },
    onPaste: (e: React.ClipboardEvent<HTMLElement>) => {
      e.preventDefault();
      const text = e.clipboardData.getData("text/plain"), lines = linesOf(text);
      if (many && lines.length > 1) document.execCommand("insertHTML", false, lines.map((x) => `<li>${esc(x)}</li>`).join(""));
      else document.execCommand("insertText", false, text.replace(/\s*\n\s*/g, " "));
    },
  };
  return { turn, props, text: held ?? value };
}

/** 한 줄. empty는 비어 있을 때 보이는 말 */
export function EditText({ value, label, empty = "", disabled, onSave }: { value: string; label: string; empty?: string; disabled?: boolean; onSave: (text: string) => void }) {
  const edit = useEdit(value, false, disabled, onSave);
  return <span key={edit.turn} {...edit.props} aria-label={label} data-empty={empty} className={cn(STYLE, "box-decoration-clone empty:before:text-warning empty:before:content-[attr(data-empty)]")} dangerouslySetInnerHTML={{ __html: esc(edit.text) }} />;
}

/** 글머리표 목록. Enter로 줄을 더하고, 줄을 비우면 빠진다. 여러 줄을 붙여 넣어도 된다 */
export function EditList({ value, label, disabled, onSave }: { value: string[]; label: string; disabled?: boolean; onSave: (lines: string[]) => void }) {
  const edit = useEdit(value.join("\n"), true, disabled, (text) => onSave(text ? text.split("\n") : []));
  return <ul key={edit.turn} {...edit.props} aria-label={label} className={cn(STYLE, "[&>li]:my-1")} dangerouslySetInnerHTML={{ __html: edit.text.split("\n").map((x) => `<li>${esc(x)}</li>`).join("") }} />;
}
