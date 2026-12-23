import { fixJosa } from "@/lib/josa";
import type { InterviewQuestion, Project } from "@/types";

export function pickProject(q: InterviewQuestion, projects: Project[]) {
  return projects.find((p) => p.id === q.projectId && !p.archived) ?? projects.filter((p) => !p.archived && p.quantitative.length).find((p) => q.keywords.some((k) => (p.name + p.aiTags.join() + p.quantitative.join()).includes(k))) ?? projects.filter((p) => !p.archived && p.quantitative.length)[0];
}

/** 질문별 답변 세트 — 등록된 프로젝트 사실로만 구성 */
export function buildAnswers(q: InterviewQuestion, projects: Project[]) {
  const p = pickProject(q, projects);
  if (!p) return null;
  const metric = p.quantitative[0] ?? p.outcome;
  const s20 = `결론부터 말씀드리면, ${p.name}에서 ${metric}의 성과를 낸 경험이 이 질문의 답입니다.`;
  const s30 = fixJosa(`${s20} 당시 ${p.problem.split(/[,.]/)[0]} 문제가 있었고, 저는 ${p.role.split(/[,·]/)[0]}을(를) 맡았습니다.`);
  const m1 = fixJosa(`${s30} ${p.process}. 그 결과 ${p.quantitative.join(", ") || p.outcome}을(를) 달성했습니다. 이 경험으로 ${q.intent.replace(/·/g, "과 ")} 역량을 증명할 수 있다고 생각합니다.`);
  const m2 = `${m1} 다시 한다면 ${p.qualitative[0] ? `'${p.qualitative[0]}'의 경험을 살려 ` : ""}초기 단계에서 성과 기준을 더 일찍 합의하겠습니다. 지원 직무에서도 같은 방식으로 파트너·유관부서와 기준을 먼저 맞추고 실행하겠습니다.`;
  return {
    project: p,
    s20, s30, m1, m2,
    star: { S: p.problem, T: p.purpose, A: `${p.role} — ${p.process}`, R: p.quantitative.join(", ") || p.outcome },
    keywords: [...q.keywords.slice(0, 3), ...p.quantitative.slice(0, 2)],
  };
}

export function scoreAnswer(answer: string, q: InterviewQuestion, secs: number) {
  const feedback: string[] = [];
  const nums = (answer.match(/\d[\d,.]*\s?(%|%p|명|건|배|시간|억|만)/g) || []).length;
  const star = ["상황", "문제", "역할", "결과", "그래서", "때문", "결론"].filter((w) => answer.includes(w)).length;
  const kw = q.keywords.filter((k) => answer.includes(k)).length;
  const len = answer.replace(/\s/g, "").length;
  let score = 40;
  score += Math.min(20, nums * 8); if (!nums) feedback.push("성과를 숫자로 1개 이상 말해 보세요.");
  score += Math.min(20, star * 5); if (star < 2) feedback.push("결론 → 근거 → 결과 순서가 보이도록 구조화해 보세요.");
  score += Math.min(10, kw * 5); if (!kw) feedback.push(`질문 의도(${q.intent}) 키워드를 직접 언급하면 좋아요.`);
  if (len < 80) { score -= 10; feedback.push("답변이 짧아요. 30초 분량(약 120자)을 목표로 해 보세요."); }
  if (len > 600) { score -= 5; feedback.push("2분을 넘기지 않도록 핵심만 남겨 보세요."); }
  if (secs > 150) feedback.push("답변 시간이 길었어요. 1분 버전을 먼저 연습해 보세요.");
  if (/열심히|최선을/.test(answer)) feedback.push("'열심히·최선' 같은 추상 표현 대신 행동을 말해 보세요.");
  if (!feedback.length) feedback.push("구조와 근거가 잘 갖춰진 답변이에요.");
  return { score: Math.max(0, Math.min(100, score)), feedback };
}
