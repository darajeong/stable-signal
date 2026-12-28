import { callName } from "@/lib/my-workspace";
import { seoulDay } from "@/lib/schedule";
import type { ChatMessage, UserData } from "@/stores/data";
import { COMPANIES } from "@/mocks/companies";
import { JOBS, currentVersion } from "@/mocks/jobs";
import { matchJob } from "@/features/analysis";
import { coverLetterJob } from "@/features/cover-letter";
import { journeyFor, tailoredQuestions, withJob } from "@/features/job-journey";
import { latestVersion } from "@/features/agent/engine";
import { findHype, htmlToBlocks } from "@/features/resume";
import { ROLES } from "@/mocks/roles";
import { dday, fromNow, uid } from "@/lib/utils";
import { docHref } from "@/features/rag/docs";
import { arrange, todayItems, todayLine } from "@/features/today";
import type { RagAnswer } from "@/features/rag/client";
import { DRAFT_TAG, missingFields } from "@/features/projects-from-docs";
import { topRecommended } from "@/features/job-recommend";

export interface ChatContext {
  kind: "home" | "company" | "job" | "document" | "workspace" | "interview" | "fortune" | "career" | "jobsearch" | "self" | "general";
  label: string;
  tone: string;
  companyId?: string;
  jobId?: string;
  appId?: string;
  documentId?: string;
  channel?: "resume" | "cover-letter" | "documents";
}

export function contextFromPath(path: string, data?: UserData, query = new URLSearchParams()): ChatContext {
  const coId = path.match(/^\/companies\/([^/]+)/)?.[1];
  const jobId = path.match(/^\/jobs\/([^/]+)(?:\/|$)/)?.[1];
  const appId = path.match(/^\/applications\/(app-[^/]+)/)?.[1] ?? query.get("app");
  const app = data?.applications?.find((a) => a.id === appId);
  const letter = data?.coverLetters?.find((item) => item.id === query.get("id"));
  const resume = data?.resumes?.find((item) => item.id === query.get("doc"));
  const docJob = letter ? coverLetterJob(letter)?.id : resume?.jobId;
  const requested = JOBS.find((item) => item.id === (app?.jobId ?? docJob ?? query.get("job") ?? jobId));
  const job = coId && requested?.companyId !== coId ? undefined : requested;
  const company = COMPANIES.find((item) => item.id === (coId ?? job?.companyId ?? query.get("company")));
  const title = job && data?.jobVersions ? latestVersion(data, job.id)?.title ?? job.title : job?.title;
  const identity = app?.posting ? `${app.posting.company} · ${app.posting.title}` : [company?.name, title].filter(Boolean).join(" · ");
  const scoped = { companyId: company?.id, jobId: job?.id, appId: app?.id };
  if (app) return { ...scoped, kind: "workspace", label: identity || "지원 건", tone: "커리어 매니저" };
  if (coId && company) return { ...scoped, kind: "company", label: [identity, "기업 분석"].filter(Boolean).join(" · "), tone: "애널리스트" };
  if (job && path.startsWith("/jobs/")) return { ...scoped, kind: "job", label: identity, tone: "커리어 선배" };
  if (path.startsWith("/studio")) {
    const channel = path.includes("/resume") ? "resume" : path.includes("/cover-letter") ? "cover-letter" : "documents";
    const name = channel === "resume" ? "경력기술서" : channel === "cover-letter" ? "자기소개서" : "지원서 작성";
    return { ...scoped, channel, documentId: letter?.id ?? resume?.id, kind: "document", label: [identity, name].filter(Boolean).join(" · "), tone: "헤드헌터" };
  }
  if (path.startsWith("/interview")) return { ...scoped, kind: "interview", label: [identity, "면접 준비"].filter(Boolean).join(" · "), tone: "면접 코치" };
  if (path.startsWith("/my/fortune")) return { kind: "fortune", label: "오늘의 면접 운세", tone: "유쾌한 친구" };
  if (path.startsWith("/dashboard")) return { kind: "home", label: "홈 브리핑", tone: "커리어 선배" };
  // 메뉴 개편 뒤 화면들: 화면 이름을 그대로 맥락으로 쓴다
  if (path.startsWith("/career/experience")) return { kind: "career", label: "내 경험", tone: "헤드헌터" };
  if (path.startsWith("/career")) return { kind: "career", label: "내 프로필", tone: "커리어 선배" };
  if (path.startsWith("/jobs/history")) return { kind: "jobsearch", label: "관심 공고", tone: "커리어 선배" };
  if (path.startsWith("/jobs/analyze")) return { kind: "jobsearch", label: "공고 직접 분석", tone: "커리어 선배" };
  if (path.startsWith("/jobs")) return { kind: "jobsearch", label: "공고 검색", tone: "커리어 선배" };
  if (path.startsWith("/my/strengths")) return { kind: "self", label: "강점과 약점 분석", tone: "솔직한 전문가" };
  if (path.startsWith("/my/company-fit")) return { ...scoped, kind: "self", label: [identity, "기업 궁합"].filter(Boolean).join(" · "), tone: "커리어 선배" };
  if (path.startsWith("/my/values")) return { kind: "self", label: "가치관 탐색", tone: "따뜻한 선배" };
  if (path.startsWith("/companies")) return { kind: "general", label: "기업 검색", tone: "애널리스트" };
  if (path.startsWith("/applications")) return { kind: "home", label: "지원 현황", tone: "커리어 매니저" };
  if (path.startsWith("/inbox")) return { kind: "home", label: "받은 알림", tone: "커리어 매니저" };
  if (path.startsWith("/settings")) return { kind: "general", label: "환경설정", tone: "커리어 선배" };
  return { kind: "general", label: "Stable Signal", tone: "커리어 선배" };
}

export function suggestions(ctx: ChatContext): string[] {
  switch (ctx.kind) {
    case "home": return ctx.label === "홈 브리핑"
      ? ["오늘 해야 할 일 정리해줘", "내 경력에서 가장 큰 성과가 뭐야?", "내 경험과 맞는 추천 직무 뭐 있어?", "내일 오후 1시에 자소서 제출 알려줘"]
      : ["오늘 해야 할 일 정리해줘", "LG전자 공고 뭐가 바뀌었어?", "보류된 항목은 왜 보류됐어?", "내일 오후 1시에 자소서 제출 알려줘"];
    case "company": return ["이 회사는 왜 지금 채용할까?", "최근 실적을 3줄로 요약해줘", "면접에서 쓸 재무 인사이트 알려줘"];
    case "job": return ["나와의 적합도 알려줘", "이 공고 변경 요약해줘", "부족한 역량은 뭐야?", "이 공고의 예상 면접 질문 3개"];
    case "document": return ctx.jobId
      ? ["이 공고의 지원서에 쓸 근거를 보여줘", "과장된 표현을 찾아줘", "이 지원서에서 근거 없는 문장 찾아줘", "성과 중심으로 정리해 줘"]
      : ["과장된 표현을 찾아줘", "이 지원서에서 근거 없는 문장 찾아줘", "최근 저장한 지원서 어디서 봐?", "내 경험에 맞는 공고 추천해줘"];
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

/**
 * 이 브라우저에 저장된 기록만 세거나 정리하면 되는 질문에 바로 답한다(할 일, 보류, 마감, 최근 분석, 빠진 칸).
 * 내 경험·공고·기업 내용을 묻는 나머지 질문은 null을 돌려주고, 서버가 자료에서 찾아 답한다(features/rag).
 */
export function respond(input: string, ctx: ChatContext, data: UserData, userName: string): ChatMessage | null {
  const t = input.trim();
  const first = callName(userName);
  const holds = data.runs.filter((r) => r.decision === "HOLD").slice(0, 3);

  const special = respondByScreen(t, ctx, data);
  if (special) return special;
  const recorded = respondByJob(t, ctx, data);
  if (recorded) return recorded;
  if (/(지원서|문서).{0,8}어디/.test(t)) return msg("문서 보관함에서 공고별 저장본을 확인할 수 있어요.", { tone: "커리어 매니저", evidence: [{ label: "문서 보관함", href: "/studio/documents" }] });
  if (/오늘.{0,8}(할\s?일|일정|브리핑)|할\s?일.{0,4}정리/.test(t)) {
    // 홈의 '오늘 할 일'과 같은 목록, 같은 순서로 답한다
    const saved = data.today?.day === seoulDay() ? data.today : undefined;
    const rows = arrange(todayItems(data), saved).filter((x) => !saved?.done.includes(x.id));
    const list = rows.slice(0, 6).map((x, n) => `${n + 1}. ${x.when ? `[${x.when}] ` : ""}${x.title}\n   ${x.todo}`).join("\n");
    return msg(`${first}님, ${rows.length ? `오늘 챙길 일은 ${rows.length}건이에요. ` : ""}${todayLine(rows, saved).text}${list ? `\n\n${list}` : ""}${rows.length > 6 ? `\n그 밖에 ${rows.length - 6}건` : ""}`,
      { tone: "커리어 선배", evidence: [...(rows[0] ? [{ label: "첫 번째 일 열기", href: rows[0].href }] : []), { label: "오늘 할 일 보기", href: "/dashboard#today" }] });
  }
  if (/보류(된|한|됐)|왜 멈/.test(t)) {
    return msg(holds.length ? holds.map((h) => `• ${h.title}: ${h.reason}`).join("\n") + "\n\n필요한 정보를 채워 주시면 다시 판단할게요. 근거 재검색은 공고당 최대 2회로 제한하고 있어요." : "현재 보류된 항목은 없어요.", { tone: "커리어 매니저", evidence: holds.map((h) => ({ label: "실행 기록", href: `/inbox?tab=activity&run=${h.id}` })) });
  }
  if (/과장/.test(t) && ctx.kind === "document") {
    const doc = ctx.channel === "cover-letter"
      ? data.coverLetters.find((c) => c.id === ctx.documentId) ?? data.coverLetters.find((c) => c.text.trim() && c.jobId === ctx.jobId)
      : data.resumes.find((r) => r.id === ctx.documentId) ?? data.resumes.find((r) => r.jobId && r.jobId === ctx.jobId) ?? data.resumes[0];
    if (!doc) return msg("저장한 문서가 없어요. 먼저 문서를 저장해 주세요.", { tone: "헤드헌터" });
    const h = findHype("html" in doc ? htmlToBlocks(doc.html).map((b) => b.text).join(" ") : doc.text);
    return msg(h.length ? `과장으로 읽힐 수 있는 표현을 찾았어요: ${h.map((x) => `'${x}'`).join(", ")}\n근거 수치로 바꾸거나 삭제하는 것을 추천해요.` : "저장된 문서에서 과장으로 읽힐 만한 표현은 찾지 못했어요. '매출 성장에 기여' 같은 추상 표현은 수치로 바꾸면 더 좋아요.", { tone: "헤드헌터" });
  }
  if (ctx.kind === "fortune" && /운세|잘 볼|긴장/.test(t)) return msg("오늘의 별자리는 당신 편이에요 ✦ 재미로 보는 운세지만, 준비한 수치 3개를 외워 두면 운도 따라와요. 4초 들이쉬고 4초 내쉬는 호흡도 잊지 마세요!", { tone: "유쾌한 친구", evidence: [{ label: "오늘의 운세", href: "/my/fortune" }] });
  return null;
}

/** 공고 기록·지원 현황처럼 이 브라우저에 이미 있는 값으로 답할 수 있는 것만. 경험을 읽고 판단하는 질문은 서버(RAG)에 맡긴다 */
function respondByJob(t: string, ctx: ChatContext, data: UserData): ChatMessage | null {
  const requested = /삼성/.test(t) ? "samsung-gbs" : /LG전자/i.test(t) ? "lg-tvod" : ctx.jobId;
  const journey = requested && data.jobVersions ? journeyFor(data, requested) : undefined;
  if (!journey) return null;
  const { job, version, company, topProject } = journey;
  const projectRef = topProject ? [{ label: topProject.name, href: `/career/experience?open=${encodeURIComponent(topProject.id)}#project-archive` }] : [];
  if (/공고.{0,12}(변경|바뀌|바뀐|정정)|(변경|정정).{0,6}(요약|내용|사항)/.test(t)) return msg(`${company.name} · ${version.title} v${version.version}\n${version.changeNote ?? "기록된 변경사항이 없어요."}`, { tone: "커리어 매니저", evidence: [{ label: "공고 버전 비교", href: `/jobs/${job.id}?instant=1&tab=jd` }, ...projectRef] });
  if (/지원서에 쓸 근거/.test(t)) return msg(`${company.name} · ${version.title}에 연결할 경험이에요.\n${topProject ? `${topProject.name} · ${topProject.role} · ${topProject.outcome}` : "연결할 경력 근거가 아직 없어요."}`, { tone: "헤드헌터", evidence: [...projectRef, { label: "지원서 작성", href: withJob("/studio", job.id) }] });
  if (/예상.{0,6}질문/.test(t)) return msg(tailoredQuestions(journey).slice(0, 3).map((q, i) => `${i + 1}. ${q.question}`).join("\n"), { tone: "면접 코치", evidence: [{ label: "예상 질문과 근거", href: withJob("/interview/questions", job.id) }, { label: "모의 면접 시작", href: withJob("/interview/practice", job.id) }] });
  if (ctx.kind === "workspace" && /다음 할 일/.test(t)) {
    const app = data.applications.find((item) => item.id === ctx.appId);
    return msg(`${company.name} · ${version.title} · ${app?.stage ?? "지원 이력 없음"}\n마감 ${seoulDay(app?.deadline ?? version.deadline)}`, { tone: "커리어 매니저", evidence: [{ label: "지원 현황 확인", href: `/applications/${app?.id}` }] });
  }
  return null;
}

/** AI가 **굵게** 쓴 글을 나눈다. 홀수 번째 조각이 굵은 글씨다. 짝이 맞지 않는 별표는 그대로 둔다 */
export const boldParts = (text: string) => text.split(/\*\*(?=\S)([^*\n]+?)(?<=\S)\*\*/);
const withoutStars = (text: string) => boldParts(text).join("");

/** 서버가 찾은 답을 대화 한 줄로 바꾼다. 출처 문장과 원문으로 가는 길을 함께 남긴다. */
export function fromServer(a: RagAnswer, ctx: ChatContext): ChatMessage {
  const links = [...new Map(a.refs.map((r) => [docHref(r.doc_id, r.kind), { label: r.kind === "경력" ? "내 경험" : r.title.slice(0, 24), href: docHref(r.doc_id, r.kind) }])).values()].slice(0, 3);
  const text = a.answer
    ? [a.answer, a.rewrite && `"${a.rewrite}"`, a.unsupported?.length && `※ 내 경력에서 확인하지 못한 내용이 있어 문서에 바로 넣지 않아요: ${a.unsupported.join(", ")}`, a.unverified.length && `※ 자료에서 확인하지 못한 숫자가 있어요: ${a.unverified.join(", ")}`].filter(Boolean).join("\n\n")
    : a.refs.length ? "지금은 AI가 답을 쓰지 못해서, 질문과 관련된 자료만 찾아 드려요." : "내 자료에서 관련 내용을 찾지 못했어요.";
  return msg(text, {
    tone: ctx.tone, evidence: links, sources: a.refs.slice(0, 5).map((r) => ({ title: r.title, text: r.text, href: docHref(r.doc_id, r.kind) })),
    ...(a.rewrite && ctx.kind === "document" && !a.unverified.length && !a.unsupported?.length ? { actions: [{ label: "현재 문서에 반영", kind: "apply" as const, payload: withoutStars(a.rewrite) }] } : {}),
  });
}

/** 메뉴 개편 뒤 화면별 답: 내 프로젝트·분석 기록·저장한 공고처럼 실제로 저장된 데이터만 읽어서 답한다 */
function respondByScreen(t: string, ctx: ChatContext, data: UserData): ChatMessage | null {
  const applied = data.projects.filter((p) => !p.archived);
  const toProjects = [{ label: "내 경험", href: "/career/experience" }];

  if (ctx.kind === "career" || /프로젝트/.test(t)) {
    if (/확인 필요한 프로젝트|(빠진|채울) 칸/.test(t)) {
      const list = applied.filter((p) => p.aiTags.includes(DRAFT_TAG) && missingFields(p).length);
      return msg(list.length
        ? `자료에서 만든 프로젝트 중 ${list.length}개는 아직 채울 칸이 있어요.\n\n${list.slice(0, 5).map((p) => `• ${p.name} — 빠진 칸: ${missingFields(p).join(", ")}`).join("\n")}\n\n특히 '수행 역할'은 면접에서 가장 먼저 묻는 부분이라, 역할부터 채우는 걸 추천해요.`
        : "확인이 필요한 프로젝트는 없어요. 내 경험에 새 자료를 올리면 AI가 읽고 여기에 초안이 생겨요.", { tone: "헤드헌터", evidence: toProjects });
    }
    if (/(정량|숫자|수치).{0,8}(없는|빠진)/.test(t)) {
      const list = applied.filter((p) => !p.quantitative.length);
      return msg(list.length
        ? `프로젝트 ${applied.length}개 중 ${list.length}개는 숫자로 된 성과가 없어요.\n\n${list.slice(0, 5).map((p) => `• ${p.name}`).join("\n")}\n\n없는 숫자를 만들 필요는 없어요. 기간 단축, 처리 건수, 참여 인원처럼 실제로 셀 수 있는 것부터 적어 보세요.`
        : `프로젝트 ${applied.length}개 모두 숫자 성과가 있어요. 좋아요!`, { tone: "헤드헌터", evidence: toProjects });
    }
    if (/프로젝트를? (빼|제외)/.test(t)) {
      const weak = applied.filter((p) => (!p.quantitative.length && !p.evidence.length) || (!p.role && !p.outcome));
      return msg(weak.length
        ? `근거나 성과가 약해서 적합도 분석을 흐릴 수 있는 프로젝트예요.\n\n${weak.slice(0, 5).map((p) => `• ${p.name} — ${!p.role ? "역할 없음" : !p.quantitative.length ? "숫자 성과 없음" : "근거 자료 없음"}`).join("\n")}\n\n내 경험에서 체크하면 숨길 수 있어요. 지워지지 않고, 체크를 풀면 다시 나와요.`
        : "지금 쓰는 프로젝트는 모두 근거나 성과가 있어요. 굳이 뺄 프로젝트는 없어 보여요.", { tone: "솔직한 전문가", evidence: toProjects });
    }
  }

  // 공고 검색의 '내 추천 직무만'과 같은 계산, 같은 순서로 답한다. 회사 이름을 대면 서버가 그 회사 자료를 보고 답한다
  if (/추천\s?직무|직무.{0,6}추천|(맞는|어울리는)\s?직무/.test(t) && !COMPANIES.some((c) => t.includes(c.name))) {
    const top = topRecommended(applied, 3, data.profile.desiredRoles[0]);
    return top.length
      ? msg(`내 경험과 잘 맞는 직무 ${top.length}개예요.\n\n${top.map((r, i) => `${i + 1}. ${r.title}\n   관련 경험: ${r.projects.slice(0, 2).map((p) => p.name).join(", ")}`).join("\n")}`, { tone: "커리어 선배", evidence: [{ label: "추천 직무 공고 보기", href: "/jobs?reco=1" }] })
      : msg("아직 직무를 추천할 만한 경험이 없어요. 내 경험에 자료를 올리면 어울리는 직무를 찾아 드릴게요. 신입이라면 학교 과제, 동아리, 인턴, 아르바이트 경험도 좋아요.", { tone: "커리어 선배", evidence: toProjects });
  }

  if (ctx.kind === "jobsearch" || /분석 기록|관심 공고|저장한 공고/.test(t)) {
    if (/최근.{0,4}분석|분석 기록/.test(t)) {
      const recent = (data.jobHistory ?? []).filter((r) => r.at && !r.brief).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 4);
      return msg(recent.length
        ? `최근 분석한 공고예요.\n\n${recent.map((r) => `• ${r.companyName} · ${r.title} — 필수요건 ${r.requiredTotal}개 중 ${r.requiredMet}개 근거 확인 (${fromNow(r.at)})`).join("\n")}\n\n분석 기록에서 카드를 누르면 바로 직무 체험이 열려요.`
        : "아직 분석한 공고가 없어요. 공고 검색에서 공고를 열거나, 공고 직접 분석에 JD를 붙여넣으면 자동으로 기록돼요.", { tone: "커리어 선배", evidence: [{ label: "분석 기록", href: "/jobs/history" }] });
    }
    if (/(저장한|관심) 공고.{0,6}마감/.test(t)) {
      const saved = data.favoriteJobs.map((id) => JOBS.find((j) => j.id === id)).filter(Boolean).map((j) => ({ j: j!, v: currentVersion(j!) })).sort((a, b) => a.v.deadline.localeCompare(b.v.deadline));
      return msg(saved.length
        ? `저장한 공고의 마감 순서예요.\n\n${saved.map(({ j, v }) => `• ${COMPANIES.find((c) => c.id === j.companyId)?.name} · ${v.title} — ${dday(v.deadline)}`).join("\n")}\n\n마감이 가까운 공고부터 적합도 분석을 확인해 보세요.`
        : "저장한 공고가 없어요. 공고 카드나 분석 결과에서 '저장하기'를 누르면 마감도 같이 챙겨 드릴게요.", { tone: "커리어 매니저", evidence: [{ label: "분석 기록", href: "/jobs/history" }] });
    }
    if (/맞는 공고/.test(t)) {
      const ranked = JOBS.map((j) => ({ j, m: matchJob({ jobId: j.id, userId: data.userId, roleKey: j.roleKey, version: currentVersion(j), projects: data.projects, profile: data.profile }) }))
        .filter((x) => x.m.requiredTotal > 0)
        .sort((a, b) => b.m.requiredMet / b.m.requiredTotal - a.m.requiredMet / a.m.requiredTotal || b.m.requiredMet - a.m.requiredMet)
        .slice(0, 3);
      return msg(`프로젝트 ${applied.length}개로 필수요건 근거가 가장 많이 확인되는 공고예요.\n\n${ranked.map(({ j, m }) => `• ${COMPANIES.find((c) => c.id === j.companyId)?.name} · ${currentVersion(j).title} — ${m.requiredMet}/${m.requiredTotal} (${ROLES[j.roleKey].name})`).join("\n")}\n\n합격 가능성이 아니라 '내 자료로 증명할 수 있는 요건' 기준이에요.`,
        { tone: "커리어 선배", evidence: ranked.slice(0, 2).map(({ j }) => ({ label: `${COMPANIES.find((c) => c.id === j.companyId)?.name} 적합도`, href: `/jobs/${j.id}?tab=match` })) });
    }
  }

  return null;
}
