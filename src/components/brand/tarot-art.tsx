/** 오리지널 타로 카드 일러스트 (기하학 라인 아트) */
export function TarotArt({ motif, color }: { motif: string; color: string }) {
  const g = "#C9A24A";
  const common = { fill: "none", stroke: g, strokeWidth: 1.6, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  const art: Record<string, React.ReactNode> = {
    antenna: <><path d="M60 110V60" {...common} /><circle cx="60" cy="52" r="7" fill={color} stroke={g} /><path d="M44 42a22 22 0 0 1 32 0M36 34a34 34 0 0 1 48 0M28 26a46 46 0 0 1 64 0" {...common} /><path d="M48 110h24" {...common} /></>,
    compass: <><circle cx="60" cy="70" r="34" {...common} /><circle cx="60" cy="70" r="26" {...common} strokeOpacity=".5" /><path d="M60 44l8 26-8 26-8-26z" fill={color} stroke={g} /><path d="M60 30v6M60 104v6M20 70h6M94 70h6" {...common} /></>,
    bridge: <><path d="M18 92h84M24 92V70M96 92V70M24 70q36-36 72 0" {...common} /><path d="M38 92V62M52 92V54M68 92V54M82 92V62" {...common} strokeOpacity=".6" /><circle cx="60" cy="38" r="8" fill={color} stroke={g} /></>,
    lantern: <><path d="M50 36h20M54 36v-6h12v6M46 44h28l-4 44H50z" {...common} /><path d="M60 52c6 8 6 18 0 26-6-8-6-18 0-26z" fill={color} stroke={g} /><path d="M46 88h28M56 96h8" {...common} /></>,
    orbit: <><circle cx="60" cy="70" r="10" fill={color} stroke={g} /><ellipse cx="60" cy="70" rx="42" ry="16" {...common} /><ellipse cx="60" cy="70" rx="42" ry="16" {...common} transform="rotate(60 60 70)" /><ellipse cx="60" cy="70" rx="42" ry="16" {...common} transform="rotate(-60 60 70)" /><circle cx="102" cy="70" r="3" fill={g} /></>,
    key: <><circle cx="44" cy="70" r="16" {...common} /><circle cx="44" cy="70" r="6" fill={color} stroke={g} /><path d="M60 70h40M86 70v12M96 70v8" {...common} /></>,
    seed: <><path d="M60 104V64" {...common} /><path d="M60 78c-18 0-26-12-26-26 14 0 26 8 26 26zM60 70c16 0 24-12 24-24-14 0-24 8-24 24z" fill={color} fillOpacity=".5" stroke={g} /><path d="M40 104h40" {...common} /></>,
    mirror: <><ellipse cx="60" cy="60" rx="26" ry="32" {...common} /><ellipse cx="60" cy="60" rx="18" ry="24" fill={color} fillOpacity=".35" stroke={g} strokeOpacity=".6" /><path d="M60 92v18M48 110h24M48 46l10-8" {...common} /></>,
    wave: <><path d="M16 78q11-14 22 0t22 0 22 0 22 0" {...common} /><path d="M16 92q11-14 22 0t22 0 22 0 22 0" {...common} strokeOpacity=".6" /><circle cx="60" cy="46" r="12" fill={color} stroke={g} /></>,
    star: <><path d="M30 90l18-30 22 10 20-36" {...common} strokeDasharray="2 4" />{[[30, 90], [48, 60], [70, 70], [90, 34]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r={i === 3 ? 6 : 3.5} fill={i === 3 ? color : g} stroke={g} />)}</>,
    lighthouse: <><path d="M50 108l4-54h12l4 54zM54 54l2-12h8l2 12M48 108h24" {...common} /><circle cx="60" cy="38" r="6" fill={color} stroke={g} /><path d="M70 38l28-8M70 38l28 8" {...common} strokeOpacity=".6" /></>,
    sun: <><path d="M20 96h80" {...common} /><path d="M32 96a28 28 0 0 1 56 0" fill={color} fillOpacity=".6" stroke={g} /><path d="M60 52v-10M38 60l-7-7M82 60l7-7M26 78h-8M94 78h8" {...common} /></>,
  };
  return <svg viewBox="0 0 120 130" className="h-full w-full" aria-hidden>{art[motif] ?? art.star}</svg>;
}

export function TarotBack() {
  return (
    <svg viewBox="0 0 120 180" className="h-full w-full" aria-hidden>
      <rect x="6" y="6" width="108" height="168" rx="10" fill="none" stroke="#C9A24A" strokeOpacity=".7" />
      <rect x="12" y="12" width="96" height="156" rx="7" fill="none" stroke="#C9A24A" strokeOpacity=".35" />
      <circle cx="60" cy="90" r="26" fill="none" stroke="#C9A24A" strokeOpacity=".8" />
      <path d="M60 64v52M34 90h52M42 72l36 36M78 72l-36 36" stroke="#C9A24A" strokeOpacity=".35" />
      <circle cx="60" cy="90" r="6" fill="#818CF8" />
      {[[30, 30], [90, 30], [30, 150], [90, 150], [60, 36], [60, 144]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="1.6" fill="#C9A24A" />)}
    </svg>
  );
}
