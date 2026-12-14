"use client";
import * as React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "sonner";
import { TooltipProvider } from "@/components/ui/overlay";
import { applyTheme, useUI } from "@/stores/ui";

export function Providers({ children }: { children: React.ReactNode }) {
  const [qc] = React.useState(() => new QueryClient({ defaultOptions: { queries: { staleTime: 60_000, refetchOnWindowFocus: false } } }));
  const theme = useUI((s) => s.theme);
  React.useEffect(() => {
    applyTheme(theme);
    if (theme !== "system") return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const fn = () => applyTheme("system");
    mq.addEventListener("change", fn);
    return () => mq.removeEventListener("change", fn);
  }, [theme]);
  return (
    <QueryClientProvider client={qc}>
      <TooltipProvider>
        {children}
        <Toaster position="bottom-right" toastOptions={{ className: "!rounded-[12px] !border-border !bg-surface !text-fg !font-sans !text-[13px]" }} />
      </TooltipProvider>
    </QueryClientProvider>
  );
}
