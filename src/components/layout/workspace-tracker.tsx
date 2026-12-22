"use client";
import { useEffect, useRef } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { rememberLocation, workspaceLocation } from "@/features/workspace-navigation";
import { useData } from "@/stores/data";
import { useUI } from "@/stores/ui";

export function WorkspaceTracker() {
  const path = usePathname();
  const query = useSearchParams().toString();
  const owner = useData((state) => state.currentUserId);
  const last = useRef("");
  const popping = useRef(false);
  const positions = useRef(new Map<string, number>());
  const restore = useRef<{ href: string; top: number } | null>(null);
  const setPrevious = useUI((state) => state.setPreviousAvailable);
  useEffect(() => {
    const pop = () => {
      const href = window.location.pathname + window.location.search;
      const top = positions.current.get(href);
      restore.current = top === undefined || window.location.hash ? null : { href, top };
      popping.current = true;
      setPrevious(false);
    };
    window.addEventListener("popstate", pop);
    return () => { window.removeEventListener("popstate", pop); setPrevious(false); };
  }, [setPrevious]);
  useEffect(() => {
    const href = path + (query ? `?${query}` : "");
    const remember = () => {
      if (!restore.current && href === window.location.pathname + window.location.search) {
        positions.current.set(href, window.scrollY);
      }
    };
    window.addEventListener("scroll", remember, { passive: true });
    window.addEventListener("pointerdown", remember, { capture: true });
    window.addEventListener("keydown", remember, { capture: true });
    const target = restore.current;
    let frame = 0;
    if (target?.href === href) {
      const started = performance.now();
      let stableFrames = 0;
      const retry = () => {
        const available = document.documentElement.scrollHeight - window.innerHeight;
        if (available >= target.top - 1) {
          if (Math.abs(window.scrollY - target.top) > 1) {
            window.scrollTo({ top: target.top, behavior: "instant" });
            stableFrames = 0;
          } else {
            stableFrames += 1;
          }
        }
        if (stableFrames >= 3 || performance.now() - started > 2000) {
          restore.current = null;
          remember();
          return;
        }
        frame = requestAnimationFrame(retry);
      };
      frame = requestAnimationFrame(retry);
    } else {
      restore.current = null;
      remember();
    }
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", remember);
      window.removeEventListener("pointerdown", remember, true);
      window.removeEventListener("keydown", remember, true);
    };
  }, [path, query]);
  useEffect(() => {
    const state = useData.getState();
    const data = state.byUser[owner];
    if (!data) return;
    const key = `${path}:${new URLSearchParams(query).get("job") ?? ""}`;
    if (last.current && last.current !== key && !popping.current) setPrevious(true);
    popping.current = false;
    last.current = key;
    const entry = workspaceLocation(path, new URLSearchParams(query), data);
    if (entry && data.recentLocations?.[0]?.href !== entry.href) {
      state.update((current) => ({ recentLocations: rememberLocation(current.recentLocations ?? [], entry) }));
    }
  }, [owner, path, query, setPrevious]);
  return null;
}
