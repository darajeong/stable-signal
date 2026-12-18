"use client";
/**
 * MY > 프로필의 '내 계정' 카드 (다라 12/18 로그인).
 * 로그인 계정만: 내 경력 문서 저장·삭제(백엔드 stable_signal.careers, 내 계정만 읽음), 관심 공고 등록,
 * LangSmith 기록 동의 바꾸기, 로그아웃. 로그인하지 않았으면 로그인 안내만 보여 준다.
 */
import * as React from "react";
import Link from "next/link";
import { LogIn, LogOut, Plus, Save, Trash2, UserRound } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge, Card, Input, Label, NativeSelect, Textarea } from "@/components/ui/primitives";
import { loginEnabled } from "@/lib/supabase";
import { useAccountId } from "@/features/backend/use-backend";
import { readState } from "@/features/backend/client";
import {
  addApplication, currentAccount, deleteCareer, leaveAccount, listCareers, readAccount, saveCareer, setTraceConsent, type Career,
} from "@/features/backend/account";

const fetchAll = (accountId: string) => Promise.all([listCareers(), readAccount(), readState(accountId)]);
const DOC_ID = /^[A-Za-z0-9_.-]{1,80}$/;
const MAX_CHARS = 20_000;

export function AccountCareerCard() {
  const accountId = useAccountId();
  if (!accountId) {
    if (!loginEnabled()) return null;
    return (
      <Card className="flex flex-wrap items-center gap-4 p-6">
        <UserRound className="size-8 text-muted" />
        <div className="min-w-0 flex-1">
          <div className="text-[15px] font-semibold">내 경력으로 쓰려면 로그인해 주세요</div>
          <p className="mt-1 text-[13px] text-muted">지금은 게스트라 예제 사용자(U1~U4) 경력으로 판단해요. 로그인하면 내 경력이 내 계정에만 저장돼요.</p>
        </div>
        <Link href="/login"><Button size="sm"><LogIn />로그인</Button></Link>
      </Card>
    );
  }
  return <Signed accountId={accountId} />;
}

function Signed({ accountId }: { accountId: string }) {
  const [careers, setCareers] = React.useState<Career[]>([]);
  const [consent, setConsent] = React.useState<boolean | null>(null);
  const [jobs, setJobs] = React.useState<{ id: string; mine: boolean }[]>([]);
  const [job, setJob] = React.useState("");
  const [docId, setDocId] = React.useState("resume");
  const [title, setTitle] = React.useState("경력기술서");
  const [body, setBody] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const email = currentAccount()?.email;

  const apply = React.useCallback(([docs, me, state]: Awaited<ReturnType<typeof fetchAll>>) => {
    setCareers(docs);
    setConsent(me.trace_consent);
    const mine = new Set(state.applications.map((a) => a.job_id));
    const ids = [...new Set(state.events.map((e) => e.job_id))].sort();
    setJobs(ids.map((id) => ({ id, mine: mine.has(id) })));
    setJob((j) => j || ids.find((id) => !mine.has(id)) || "");
    const resume = docs.find((d) => d.doc_id === "resume");
    if (resume) { setDocId("resume"); setTitle(resume.title); setBody(resume.body); }
  }, []);
  const load = React.useCallback(() => fetchAll(accountId).then(apply), [accountId, apply]);

  React.useEffect(() => {
    let alive = true;
    fetchAll(accountId)
      .then((got) => { if (alive) apply(got); })
      .catch((e) => toast.error("내 계정 정보를 읽지 못했어요.", { description: e instanceof Error ? e.message : String(e) }));
    return () => { alive = false; };
  }, [accountId, apply]);

  const run = async (work: () => Promise<unknown>, done: string) => {
    setBusy(true);
    try {
      await work();
      toast.success(done);
      await load();
    } catch (e) {
      toast.error("처리하지 못했어요.", { description: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  };

  const valid = DOC_ID.test(docId) && title.trim() && body.trim() && body.length <= MAX_CHARS;
  const edit = (d: Career) => { setDocId(d.doc_id); setTitle(d.title); setBody(d.body); };

  return (
    <Card className="space-y-6 p-6">
      <div className="flex flex-wrap items-center gap-3">
        <UserRound className="size-6 text-primary" />
        <div className="min-w-0 flex-1">
          <div className="text-[15px] font-semibold">내 계정 <Badge size="sm" tone="success">로그인됨</Badge></div>
          <div className="text-[12px] text-muted">{email || accountId}</div>
        </div>
        <Button size="sm" variant="secondary" onClick={async () => { await leaveAccount(); toast.message("로그아웃했어요. 게스트로 돌아가요."); }}><LogOut />로그아웃</Button>
      </div>

      <section>
        <div className="text-[14px] font-semibold">내 경력 문서</div>
        <p className="mt-1 text-[12px] text-muted">빈 줄로 나눈 문단마다 출처 이름이 붙어요(예: resume#2). 에이전트는 이 문단만 근거로 써요. 문서 하나에 {MAX_CHARS.toLocaleString()}자까지.</p>
        {careers.length > 0 && (
          <ul className="mt-3 space-y-1.5">
            {careers.map((d) => (
              <li key={d.doc_id} className="flex items-center gap-2 text-[13px]">
                <button type="button" onClick={() => edit(d)} className="min-w-0 flex-1 truncate text-left hover:text-primary"><b className="font-medium">{d.doc_id}</b> · {d.title}</button>
                <Button size="xs" variant="ghost" disabled={busy} onClick={() => run(() => deleteCareer(d.doc_id), `${d.doc_id}를 지웠어요.`)}><Trash2 />삭제</Button>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-3 grid gap-3 sm:grid-cols-[160px_1fr]">
          <div><Label htmlFor="career-doc">문서 id</Label><Input id="career-doc" value={docId} onChange={(e) => setDocId(e.target.value)} placeholder="resume, P-01" aria-invalid={!DOC_ID.test(docId)} /></div>
          <div><Label htmlFor="career-title">제목</Label><Input id="career-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} /></div>
        </div>
        <div className="mt-3">
          <Label htmlFor="career-body">내용</Label>
          <Textarea id="career-body" value={body} onChange={(e) => setBody(e.target.value)} rows={10} placeholder={"주문 테이블에서 최근 6개월 데이터를 SQL로 추출해 월별 매출을 정리했다.\n\nLooker Studio로 매출 대시보드를 만들어 주간 보고 시간을 절반으로 줄였다."} />
          <div className="mt-1 flex items-center justify-between text-[12px] text-muted">
            <span>{!DOC_ID.test(docId) ? "문서 id는 영문·숫자·_ . - 만 써 주세요." : ""}</span>
            <span className={body.length > MAX_CHARS ? "text-error" : ""}>{body.length.toLocaleString()} / {MAX_CHARS.toLocaleString()}</span>
          </div>
        </div>
        <div className="mt-3 flex gap-2">
          <Button size="sm" disabled={!valid || busy} loading={busy} onClick={() => run(() => saveCareer(docId, title.trim(), body), `${docId}를 저장했어요.`)}><Save />저장</Button>
          <Button size="sm" variant="secondary" disabled={busy} onClick={() => { setDocId(`P-${String(careers.length + 1).padStart(2, "0")}`); setTitle(""); setBody(""); }}><Plus />새 문서</Button>
        </div>
      </section>

      <section>
        <div className="text-[14px] font-semibold">관심 공고 등록</div>
        <p className="mt-1 text-[12px] text-muted">등록한 공고에 새 버전이 오면 내 경력으로 판단해요. (지금은 예제 공고만, 마감·면접 같은 예제 사건은 예제 사용자용이에요)</p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <NativeSelect value={job} onChange={(e) => setJob(e.target.value)} className="h-9 w-auto min-w-[180px] text-[13px]" aria-label="등록할 공고">
            {jobs.map((j) => <option key={j.id} value={j.id}>{j.id}{j.mine ? " (등록됨)" : ""}</option>)}
          </NativeSelect>
          <Button size="sm" disabled={!job || busy || jobs.find((j) => j.id === job)?.mine} onClick={() => run(() => addApplication(job), `${job}를 관심 공고로 등록했어요(작성 중).`)}><Plus />등록</Button>
        </div>
      </section>

      <section>
        <div className="text-[14px] font-semibold">실행 기록 저장 (LangSmith)</div>
        <p className="mt-1 text-[12px] text-muted">
          {consent ? "동의함: 입력한 경력과 결과물까지 개발용 기록 도구(LangSmith, 미국 서버)에 남고, 팀원과 발표·시연 화면에서 보일 수 있어요." : "동의 안 함(기본): 입력·결과·오류 문장은 가리고 계정 id와 실행 단계·걸린 시간·토큰 수만 남아요."}
        </p>
        <Button size="sm" variant="secondary" className="mt-2" disabled={busy || consent === null}
          onClick={() => run(() => setTraceConsent(!consent), consent ? "이제 내용은 가리고 남겨요." : "이제 실행 내용까지 남겨요.")}>
          {consent ? "동의 철회" : "동의하기"}
        </Button>
      </section>
    </Card>
  );
}
