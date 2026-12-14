import type { Company, Project } from "@/types";
import { findHype } from "./resume";

export type Tone = "진정성 있는" | "논리적인" | "열정적인" | "간결한";

const OPENERS: Record<Tone, (v: string) => string> = {
  "진정성 있는": (v) => `제가 일하며 가장 소중히 여겨 온 것은 ${v}입니다.`,
  "논리적인": (v) => `${v}은(는) 문제를 정의하고 근거로 설득하는 과정에서 증명된다고 생각합니다.`,
  "열정적인": (v) => `${v}을(를) 증명할 수 있는 순간을 늘 기다려 왔습니다.`,
  "간결한": (v) => `저의 강점은 ${v}입니다.`,
};

export function draftCoverLetter(args: { company: Company; jobTitle: string; question: string; limit: number; emphasis: string; project?: Project; tone: Tone }) {
  const { company, jobTitle, emphasis, project: p, tone } = args;
  const theme = company.hiringThemes[0];
  const parts = [
    OPENERS[tone](emphasis || "끝까지 해내는 실행력"),
    p ? `${p.org}에서 진행한 '${p.name}' 프로젝트가 대표적입니다. 당시 ${p.problem}는 문제가 있었습니다.` : "아직 연결된 프로젝트가 없어 구체 경험을 보완해야 합니다.",
    p ? `저는 ${p.role}을(를) 맡아 ${p.process}` + (p.process.endsWith(".") ? "" : "했습니다.") : "",
    p ? `그 결과 ${p.quantitative.join(", ") || p.outcome}라는 성과를 만들었습니다.` : "",
    p && p.qualitative[0] ? `무엇보다 ${p.qualitative[0]}는 점에서 의미가 컸습니다.` : "",
    `${company.name}은(는) 지금 ${theme.change}에 집중하고 있고, ${jobTitle} 직무는 ${theme.need} 역량을 필요로 한다고 이해했습니다.`,
    `입사 후에는 이 경험을 바탕으로 ${theme.strategy.replace(/강조$/, "")}에 기여하겠습니다.`,
  ].filter(Boolean);
  return fitLength(parts.join(" "), args.limit);
}

export function fitLength(text: string, limit: number) {
  if (text.length <= limit) return text;
  const sents = text.split(/(?<=[.!?다])\s+/);
  let out = "";
  for (const s of sents) { if ((out + " " + s).trim().length > limit) break; out = (out + " " + s).trim(); }
  return out || text.slice(0, limit);
}

export function reviewCoverLetter(text: string, keywords: string[]) {
  const sents = text.split(/(?<=[.!?다])\s+/).filter(Boolean);
  const dup: string[] = [];
  sents.forEach((s, i) => sents.slice(i + 1).forEach((t) => { const a = s.replace(/\s/g, "").slice(0, 14); if (a.length > 8 && t.replace(/\s/g, "").includes(a)) dup.push(s); }));
  const leaps = sents.filter((s) => /(따라서|그러므로|결국|당연히)/.test(s) && !/(결과|때문|근거|수치|%)/.test(s));
  const hype = findHype(text);
  const hits = keywords.filter((k) => text.includes(k));
  return {
    duplicates: [...new Set(dup)],
    leaps,
    hype,
    relevance: { hits, missing: keywords.filter((k) => !hits.includes(k)), score: keywords.length ? Math.round((hits.length / keywords.length) * 100) : 0 },
  };
}

export function changeTone(text: string, tone: Tone) {
  if (tone === "간결한") return text.replace(/무엇보다 /g, "").replace(/\s*라는 성과를 만들었습니다/g, "의 성과를 냈습니다").replace(/늘 기다려 왔습니다/g, "준비했습니다");
  if (tone === "논리적인") return text.replace(/소중히 여겨 온 것은/g, "핵심 원칙은").replace(/의미가 컸습니다/g, "재현 가능한 방법을 남겼습니다");
  if (tone === "열정적인") return text.replace(/기여하겠습니다/g, "가장 먼저 움직이며 기여하겠습니다");
  return text;
}
