"use client";
import { create } from "zustand";
import { persist } from "zustand/middleware";

export type Theme = "light" | "dark" | "system";

interface UIState {
  theme: Theme;
  previousAvailable: boolean;
  setPreviousAvailable: (available: boolean) => void;
  sidebarCollapsed: boolean;
  aiPanelOpen: boolean;
  cmdOpen: boolean;
  mobileMenuOpen: boolean;
  notifOpen: boolean;
  setTheme: (t: Theme) => void;
  toggleSidebar: () => void;
  setAiPanel: (v: boolean) => void;
  setCmd: (v: boolean) => void;
  setMobileMenu: (v: boolean) => void;
  setNotif: (v: boolean) => void;
  aiDraft: string | null;
  askAI: (prompt: string) => void;
  consumeDraft: () => string | null;
}

export const useUI = create<UIState>()(
  persist(
    (set, get) => ({
      theme: "light",
      previousAvailable: false,
      setPreviousAvailable: (previousAvailable) => set({ previousAvailable }),
      sidebarCollapsed: false,
      aiPanelOpen: false,
      cmdOpen: false,
      mobileMenuOpen: false,
      notifOpen: false,
      aiDraft: null,
      setTheme: (theme) => { set({ theme }); applyTheme(theme); },
      toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
      setAiPanel: (aiPanelOpen) => set({ aiPanelOpen }),
      setCmd: (cmdOpen) => set({ cmdOpen }),
      setMobileMenu: (mobileMenuOpen) => set({ mobileMenuOpen }),
      setNotif: (notifOpen) => set({ notifOpen }),
      askAI: (prompt) => set({ aiDraft: prompt, aiPanelOpen: true }),
      consumeDraft: () => { const d = get().aiDraft; set({ aiDraft: null }); return d; },
    }),
    { name: "ss-ui", partialize: (s) => ({ theme: s.theme, sidebarCollapsed: s.sidebarCollapsed }) },
  ),
);

export function applyTheme(theme: Theme) {
  if (typeof document === "undefined") return;
  const dark = theme === "dark" || (theme === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dark);
  document.documentElement.style.colorScheme = dark ? "dark" : "light";
}
