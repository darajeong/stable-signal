"use client";
import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

export const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap font-medium transition-[background,color,border,box-shadow,transform] duration-150 select-none disabled:pointer-events-none disabled:opacity-50 active:scale-[0.98] [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        primary: "bg-primary text-primary-fg hover:bg-primary-hover shadow-[var(--shadow-sm)]",
        dark: "bg-fg text-bg hover:opacity-90",
        secondary: "bg-surface text-fg border border-border hover:bg-surface-2 hover:border-border-strong",
        ghost: "text-fg-2 hover:bg-surface-2 hover:text-fg",
        soft: "bg-primary-surface text-primary hover:brightness-95 dark:hover:brightness-125",
        danger: "bg-error text-white hover:brightness-95",
        "danger-soft": "bg-error-surface text-error hover:brightness-95",
        success: "bg-success text-white hover:brightness-95",
        link: "text-primary underline-offset-4 hover:underline px-0 h-auto",
      },
      size: {
        xs: "h-7 px-2.5 text-[12px] rounded-[8px] [&_svg]:size-3.5",
        sm: "h-9 px-3 text-[13px] rounded-[9px] [&_svg]:size-4",
        md: "h-11 px-4 text-[14px] rounded-[10px] [&_svg]:size-[18px]",
        lg: "h-12 px-5 text-[15px] rounded-[12px] [&_svg]:size-5",
        icon: "size-9 rounded-[9px] [&_svg]:size-[18px]",
        "icon-sm": "size-8 rounded-[8px] [&_svg]:size-4",
      },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  loading?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(({ className, variant, size, loading, children, disabled, ...props }, ref) => (
  <button ref={ref} className={cn(buttonVariants({ variant, size }), className)} disabled={disabled || loading} {...props}>
    {loading && <Loader2 className="animate-spin" />}
    {children}
  </button>
));
Button.displayName = "Button";
