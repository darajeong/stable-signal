"use client";
import * as React from "react";
import * as D from "@radix-ui/react-dialog";
import * as DM from "@radix-ui/react-dropdown-menu";
import * as T from "@radix-ui/react-tooltip";
import * as P from "@radix-ui/react-popover";
import * as Tb from "@radix-ui/react-tabs";
import * as Sw from "@radix-ui/react-switch";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

/* Dialog */
export const Dialog = D.Root;
export const DialogTrigger = D.Trigger;
export const DialogClose = D.Close;
export function DialogContent({ className, children, title, desc, size = "md", footer, hideClose, keepOpen }: { className?: string; children?: React.ReactNode; title: React.ReactNode; desc?: React.ReactNode; size?: "sm" | "md" | "lg" | "xl"; footer?: React.ReactNode; hideClose?: boolean; /** 바깥을 눌러도 닫지 않는다 (적던 내용이 사라지지 않게) */ keepOpen?: boolean }) {
  const w = { sm: "max-w-[420px]", md: "max-w-[560px]", lg: "max-w-[760px]", xl: "max-w-[1040px]" }[size];
  return (
    <D.Portal>
      <D.Overlay className="fixed inset-0 z-[80] bg-black/40 backdrop-blur-[2px] data-[state=open]:animate-fade-in" />
      <D.Content onInteractOutside={keepOpen ? (e) => e.preventDefault() : undefined} className={cn("fixed top-1/2 left-1/2 z-[81] flex max-h-[88vh] w-[calc(100vw-24px)] -translate-x-1/2 -translate-y-1/2 flex-col rounded-[16px] border border-border bg-surface shadow-pop outline-none data-[state=open]:animate-slide-up", w, className)}>
        <div className="flex items-start justify-between gap-4 border-b border-border px-6 py-4">
          <div>
            <D.Title className="text-[17px] font-semibold tracking-tight text-fg">{title}</D.Title>
            {desc ? <D.Description className="mt-1 text-[13px] text-muted">{desc}</D.Description> : <D.Description className="sr-only">대화 상자</D.Description>}
          </div>
          {!hideClose && <D.Close className="rounded-[8px] p-1.5 text-muted hover:bg-surface-2 hover:text-fg" aria-label="닫기"><X className="size-4" /></D.Close>}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5 scroll-thin">{children}</div>
        {footer && <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border px-6 py-3.5">{footer}</div>}
      </D.Content>
    </D.Portal>
  );
}

/* Sheet / Drawer */
/** slide: 오른쪽 끝에서 밀려 들어오고 나간다 (휴대폰 전체 메뉴). 없으면 제자리에서 살짝 떠오른다 */
export function Sheet({ open, onOpenChange, side = "right", title, children, className, width = 420, desc, footer, slide }: { open: boolean; onOpenChange: (v: boolean) => void; side?: "right" | "left" | "bottom"; title: React.ReactNode; children: React.ReactNode; className?: string; width?: number; desc?: React.ReactNode; footer?: React.ReactNode; slide?: boolean }) {
  const pos = side === "right" ? "right-0 top-0 h-full" : side === "left" ? "left-0 top-0 h-full" : "bottom-0 left-0 w-full max-h-[85vh] rounded-t-[18px]";
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className={cn("fixed inset-0 z-[80] bg-black/30", slide ? "slide-dim" : "data-[state=open]:animate-fade-in")} />
        <D.Content className={cn("fixed z-[81] flex flex-col border-border bg-surface shadow-pop outline-none", slide ? "slide-right" : "data-[state=open]:animate-slide-up", pos, side === "bottom" ? "border-t" : side === "right" ? "border-l" : "border-r", className)} style={side !== "bottom" ? { width: `min(${width}px, 100vw)` } : undefined}>
          <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-4">
            <div>
              <D.Title className="text-[16px] font-semibold text-fg">{title}</D.Title>
              {desc ? <D.Description className="mt-0.5 text-[12px] text-muted">{desc}</D.Description> : <D.Description className="sr-only">패널</D.Description>}
            </div>
            <D.Close className="rounded-[8px] p-1.5 text-muted hover:bg-surface-2" aria-label="닫기"><X className="size-4" /></D.Close>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto scroll-thin">{children}</div>
          {footer && <div className="border-t border-border px-5 py-3">{footer}</div>}
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}

/* Dropdown */
export const Dropdown = DM.Root;
export const DropdownTrigger = DM.Trigger;
export function DropdownContent({ children, align = "end", className }: { children: React.ReactNode; align?: "start" | "end" | "center"; className?: string }) {
  return (
    <DM.Portal>
      <DM.Content align={align} sideOffset={6} className={cn("z-[90] min-w-[200px] rounded-[12px] border border-border bg-surface p-1 shadow-pop data-[state=open]:animate-fade-in", className)}>{children}</DM.Content>
    </DM.Portal>
  );
}
export function DropdownItem({ children, onSelect, className, danger, icon }: { children: React.ReactNode; onSelect?: () => void; className?: string; danger?: boolean; icon?: React.ReactNode }) {
  return (
    <DM.Item onSelect={onSelect} className={cn("flex cursor-pointer items-center gap-2.5 rounded-[8px] px-2.5 py-2 text-[13px] outline-none select-none data-[highlighted]:bg-surface-2 [&_svg]:size-4", danger ? "text-error" : "text-fg", className)}>
      {icon && <span className="text-muted">{icon}</span>}{children}
    </DM.Item>
  );
}
export const DropdownSeparator = () => <DM.Separator className="my-1 h-px bg-border" />;
export const DropdownLabel = ({ children }: { children: React.ReactNode }) => <DM.Label className="px-2.5 py-1.5 text-[11px] font-medium text-muted">{children}</DM.Label>;

/* Tooltip */
export const TooltipProvider = T.Provider;
export function Tip({ content, children, side = "top" }: { content: React.ReactNode; children: React.ReactNode; side?: "top" | "bottom" | "left" | "right" }) {
  return (
    <T.Root delayDuration={250}>
      <T.Trigger asChild>{children}</T.Trigger>
      <T.Portal>
        <T.Content side={side} sideOffset={6} className="z-[95] max-w-[260px] rounded-[8px] bg-fg px-2.5 py-1.5 text-[12px] leading-snug text-bg shadow-pop data-[state=delayed-open]:animate-fade-in">{content}</T.Content>
      </T.Portal>
    </T.Root>
  );
}

/* Popover */
export const Popover = P.Root;
export const PopoverTrigger = P.Trigger;
export function PopoverContent({ children, className, align = "end" }: { children: React.ReactNode; className?: string; align?: "start" | "end" | "center" }) {
  return (
    <P.Portal>
      <P.Content align={align} sideOffset={8} className={cn("z-[90] rounded-[14px] border border-border bg-surface shadow-pop outline-none data-[state=open]:animate-fade-in", className)}>{children}</P.Content>
    </P.Portal>
  );
}

/* Tabs */
export const Tabs = Tb.Root;
export function TabsList({ children, className }: { children: React.ReactNode; className?: string }) {
  return <Tb.List className={cn("flex items-center gap-1 overflow-x-auto overflow-y-hidden border-b border-border scroll-thin", className)}>{children}</Tb.List>;
}
export function TabsTrigger({ value, children, className }: { value: string; children: React.ReactNode; className?: string }) {
  return (
    <Tb.Trigger value={value} className={cn("relative -mb-px inline-flex h-10 shrink-0 items-center gap-1.5 border-b-2 border-transparent px-3 text-[14px] font-medium text-muted transition hover:text-fg data-[state=active]:border-fg data-[state=active]:text-fg [&_svg]:size-4", className)}>
      {children}
    </Tb.Trigger>
  );
}
export const TabsContent = ({ value, children, className }: { value: string; children: React.ReactNode; className?: string }) => (
  <Tb.Content value={value} className={cn("outline-none data-[state=active]:animate-fade-in", className)}>{children}</Tb.Content>
);

/* Switch */
export function Switch({ checked, onCheckedChange, label, className, id, disabled }: { checked: boolean; onCheckedChange: (v: boolean) => void; label?: string; className?: string; id?: string; disabled?: boolean }) {
  return (
    <Sw.Root id={id} checked={checked} onCheckedChange={onCheckedChange} disabled={disabled} aria-label={label} className={cn("relative h-6 w-10 shrink-0 rounded-full bg-surface-3 transition data-[state=checked]:bg-primary disabled:cursor-not-allowed disabled:opacity-50", className)}>
      <Sw.Thumb className="block size-5 translate-x-0.5 rounded-full bg-white shadow transition data-[state=checked]:translate-x-[18px]" />
    </Sw.Root>
  );
}
