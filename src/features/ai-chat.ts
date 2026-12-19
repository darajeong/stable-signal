import type { ChatMessage, UserData } from "@/stores/data";
import { COMPANIES, FINANCIALS, ratios } from "@/mocks/companies";
import { JOBS, currentVersion } from "@/mocks/jobs";
import { matchJob } from "@/features/analysis";
import { findHype, rephrase } from "@/features/resume";
import { QUESTIONS } from "@/mocks/interview";
import { ROLES } from "@/mocks/roles";
import { dday, fromNow, uid } from "@/lib/utils";
import { DRAFT_TAG, missingFields } from "@/features/projects-from-docs";
import { compLabel } from "@/mocks/competencies";

export interface ChatContext {
  kind: "home" | "company" | "job" | "document" | "workspace" | "interview" | "fortune" | "career" | "jobsearch" | "self" | "general";
  label: string;
  tone: string;
  companyId?: string;
  jobId?: string;
  appId?: string;
}

export function contextFromPath(path: string, data?: UserData): ChatContext {
  const m = (re: RegExp) => path.match(re)?.[1];
  const coId = m(/^\/companies\/([^/]+)/);
  const jobId = m(/^\/jobs\/([^/]+)\/(?:preview|match)/);
  const appId = m(/^\/applications\/(app-[^/]+)/);
  if (appId) {
    const app = data?.applications.find((a) => a.id === appId);
    const co = COMPANIES.find((c) => c.id === app?.companyId);
    const job = JOBS.find((j) => j.id === app?.jobId);
    return { kind: "workspace", label: `${co?.name ?? ""} · ${job?.title ?? "지원 건"}`, tone: "커리어 매니저", companyId: co?.id, jobId: job?.id, appId };
  }
  if (coId) { const co = COMPANIES.find((c) => c.id === coId); return { kind: "company", label: `${co?.name ?? coId} 기업 분석`, tone: "애널리스트", companyId: coId }; }
  if (jobId) { const j = JOBS.find((x) => x.id === jobId); const co = COMPANIES.find((c) => c.id === j?.companyId); return { kind: "job", label: `${co?.name} · ${j?.title}`, tone: "커리어 선배", jobId, companyId: co?.id }; }
  if (path.startsWith("/studio")) return { kind: "document", label: "경력기술서 편집 중", tone: "헤드헌터", jobId: "lg-tvod", companyId: "lg" };
  if (path.startsWith("/interview")) return { kind: "interview", label: "면접 준비", tone: "면접 코치" };
  if (path.startsWith("/my/fortune")) return { kind: "fortune", label: "오늘의 면접 운세", tone: "유쾌한 친구" };
  if (path.startsWith("/dashboard")) return { kind: "home", label: "홈 브리핑", tone: "커리어 선배" };
  // 메뉴 개편 뒤 화면들: 화면 이름을 그대로 맥락으로 쓴다
  if (path.startsWith("/career/projects")) return { kind: "career", label: "프로젝트 보관함", tone: "헤드헌터" };
  if (path.startsWith("/career/documents")) return { kind: "career", label: "자료 등록", tone: "헤드헌터" };
  if (path.startsWith("/career")) return { kind: "career", label: "내 프로필", tone: "커리어 선배" };
  if (path.startsWith("/jobs/history")) return { kind: "jobsearch", label: "분석 기록", tone: "커리어 선배" };
  if (path.startsWith("/jobs/recommendations")) return { kind: "jobsearch", label: "추천 직무", tone: "커리어 선배" };
  if (path.startsWith("/jobs/analyze")) return { kind: "jobsearch", label: "공고 분석", tone: "커리어 선배" };
  if (path.startsWith("/jobs")) return { kind: "jobsearch", label: "공고 검색", tone: "커리어 선배" };
  if (path.startsWith("/my/strengths")) return { kind: "self", label: "강점과 약점 분석", tone: "솔직한 전문가" };
  if (path.startsWith("/my/values")) return { kind: "self", label: "가치관 탐색", tone: "따뜻한 선배" };
  if (path.startsWith("/companies")) return { kind: "general", label: "기업 탐색", tone: "애널리스트" };
  if (path.startsWith("/applications")) return { kind: "home", label: "지원 현황", tone: "커리어 매니저" };
  if (path.startsWith("/inbox")) return { kind: "home", label: "알림·승인", tone: "커리어 매니저" };
  if (path.startsWith("/settings")) return { kind: "general", label: "환경설정", tone: "커리어 선배" };
  return { kind: "general", label: "Stable Signal", tone: "커리어 선배" };
}

export function suggestions(ctx: ChatContext): string[] {
  switch (ctx.kind) {
    case "home": return ["오늘 해야 할 일 정리해줘", "LG전자 공고 뭐가 바뀌었어?", "보류된 항목은 왜 보류됐어?"];
    case "company": return ["이 회사는 왜 지금 채용할까?", "최근 실적을 3줄로 요약해줘", "면접에서 쓸 재무 인사이트 알려줘"];
    case "job": return ["나와의 적합도 알려줘", "부족한 역량은 뭐야?", "이 직무 팀장의 고민은?"];
    case "document": return ["제휴마케팅 직무에 맞게 요약문 수정해줘", "과장된 표현을 찾아줘", "이 문장의 근거를 보여줘", "성과 중심으로 정리해 줘"];
    case "workspace": return ["이 지원 건 다음 할 일은?", "공고 변경 요약해줘", "예상 면접 질문 3개"];
    case "interview": return ["예상 질문 3개 뽑아줘", "1분 자기소개 피드백해줘", "압박 질문 대비법"];
    case "fortune": return ["오늘 면접 잘 볼 수 있을까?", "긴장 풀리는 팁"];
    case "career": return ["확인 필요한 프로젝트 알려줘", "정량 성과가 없는 프로젝트는?", "어떤 프로젝트를 빼면 좋을까?"];
    case "jobsearch": return ["최근 분석한 공고 정리해줘", "저장한 공고 마감 알려줘", "내 경험에 맞는 공고 추천해줘"];
    case "self": return ["내 강점을 면접 답변으로 바꿔줘", "약점은 어떻게 말하면 좋을까?", "내 가치관에 맞는 회사는?"];
    default: return ["무엇을 할 수 있어?", "오늘 해야 할 일 정리해줘"];
  }
}

const msg = (text: string, extra?: Partial<ChatMessage>): ChatMessage => ({ id: uid("msg"), role: "assistant", text, at: new Date().toISOString(), ...extra });

export function respond(input: string, ctx: ChatContext, data: UserData, userName: string): ChatMessage {
  const t = input.trim();
  const first = userName.slice(1);
  const pending = data.approvals.filter((a) => a.status === "대기");
  const holds = data.runs.filter((r) => r.decision === "HOLD").slice(0, 3);

  const special = respondByScreen(t, ctx, data, first);
  if (special) return special;
  if (/할\s?일|브리핑|오늘/.test(t) && !/운세|면접 잘/.test(t)) {
    return msg(`${first}님, 오늘 정리해 드릴게요.\n\n• 검토할 작업 ${pending.length}건 — ${pending.map((p) => p.title.split(" · ")[0]).join(", ") || "없음"}\n• 확인이 필요한 항목 ${holds.length}건\n• 다가오는 일정: ${data.calendar.slice().sort((a, b) => a.date.localeCompare(b.date)).filter((c) => c.date >= new Date().toISOString().slice(0, 10)).slice(0, 2).map((c) => `${c.title}(${c.date.slice(5)})`).join(", ")}\n\n가장 먼저 LG전자 경력기술서 수정안을 확인해 보시는 걸 추천해요. 마감이 가장 가깝고 필수요건이 바뀌었거든요.`, { tone: "커리어 선배", evidence: [{ label: "승인 요청 보기", href: "/inbox?tab=approvals" }, { label: "처리 기록", href: "/inbox?tab=activity" }] });
  }
  if (/보류|HOLD|왜 멈/.test(t)) {
    return msg(holds.length ? holds.map((h) => `• ${h.title}: ${h.reason}`).join("\n") + "\n\n필요한 정보를 채워 주시면 다시 판단할게요. 근거 재검색은 공고당 최대 2회로 제한하고 있어요." : "현재 보류된 항목은 없어요.", { tone: "커리어 매니저", evidence: holds.map((h) => ({ label: "실행 기록", href: `/inbox?tab=activity&run=${h.id}` })) });
  }
  if (/바뀌|변경|정정/.test(t)) {
    const jobId = ctx.jobId ?? "lg-tvod";
    const v = data.jobVersions[jobId]?.slice(-1)[0];
    return msg(v?.changeNote ? `최신 공고(v${v.version}) 기준 변경사항이에요.\n\n${v.changeNote}\n\n변경된 필수사항과 연결되는 프로젝트는 '고객 구매 데이터 분석 기반 리타겟팅 개선'이 가장 강해요(전환율 3.1% → 5.5%).` : "확인된 변경사항이 없어요.", { tone: "커리어 매니저", evidence: [{ label: "변경 전후 비교", href: `/applications/app-dara-${jobId}?tab=posting` }] });
  }
  if (/적합|맞아|매칭/.test(t) && (ctx.jobId || ctx.kind === "job")) {
    const job = JOBS.find((j) => j.id === (ctx.jobId ?? "lg-tvod"))!;
    const m = matchJob({ jobId: job.id, userId: data.userId, roleKey: job.roleKey, version: currentVersion(job), projects: data.projects, profile: data.profile });
    return msg(`필수요건 ${m.requiredTotal}개 중 ${m.requiredMet}개에 근거가 확인돼요.\n\n강점: ${m.topProjects.slice(0, 2).map((x) => x.project.name).join(", ")}\n확인 필요: ${m.toConfirm.slice(0, 2).join(" / ") || "없음"}\n\n합격 가능성은 근거 없이 숫자로 말씀드리지 않을게요. 대신 요건별 근거를 화면에서 확인해 보세요.`, { tone: "커리어 선배", evidence: [{ label: "적합도 상세", href: `/jobs/${job.id}/match` }] });
  }
  if (/부족|약점|보완/.test(t)) {
    const job = JOBS.find((j) => j.id === (ctx.jobId ?? "lg-tvod"))!;
    const m = matchJob({ jobId: job.id, userId: data.userId, roleKey: job.roleKey, version: currentVersion(job), projects: data.projects, profile: data.profile });
    return msg(`솔직하게 말씀드리면 ${[...m.gaps, ...m.toConfirm].slice(0, 3).map((g) => `'${g}'`).join(", ") || "뚜렷한 공백은 없어요"} 부분이 약해 보여요.\n\n없는 경험을 만들기보다는, 관련 경험의 역할과 결과물을 보강하는 방향을 추천해요.`, { tone: "솔직한 전문가" });
  }
  if (/팀장|고민/.test(t)) {
    const job = JOBS.find((j) => j.id === (ctx.jobId ?? "lg-tvod"))!;
    return msg(`[AI 추론] ${ROLES[job.roleKey].concerns.slice(0, 3).map((c) => `• ${c.concern} → 원하는 역량: ${c.wants}`).join("\n")}\n\n공개 자료로 확인된 내용이 아니라 직무 특성에서 추론한 내용이에요.`, { tone: "커리어 선배", evidence: [{ label: "현직자의 시선", href: `/jobs/${job.id}/preview?tab=leader` }] });
  }
  if (/채용할까|왜 지금/.test(t) && ctx.companyId) {
    const co = COMPANIES.find((c) => c.id === ctx.companyId)!;
    return msg(co.hiringThemes.map((h) => `• ${h.change} → ${h.need} → 전략: ${h.strategy}\n  (근거: ${h.source})`).join("\n"), { tone: "애널리스트", evidence: [{ label: "기업 분석", href: `/companies/${co.id}?tab=recruit` }] });
  }
  if (/실적|재무|매출|인사이트/.test(t)) {
    const co = COMPANIES.find((c) => c.id === (ctx.companyId ?? "lg"))!;
    const fs = FINANCIALS[co.id];
    const y = fs.years[4], p = fs.years[3];
    const r = ratios(y, p);
    return msg(`[모의 데이터 기준] ${co.name} 2025년\n• 매출 ${y.revenue.toLocaleString()}억원 (전년 대비 ${r.growth.toFixed(1)}%)\n• 영업이익률 ${r.opMargin.toFixed(1)}% (전년 ${((p.operatingIncome / p.revenue) * 100).toFixed(1)}%)\n• 부채비율 ${r.debtRatio.toFixed(0)}%\n\n면접 포인트: 매출보다 수익성 변화를 짚고, 지원 직무가 수익성 개선에 어떻게 기여할지 연결해 보세요.`, { tone: "애널리스트", evidence: [{ label: "재무 분석", href: `/companies/${co.id}/finance` }] });
  }
  if (/과장/.test(t)) {
    const res = data.resumes[1] ?? data.resumes[0];
    const plain = res.html.replace(/<[^>]+>/g, " ");
    const h = findHype(plain);
    return msg(h.length ? `과장으로 읽힐 수 있는 표현을 찾았어요: ${h.map((x) => `'${x}'`).join(", ")}\n근거 수치로 바꾸거나 삭제하는 것을 추천해요.` : "현재 문서에서 과장으로 읽힐 만한 표현은 찾지 못했어요. 대신 '매출 성장에 기여' 같은 추상 표현은 수치로 바꾸면 더 좋아요.", { tone: "헤드헌터" });
  }
  if (/근거/.test(t)) {
    const p = data.projects.find((x) => x.id === "p-ott") ?? data.projects[0];
    return msg(`'${p.quantitative[0]}' 문장의 근거예요.\n• 프로젝트: ${p.name}\n• 과정: ${p.process}\n• 연결 자료: ${p.evidence.join(", ") || "없음"}`, { tone: "헤드헌터", evidence: [{ label: "프로젝트 보관함", href: "/career/projects" }] });
  }
  if (/수정|바꿔|표현|정리|요약문/.test(t) && ctx.kind === "document") {
    const style = /컨설팅/.test(t) ? "컨설팅" : /성과/.test(t) ? "성과 중심" : /간결|짧게/.test(t) ? "간결" : /전문/.test(t) ? "전문적" : "직무 맞춤";
    const base = "콘텐츠 플랫폼에서 CP 제휴와 고객 데이터 분석을 결합해 TVOD 매출을 38% 성장시킨 6년 차 제휴마케터입니다.";
    const out = rephrase(base, style as "전문적");
    return msg(`'${style}' 기준으로 다듬었어요.\n\n"${out}"\n\n실제 등록된 프로젝트 수치만 사용했어요.`, { tone: "헤드헌터", actions: [{ label: "현재 문서에 반영", kind: "apply", payload: out }] });
  }
  if (/질문|면접/.test(t) && !/운세|잘 볼/.test(t)) {
    const qs = QUESTIONS.filter((q) => !ctx.companyId || q.companyId === ctx.companyId || !q.companyId).slice(0, 3);
    return msg(`실전 질문 3개 드릴게요.\n${qs.map((q, i) => `${i + 1}. ${q.question}\n   의도: ${q.intent}`).join("\n")}\n\n답변은 결론 → 근거(수치) → 배운 점 순서로 1분 안에 해보세요.`, { tone: "면접 코치", evidence: [{ label: "예상 질문 전체", href: "/interview/questions" }, { label: "모의 면접 시작", href: "/interview/practice" }] });
  }
  if (/자기소개/.test(t)) return msg("1분 자기소개는 ① 한 문장 정체성 ② 대표 성과 1개(수치) ③ 지원 직무와의 연결 순서가 좋아요. 모의 면접에서 녹음하듯 텍스트로 써보시면 구조를 피드백해 드릴게요.", { tone: "면접 코치", evidence: [{ label: "모의 면접", href: "/interview/practice" }] });
  if (/압박/.test(t)) return msg("압박 질문은 내용보다 태도를 봐요. ① 질문 인정 ② 사실 기반 반박 ③ 배운 점으로 마무리. 방어적인 어조만 피하면 절반은 성공이에요.", { tone: "면접 코치" });
  if (/운세|잘 볼|긴장/.test(t)) return msg("오늘의 별자리는 당신 편이에요 ✦ 재미로 보는 운세지만, 준비한 수치 3개를 외워 두면 운도 따라와요. 4초 들이쉬고 4초 내쉬는 호흡도 잊지 마세요!", { tone: "유쾌한 친구", evidence: [{ label: "오늘의 운세", href: "/my/fortune" }] });
  if (/다음 할 일/.test(t)) return msg("이 지원 건은 ① 수정안 검토 → ② 포트폴리오(선택) 첨부 여부 결정 → ③ 지원서 최종 확인 순서로 진행하면 돼요. 실제 지원은 Stable Signal이 대신 하지 않아요.", { tone: "커리어 매니저" });
  return msg(`${first}님, 저는 공고 변화 감지, 직무·기업 분석, 경력기술서 수정, 면접 준비를 도와드릴 수 있어요. 지금 보고 계신 '${ctx.label}' 맥락에서 아래 추천 질문으로 시작해 보세요.\n\n(현재는 규칙 기반 Mock 응답이며, 실제 LLM 연결 시 LangGraph 에이전트로 교체됩니다.)`, { tone: ctx.tone });
}

/** 메뉴 개편 뒤 화면별 답: 내 프로젝트·분석 기록·저장한 공고처럼 실제로 저장된 데이터만 읽어서 답한다 */
function respondByScreen(t: string, ctx: ChatContext, data: UserData, first: string): ChatMessage | null {
  const applied = data.projects.filter((p) => !p.archived);
  const toProjects = [{ label: "프로젝트 보관함", href: "/career/projects" }];

  if (ctx.kind === "career" || /프로젝트/.test(t)) {
    if (/확인 필요|채워/.test(t)) {
      const list = applied.filter((p) => p.aiTags.includes(DRAFT_TAG) && missingFields(p).length);
      return msg(list.length
        ? `자료에서 만든 프로젝트 중 ${list.length}개는 아직 채울 칸이 있어요.\n\n${list.slice(0, 5).map((p) => `• ${p.name} — 빠진 칸: ${missingFields(p).join(", ")}`).join("\n")}\n\n특히 '수행 역할'은 면접에서 가장 먼저 묻는 부분이라, 역할부터 채우는 걸 추천해요.`
        : "확인이 필요한 프로젝트는 없어요. 자료 등록에서 새 자료를 올리고 '프로젝트 만들기'를 누르면 여기에 초안이 생겨요.", { tone: "헤드헌터", evidence: toProjects });
    }
    if (/정량|숫자|수치/.test(t)) {
      const list = applied.filter((p) => !p.quantitative.length);
      return msg(list.length
        ? `적용한 프로젝트 ${applied.length}개 중 ${list.length}개는 숫자로 된 성과가 없어요.\n\n${list.slice(0, 5).map((p) => `• ${p.name}`).join("\n")}\n\n없는 숫자를 만들 필요는 없어요. 기간 단축, 처리 건수, 참여 인원처럼 실제로 셀 수 있는 것부터 적어 보세요.`
        : `적용한 프로젝트 ${applied.length}개 모두 숫자 성과가 있어요. 좋아요!`, { tone: "헤드헌터", evidence: toProjects });
    }
    if (/빼면|제외|적용 안/.test(t)) {
      const weak = applied.filter((p) => (!p.quantitative.length && !p.evidence.length) || (!p.role && !p.outcome));
      return msg(weak.length
        ? `근거나 성과가 약해서 적합도 분석을 흐릴 수 있는 프로젝트예요.\n\n${weak.slice(0, 5).map((p) => `• ${p.name} — ${!p.role ? "역할 없음" : !p.quantitative.length ? "숫자 성과 없음" : "근거 자료 없음"}`).join("\n")}\n\n보관함에서 '적용 안 함'으로 빼도 지워지지 않고, 언제든 다시 적용할 수 있어요.`
        : "지금 적용한 프로젝트는 모두 근거나 성과가 있어요. 굳이 뺄 프로젝트는 없어 보여요.", { tone: "솔직한 전문가", evidence: toProjects });
    }
  }

  if (ctx.kind === "jobsearch" || /분석 기록|저장한 공고/.test(t)) {
    if (/최근|분석한|기록/.test(t)) {
      const recent = [...(data.jobHistory ?? [])].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 4);
      return msg(recent.length
        ? `최근 분석한 공고예요.\n\n${recent.map((r) => `• ${r.companyName} · ${r.title} — 필수요건 ${r.requiredTotal}개 중 ${r.requiredMet}개 근거 확인 (${fromNow(r.at)})`).join("\n")}\n\n분석 기록에서 카드를 누르면 바로 직무 체험이 열려요.`
        : "아직 분석한 공고가 없어요. 공고 검색에서 공고를 열거나, 공고 분석에 JD를 붙여넣으면 자동으로 기록돼요.", { tone: "커리어 선배", evidence: [{ label: "분석 기록", href: "/jobs/history" }] });
    }
    if (/마감/.test(t)) {
      const saved = data.favoriteJobs.map((id) => JOBS.find((j) => j.id === id)).filter(Boolean).map((j) => ({ j: j!, v: currentVersion(j!) })).sort((a, b) => a.v.deadline.localeCompare(b.v.deadline));
      return msg(saved.length
        ? `저장한 공고의 마감 순서예요.\n\n${saved.map(({ j, v }) => `• ${COMPANIES.find((c) => c.id === j.companyId)?.name} · ${v.title} — ${dday(v.deadline)}`).join("\n")}\n\n마감이 가까운 공고부터 적합도 분석을 확인해 보세요.`
        : "저장한 공고가 없어요. 공고 카드나 분석 결과에서 '저장하기'를 누르면 마감도 같이 챙겨 드릴게요.", { tone: "커리어 매니저", evidence: [{ label: "분석 기록", href: "/jobs/history" }] });
    }
    if (/추천|맞는/.test(t)) {
      const ranked = JOBS.map((j) => ({ j, m: matchJob({ jobId: j.id, userId: data.userId, roleKey: j.roleKey, version: currentVersion(j), projects: data.projects, profile: data.profile }) }))
        .filter((x) => x.m.requiredTotal > 0)
        .sort((a, b) => b.m.requiredMet / b.m.requiredTotal - a.m.requiredMet / a.m.requiredTotal || b.m.requiredMet - a.m.requiredMet)
        .slice(0, 3);
      return msg(`적용한 프로젝트 ${applied.length}개로 필수요건 근거가 가장 많이 확인되는 공고예요.\n\n${ranked.map(({ j, m }) => `• ${COMPANIES.find((c) => c.id === j.companyId)?.name} · ${currentVersion(j).title} — ${m.requiredMet}/${m.requiredTotal} (${ROLES[j.roleKey].name})`).join("\n")}\n\n합격 가능성이 아니라 '내 자료로 증명할 수 있는 요건' 기준이에요.`,
        { tone: "커리어 선배", evidence: ranked.slice(0, 2).map(({ j }) => ({ label: `${COMPANIES.find((c) => c.id === j.companyId)?.name} 적합도`, href: `/jobs/${j.id}/match` })) });
    }
  }

  if (ctx.kind === "self") {
    if (/강점/.test(t)) {
      const count = new Map<string, number>();
      applied.forEach((p) => p.competencies.forEach((c) => count.set(c, (count.get(c) ?? 0) + 1)));
      const top = [...count.entries()].sort((a, b) => b[1] - a[1]).slice(0, 2).map(([k]) => k);
      const proof = (k: string) => applied.find((p) => p.competencies.includes(k as never) && p.quantitative.length);
      if (!top.length) return msg("적용한 프로젝트가 없어서 강점을 근거로 말씀드리기 어려워요. 프로젝트 보관함에서 프로젝트를 적용해 주세요.", { evidence: toProjects });
      return msg(`프로젝트에서 가장 자주 쓰인 역량은 ${top.map((k) => `'${compLabel(k as never)}'`).join(", ")}이에요. 면접 답변으로 바꾸면:\n\n"제 강점은 ${compLabel(top[0] as never)}입니다. ${proof(top[0])?.name ?? "관련 프로젝트"}에서 ${proof(top[0])?.quantitative[0] ?? "성과"}를 만들었고, 이 경험을 지원 직무에서도 바로 쓸 수 있습니다."\n\n결론 → 근거(숫자) → 직무 연결 순서로 30초 안에 말해 보세요.`, { tone: "솔직한 전문가", evidence: toProjects });
    }
    if (/약점/.test(t)) {
      return msg(`약점은 '사실 → 보완 행동 → 지금의 결과' 세 마디로 말하면 좋아요.\n\n예: "완벽하게 하려다 시간이 오래 걸리는 편이었습니다. 그래서 작업마다 마감 전 중간 점검 시간을 정해 두었고, 최근 프로젝트는 일정 안에 마쳤습니다."\n\n약점을 강점처럼 포장하면 오히려 신뢰가 떨어져요. 강점과 약점 분석에 평소 생각을 적어 주시면 내 말투로 정리해 드려요.`, { tone: "솔직한 전문가", evidence: [{ label: "강점과 약점 분석", href: "/my/strengths" }] });
    }
    if (/가치관|회사/.test(t)) {
      const answered = data.valueAnswers.filter((a) => !a.skipped).length;
      const favs = data.favoriteCompanies.map((id) => COMPANIES.find((c) => c.id === id)?.name).filter(Boolean);
      return msg(data.valueKeywords.length
        ? `${first}님의 핵심 가치관은 ${data.valueKeywords.map((k) => `'${k}'`).join(", ")}이에요. 관심 기업(${favs.join(", ") || "없음"})의 채용 배경과 함께 비교해 보면 판단이 쉬워져요.`
        : `가치관 질문 30개 중 ${answered}개에 답하셨어요. 답이 쌓이면 핵심 가치관 후보를 뽑아 관심 기업(${favs.join(", ") || "없음"})과 비교해 드릴게요.`, { tone: "따뜻한 선배", evidence: [{ label: "가치관 탐색", href: "/my/values" }] });
    }
  }
  return null;
}
