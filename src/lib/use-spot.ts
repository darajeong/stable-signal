import * as React from "react";

/** 주소가 가리키는 자리(id)로 옮긴다. 위쪽 칸이 서버 답을 받고 길어져도, 직접 스크롤하기 전까지는 그 자리에 다시 맞춘다. again: 이 값이 바뀌면 같은 자리라도 다시 옮긴다 */
export function useSpot(id: string | null, box: React.RefObject<HTMLElement | null>, { block, again }: { block: ScrollLogicalPosition; again: string }) {
  React.useEffect(() => {
    if (!id) return;
    let held = true;
    const move = () => { if (held) document.getElementById(id)?.scrollIntoView({ block }); };
    const release = () => { held = false; };
    const grown = new ResizeObserver(move);
    const by = ["wheel", "touchmove", "keydown", "mousedown"] as const;
    move();
    if (box.current) grown.observe(box.current);
    by.forEach((name) => window.addEventListener(name, release, { passive: true }));
    return () => { grown.disconnect(); by.forEach((name) => window.removeEventListener(name, release)); };
  }, [id, box, block, again]);
}
