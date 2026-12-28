"use client";
import { create } from "zustand";
import { persist } from "zustand/middleware";

export type Theme = "light" | "dark" | "system";

interface UIState {
  theme: Theme;
  sidebarCollapsed: boolean;
  aiPanelOpen: boolean;
  cmdOpen: boolean;
  mobileMenuOpen: boolean;
  /** 휴대폰에서 아래에서 올라오는 사용자 메뉴 */
  accountMenuOpen: boolean;
  notifOpen: boolean;
  /** 기능 안내 창 (components/tour) */
  tourOpen: boolean;
  /** 안내에서 보던 장. 안내의 링크로 다른 화면에 갔다 와도 이어서 본다 */
  tourAt: number;
  setTheme: (t: Theme) => void;
  toggleSidebar: () => void;
  setAiPanel: (v: boolean) => void;
  setCmd: (v: boolean) => void;
  setMobileMenu: (v: boolean) => void;
  setAccountMenu: (v: boolean) => void;
  setNotif: (v: boolean) => void;
  setTour: (v: boolean) => void;
  setTourAt: (n: number) => void;
  aiDraft: string | null;
  askAI: (prompt: string) => void;
  consumeDraft: () => string | null;
}

export const useUI = create<UIState>()(
  persist(
    (set, get) => ({
      theme: "light",
      sidebarCollapsed: false,
      aiPanelOpen: false,
      cmdOpen: false,
      mobileMenuOpen: false,
      accountMenuOpen: false,
      notifOpen: false,
      tourOpen: false,
      tourAt: 0,
      aiDraft: null,
      setTheme: (theme) => { set({ theme }); applyTheme(theme); },
      toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
      setAiPanel: (aiPanelOpen) => set({ aiPanelOpen }),
      setCmd: (cmdOpen) => set({ cmdOpen }),
      setMobileMenu: (mobileMenuOpen) => set({ mobileMenuOpen }),
      setAccountMenu: (accountMenuOpen) => set({ accountMenuOpen }),
      setNotif: (notifOpen) => set({ notifOpen }),
      setTour: (tourOpen) => set({ tourOpen }),
      setTourAt: (tourAt) => set({ tourAt }),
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
