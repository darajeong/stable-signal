"use client";
import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { Info, Sparkles, FlaskConical, AlertTriangle, CheckCircle2, CircleDashed, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";

/* Badge */
export const badgeVariants = cva("inline-flex items-center gap-1 rounded-[6px] font-medium whitespace-nowrap [&_svg]:size-3 leading-none", {
  variants: {
    tone: {
      neutral: "bg-surface-2 text-fg-2 border border-border",
      primary: "bg-primary-surface text-primary",
      success: "bg-success-surface text-success",
      warning: "bg-warning-surface text-warning",
      error: "bg-error-surface text-error",
      info: "bg-info-surface text-info",
      outline: "border border-border text-fg-2",
      dark: "bg-fg text-bg",
    },
    size: { sm: "h-5 px-1.5 text-[11px]", md: "h-6 px-2 text-[12px]" },
  },
  defaultVariants: { tone: "neutral", size: "md" },
});
export function Badge({ className, tone, size, ...p }: React.HTMLAttributes<HTMLSpanElement> & VariantProps<typeof badgeVariants>) {
  return <span className={cn(badgeVariants({ tone, size }), className)} {...p} />;
}

export function MockBadge({ className, label = "모의 데이터" }: { className?: string; label?: string }) {
  return <Badge tone="warning" size="sm" className={className} title="실제 기업 정보가 아닌 데모용 가상 데이터입니다"><FlaskConical />{label}</Badge>;
}
export function InferBadge({ className }: { className?: string }) {
  return <Badge tone="primary" size="sm" className={className} title="공개 자료가 아닌 AI의 추론입니다"><Sparkles />AI 추론</Badge>;
}
export function SourceBadge({ className, label = "공개 자료" }: { className?: string; label?: string }) {
  return <Badge tone="info" size="sm" className={className}><Info />{label}</Badge>;
}
export function SimBadge({ className, label = "시뮬레이션" }: { className?: string; label?: string }) {
  return <Badge tone="outline" size="sm" className={className}><CircleDashed />{label}</Badge>;
}

/* Card */
export const Card = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(({ className, ...p }, ref) => (
  <div ref={ref} className={cn("rounded-[14px] border border-border bg-surface", className)} {...p} />
));
Card.displayName = "Card";
export function CardHeader({ title, desc, action, className, icon }: { title: React.ReactNode; desc?: React.ReactNode; action?: React.ReactNode; className?: string; icon?: React.ReactNode }) {
  return (
    <div className={cn("flex items-start justify-between gap-4 px-5 pt-5 pb-3", className)}>
      <div className="min-w-0">
        <h3 className="flex items-center gap-2 text-[16px] font-semibold tracking-tight text-fg">{icon}{title}</h3>
        {desc && <p className="mt-1 text-[13px] text-muted">{desc}</p>}
      </div>
      {action && <div className="flex shrink-0 items-center gap-2">{action}</div>}
    </div>
  );
}

/* Form controls */
export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(({ className, ...p }, ref) => (
  <input ref={ref} className={cn("h-11 w-full rounded-[10px] border border-border bg-surface px-3.5 text-[14px] text-fg placeholder:text-muted outline-none transition focus:border-primary focus:ring-4 focus:ring-[var(--ring)] disabled:opacity-60", className)} {...p} />
));
Input.displayName = "Input";

export const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(({ className, ...p }, ref) => (
  <textarea ref={ref} className={cn("w-full rounded-[10px] border border-border bg-surface px-3.5 py-3 text-[14px] leading-relaxed text-fg placeholder:text-muted outline-none transition focus:border-primary focus:ring-4 focus:ring-[var(--ring)] resize-y", className)} {...p} />
));
Textarea.displayName = "Textarea";

export function Label({ className, ...p }: React.LabelHTMLAttributes<HTMLLabelElement>) {
  return <label className={cn("mb-1.5 block text-[13px] font-medium text-fg-2", className)} {...p} />;
}

/** placeholder를 주면 맨 위에 빈 항목이 생기고, 고르기 전에는 안내 글처럼 흐리게 보인다 */
export function NativeSelect({ className, children, placeholder, ...p }: React.ComponentProps<"select"> & { placeholder?: string }) {
  return (
    <select className={cn("h-11 w-full appearance-none rounded-[10px] border border-border bg-surface bg-[length:16px] bg-[right_12px_center] bg-no-repeat px-3.5 pr-9 text-[14px] text-fg outline-none transition-[background-color,border-color] enabled:hover:border-border-strong enabled:hover:bg-surface-2 focus:border-primary focus:ring-4 focus:ring-[var(--ring)] disabled:opacity-60", placeholder && "has-[option[value='']:checked]:text-muted [&>option]:text-fg", className)}
      style={{ backgroundImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%2371717a' stroke-width='2'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")" }} {...p}>
      {placeholder && <option value="">{placeholder}</option>}
      {children}
    </select>
  );
}

export function Kbd({ children, className }: { children: React.ReactNode; className?: string }) {
  return <kbd className={cn("inline-flex h-5 min-w-5 items-center justify-center rounded-[5px] border border-border bg-surface-2 px-1 font-sans text-[11px] text-muted", className)}>{children}</kbd>;
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("skeleton h-4", className)} />;
}

export function Progress({ value, label = "진행률", className, tone = "primary" }: { value: number; label?: string; className?: string; tone?: "primary" | "success" | "warning" | "error" }) {
  const c = { primary: "bg-primary", success: "bg-success", warning: "bg-warning", error: "bg-error" }[tone];
  return (
    <div className={cn("h-1.5 w-full overflow-hidden rounded-full bg-surface-3", className)} role="progressbar" aria-label={label} aria-valuenow={Math.round(value)} aria-valuemin={0} aria-valuemax={100}>
      <div className={cn("h-full rounded-full transition-[width] duration-500", c)} style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
  );
}

export function Separator({ className, vertical }: { className?: string; vertical?: boolean }) {
  return <div className={cn(vertical ? "w-px self-stretch bg-border" : "h-px w-full bg-border", className)} />;
}

export function Segmented<T extends string>({ value, onChange, options, className, size = "md" }: { value: T; onChange: (v: T) => void; options: { value: T; label: React.ReactNode }[]; className?: string; size?: "sm" | "md" }) {
  return (
    <div className={cn("inline-flex items-center gap-0.5 rounded-[10px] border border-border bg-surface-2 p-0.5", className)} role="tablist">
      {options.map((o) => (
        <button key={o.value} type="button" role="tab" aria-selected={value === o.value} onClick={() => onChange(o.value)}
          className={cn("inline-flex items-center gap-1.5 rounded-[8px] font-medium transition [&_svg]:size-3.5", size === "sm" ? "h-7 px-2.5 text-[12px]" : "h-8 px-3 text-[13px]", value === o.value ? "bg-surface text-fg shadow-[var(--shadow-sm)]" : "text-muted hover:text-fg")}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Chip({ active, onClick, children, className }: { active?: boolean; onClick?: () => void; children: React.ReactNode; className?: string }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={active}
      className={cn("inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-[13px] transition [&_svg]:size-3.5", active ? "border-primary bg-primary-surface text-primary" : "border-border bg-surface text-fg-2 hover:border-border-strong", className)}>
      {children}
    </button>
  );
}

export function PageHeader({ title, desc, actions, eyebrow, className }: { title: React.ReactNode; desc?: React.ReactNode; actions?: React.ReactNode; eyebrow?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("mb-6 flex flex-col gap-4 md:flex-row md:items-end md:justify-between", className)}>
      <div className="min-w-0">
        {eyebrow && <div className="mb-2 flex flex-wrap items-center gap-2 text-[13px] text-muted">{eyebrow}</div>}
        <h1 className="text-[26px] font-bold tracking-[-0.03em] text-fg md:text-[30px]">{title}</h1>
        {desc && <p className="mt-1.5 max-w-3xl text-[15px] text-fg-2">{desc}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function SectionTitle({ children, action, className, desc }: { children: React.ReactNode; action?: React.ReactNode; className?: string; desc?: React.ReactNode }) {
  return (
    <div className={cn("mb-3 flex items-end justify-between gap-3", className)}>
      <div>
        <h2 className="text-[18px] font-semibold tracking-tight text-fg md:text-[20px]">{children}</h2>
        {desc && <p className="mt-0.5 text-[13px] text-muted">{desc}</p>}
      </div>
      {action}
    </div>
  );
}

export function Stat({ label, value, sub, className, trend, trendUnit = "%" }: { label: React.ReactNode; value: React.ReactNode; sub?: React.ReactNode; className?: string; trend?: number; trendUnit?: string }) {
  return (
    <div className={cn("min-w-0", className)}>
      <div className="text-[12px] font-medium text-muted">{label}</div>
      <div className="num mt-1 text-[22px] font-bold tracking-tight text-fg">{value}</div>
      {(sub || trend !== undefined) && (
        <div className="mt-0.5 flex items-center gap-1.5 text-[12px] text-muted">
          {trend !== undefined && <span className={cn("num font-medium", trend > 0 ? "text-success" : trend < 0 ? "text-error" : "text-muted")}>{trend > 0 ? "▲" : trend < 0 ? "▼" : "–"} {Math.abs(trend).toFixed(1)}{trendUnit}</span>}
          {sub}
        </div>
      )}
    </div>
  );
}

export function StatusDot({ status, className }: { status: "success" | "warning" | "error" | "info" | "muted" | "primary"; className?: string }) {
  const c = { success: "bg-success", warning: "bg-warning", error: "bg-error", info: "bg-info", muted: "bg-muted", primary: "bg-primary" }[status];
  return <span className={cn("inline-block size-1.5 shrink-0 rounded-full", c, className)} />;
}

export function Callout({ tone = "info", title, children, className, icon }: { tone?: "info" | "warning" | "success" | "error" | "primary"; title?: React.ReactNode; children?: React.ReactNode; className?: string; icon?: React.ReactNode }) {
  const map = { info: "bg-info-surface text-info", warning: "bg-warning-surface text-warning", success: "bg-success-surface text-success", error: "bg-error-surface text-error", primary: "bg-primary-surface text-primary" };
  const Icon = { info: Info, warning: AlertTriangle, success: CheckCircle2, error: XCircle, primary: Sparkles }[tone];
  return (
    <div className={cn("flex gap-3 rounded-[12px] px-4 py-3", map[tone], className)}>
      <span className="mt-0.5 shrink-0 [&_svg]:size-4">{icon ?? <Icon />}</span>
      <div className="min-w-0 text-[13px] leading-relaxed">
        {title && <div className="font-semibold">{title}</div>}
        {children && <div className="text-fg-2">{children}</div>}
      </div>
    </div>
  );
}

export function Avatar({ name, color, size = 32, className, src }: { name: string; color?: string; size?: number; className?: string; src?: string }) {
  return (
    <span className={cn("inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full font-semibold text-white", className)} style={{ width: size, height: size, background: color ?? "#4F46E5", fontSize: size * 0.4 }}>
      {src ? <img src={src} alt="" className="size-full object-cover" /> : /^[가-힣]/.test(name) ? name.slice(-2) : name.slice(0, 1).toUpperCase()}
    </span>
  );
}

export function CompanyMark({ name, color, size = 36, className }: { name: string; color: string; size?: number; className?: string }) {
  const short = name.replace(/\(.+\)/, "").trim();
  const label = /[A-Za-z]/.test(short[0]) ? short.slice(0, 2).toUpperCase() : short.slice(0, short.length > 3 ? 2 : short.length > 2 ? 2 : 1);
  const light = ["#FFCD00", "#2AC1BC", "#03C75A"].includes(color);
  return (
    <span className={cn("inline-flex shrink-0 items-center justify-center rounded-[10px] font-bold tracking-tight", className)} style={{ width: size, height: size, background: color, color: light ? "#111" : "#fff", fontSize: size * 0.34 }} aria-hidden>
      {label}
    </span>
  );
}

export function Empty({ icon, title, desc, action, className, children }: { icon?: React.ReactNode; title: React.ReactNode; desc?: React.ReactNode; action?: React.ReactNode; className?: string; children?: React.ReactNode }) {
  return (
    <div className={cn("flex flex-col items-center justify-center px-6 py-12 text-center", className)}>
      {icon && <div className="mb-4">{icon}</div>}
      <div className="text-[15px] font-semibold text-fg">{title}</div>
      {desc && <p className="mt-1.5 max-w-sm text-[13px] text-muted">{desc}</p>}
      {children}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Table({ className, ...p }: React.TableHTMLAttributes<HTMLTableElement>) {
  return <div className="w-full overflow-x-auto scroll-thin"><table className={cn("w-full border-collapse text-[13px]", className)} {...p} /></div>;
}
export function Th({ className, ...p }: React.ThHTMLAttributes<HTMLTableCellElement>) {
  return <th className={cn("h-10 border-b border-border px-3 text-left text-[12px] font-medium whitespace-nowrap text-muted", className)} {...p} />;
}
export function Td({ className, ...p }: React.TdHTMLAttributes<HTMLTableCellElement>) {
  return <td className={cn("border-b border-border px-3 py-3 align-middle text-fg", className)} {...p} />;
}
