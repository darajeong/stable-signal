"use client";
/**
 * 기능 안내의 그림 틀: 실제 화면의 부품을 줄여서 보여 주고, 눌러야 할 곳에 번호를 붙인 점선을 두른다.
 * 그림은 누를 수 없고 화면 읽기에서도 뺀다. 점선 자리는 그린 뒤에 재기 때문에 부품을 고칠 필요가 없다.
 */
import * as React from "react";

/**
 * 설명 한 줄에 해당하는 자리들. 자리는 단추에 적힌 글, aria-label, data-mark 가운데 하나로 찾고, 같은 이름이 여럿이면 맨 앞의 것만 쓴다.
 * 안쪽 묶음(["공고 검색", "링크…"])은 점선 하나로 함께 감싼다.
 */
export type Mark = (string | string[])[];
interface Spot { n: number; left: number; top: number; width: number; height: number }

function find(root: HTMLElement, keys: string[]): DOMRect[] {
  const all = [...root.querySelectorAll<HTMLElement>("button, a, [aria-label], [data-mark]")].filter((el) => el.offsetWidth > 0);
  return keys.flatMap((key) => all.find((el) => [el.dataset.mark, el.getAttribute("aria-label"), el.textContent?.trim()].includes(key))?.getBoundingClientRect() ?? []);
}

/** scale: 실제 크기의 몇 배로 보일지. 창이 낮은 컴퓨터에서는 아래 설명까지 한눈에 보이게 더 줄인다 */
export function Shot({ marks, scale = 0.8, children }: { marks: Mark[]; scale?: number; children: React.ReactNode }) {
  const box = React.useRef<HTMLDivElement>(null), inner = React.useRef<HTMLDivElement>(null);
  const [k] = React.useState(() => (typeof window !== "undefined" && window.innerWidth >= 640 && window.innerHeight < 840 ? scale * 0.82 : scale));
  const [height, setHeight] = React.useState<number>(), [spots, setSpots] = React.useState<Spot[]>([]);
  const wanted = JSON.stringify(marks);
  React.useEffect(() => {
    const outer = box.current, page = inner.current;
    if (!outer || !page) return;
    const seen = new ResizeObserver(() => {
      const base = outer.getBoundingClientRect();
      setHeight(page.offsetHeight * k);
      setSpots((JSON.parse(wanted) as Mark[]).flatMap((mark, i) => mark.flatMap((keys) => {
        const rects = find(page, [keys].flat());
        if (!rects.length) return [];
        const left = Math.min(...rects.map((r) => r.left)), top = Math.min(...rects.map((r) => r.top));
        const right = Math.max(...rects.map((r) => r.right)), bottom = Math.max(...rects.map((r) => r.bottom));
        // 번호가 글을 가리지 않게 옆으로 조금 띄운다. 작은 단추는 옆 단추와 겹치지 않게 덜 띄우고, 그림 밖으로는 나가지 않게 한다
        const x = right - left < 60 ? 2 : 5, y = x > 2 ? 3 : 2, from = Math.max(left - base.left - x, -2), to = Math.min(right - base.left + x, base.width + 2);
        return { n: i + 1, left: from, top: top - base.top - y, width: to - from, height: bottom - top + y * 2 };
      })));
    });
    seen.observe(page);
    seen.observe(outer);
    return () => seen.disconnect();
  }, [k, wanted]);
  return (
    <div ref={box} aria-hidden className="relative w-full text-left select-none" style={{ height }}>
      <div ref={inner} inert className="origin-top-left" style={{ width: `${100 / k}%`, transform: `scale(${k})` }}>{children}</div>
      {spots.map(({ n, ...at }, i) => (
        <span key={i} className="pointer-events-none absolute rounded-[10px] border-2 border-dashed border-primary" style={at}>
          <span className="num absolute -top-3 -left-3.5 flex size-5 items-center justify-center rounded-full bg-primary text-[11px] font-bold text-primary-fg">{n}</span>
        </span>
      ))}
    </div>
  );
}
