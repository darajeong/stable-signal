"use client";
/** 환경설정 › 연동 › 채용 사이트 소식: 네이버 메일 연결 (backend/app/naver_mail.py). 앱 비밀번호는 서버에 잠가 두고 화면에 다시 보여 주지 않는다 */
import * as React from "react";
import { toast } from "sonner";
import { Input, Label } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/overlay";
import { Press, Step } from "@/components/settings/guide-steps";
import { connectNaver, naverProblem, type Mails } from "@/features/backend/mails";

const MAIL = "https://mail.naver.com/";
const SECURITY = "https://nid.naver.com/user2/help/myInfoV2?m=viewSecurity";
const GREEN = "bg-[#03834a]";

export function NaverDialog({ open, onOpenChange, onConnected }: { open: boolean; onOpenChange: (v: boolean) => void; onConnected: (mails: Mails) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="네이버 메일 연결하기" desc="네이버에서 설정 하나를 켜고, 앱 비밀번호를 만들어 붙여넣으면 끝나요. 컴퓨터에서 하면 쉬워요.">
        <Steps onConnected={(mails) => { onOpenChange(false); onConnected(mails); }} />
      </DialogContent>
    </Dialog>
  );
}

const Out = ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href} target="_blank" rel="noreferrer" className="font-medium whitespace-nowrap text-primary hover:underline">{children}</a>;

const STUCK: [string, React.ReactNode][] = [
  ["2단계 인증부터 하라고 나와요", <>앱 비밀번호는 2단계 인증을 켠 사람만 만들 수 있어요. 휴대폰의 네이버 앱으로 한 번 확인하면 켜져요. 그다음 2번으로 돌아오세요.</>],
  ["네이버가 받아 주지 않았다고 나와요", <>1번에서 <b>저장</b>까지 눌렀는지 보고, 2번에서 앱 비밀번호를 새로 만들어 다시 넣어 주세요. 그래도 안 되면 보안설정의 <b>해외 로그인 차단</b> 때문일 수 있어요. 우리 서버가 싱가포르에 있어요.</>],
  ["네이버 화면이 설명과 달라요", <>네이버가 메뉴 이름을 바꿨을 수 있어요. 메일 환경설정에서는 <b>IMAP</b>, 보안설정에서는 <b>애플리케이션 비밀번호</b>라는 말을 찾아 주세요.</>],
  ["완전히 끊고 싶어요", <>환경설정의 네이버 메일에서 <b>끊기</b>를 누르면 저장한 비밀번호를 바로 지워요. 네이버의 2단계 인증 관리에서 그 앱 비밀번호도 지우면 아무도 쓸 수 없어요.</>],
];

function Steps({ onConnected }: { onConnected: (mails: Mails) => void }) {
  const [name, setName] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  const id = React.useId();
  const connect = async () => {
    if (busy) return;
    const problem = naverProblem(name, password);
    if (problem) { setError(problem); return; }
    setBusy(true); setError("");
    try {
      const mails = await connectNaver(name, password);
      toast.success("네이버 메일을 연결했어요.", { description: "최근 7일 메일부터 읽고 있어요. 1~2분 뒤 홈에서 볼 수 있어요." });
      onConnected(mails);
    } catch (e) {
      setError(e instanceof Error ? e.message : "연결하지 못했어요. 잠시 뒤 다시 해 주세요.");
      setBusy(false);
    }
  };
  const field = { autoComplete: "off", spellCheck: false, autoCapitalize: "none", "aria-invalid": !!error, "aria-describedby": error ? `${id}-error` : undefined } as const;
  return (
    <>
      <ol className="space-y-5">
        <Step n={1} title="네이버 메일에서 IMAP 켜기">
          <p>다른 곳에서도 내 메일을 읽을 수 있게 하는 설정이에요. <Out href={MAIL}>네이버 메일 열기</Out></p>
          <Press tone={GREEN} items={[{ name: "환경설정", note: "왼쪽 아래" }, { name: "POP3/IMAP 설정" }, { name: "IMAP/SMTP 설정" }, { name: "사용함" }, { name: "저장", go: true }]} />
        </Step>
        <Step n={2} title="앱 비밀번호 만들기">
          <p>평소 쓰는 비밀번호 대신, 여기에서만 쓸 비밀번호를 네이버가 만들어 줘요. <Out href={SECURITY}>네이버 보안설정 열기</Out></p>
          <Press tone={GREEN} items={[{ name: "2단계 인증" }, { name: "관리" }, { name: "직접 입력", note: "종류" }, { name: "Stable Signal", note: "이름" }, { name: "생성하기", go: true }]} />
          <p className="text-[12px] text-muted">2단계 인증이 꺼져 있으면 먼저 켜야 나와요. 만들어진 비밀번호는 바로 복사하세요. 창을 닫으면 다시 볼 수 없어요.</p>
        </Step>
        <Step n={3} title="여기에 넣기">
          <form onSubmit={(e) => { e.preventDefault(); void connect(); }} className="space-y-2.5">
            <div>
              <Label htmlFor={`${id}-name`}>네이버 아이디</Label>
              <div className="mt-1 flex items-center gap-2">
                <Input id={`${id}-name`} value={name} onChange={(e) => { setName(e.target.value); setError(""); }} {...field} />
                <span className="shrink-0 text-[13px] text-muted">@naver.com</span>
              </div>
            </div>
            <div>
              <Label htmlFor={`${id}-password`}>앱 비밀번호</Label>
              {/* 비밀번호 칸으로 만들면 브라우저가 저장하려고 해서 모양만 가린다 */}
              <Input id={`${id}-password`} className="mt-1" value={password} onChange={(e) => { setPassword(e.target.value); setError(""); }} placeholder="2번에서 복사한 비밀번호" {...field} style={password ? { WebkitTextSecurity: "disc" } as React.CSSProperties : undefined} />
            </div>
            {error && <p id={`${id}-error`} role="alert" className="text-[13px] text-error">{error}</p>}
            <p className="rounded-[10px] bg-surface-2 px-3 py-2 text-[12px] text-fg-2">이 비밀번호로는 메일함 전체를 열 수 있지만, 채용 사이트가 보낸 메일만 열어 AI(OpenAI)가 공고를 찾아요. 다른 메일은 보낸 주소만 보고 지나가요. 메일을 보내거나 지우지 않고, 비밀번호는 잠가서 저장했다가 연결을 끊으면 바로 지워요.</p>
            <Button type="submit" className="w-full" loading={busy} disabled={!name.trim() || !password.trim() || busy}>{busy ? "네이버에 확인하는 중" : "동의하고 연결하기"}</Button>
          </form>
        </Step>
      </ol>
      <details className="mt-5 border-t border-border pt-4 text-[13px]">
        <summary className="cursor-pointer font-medium text-fg-2">하다가 막혔나요?</summary>
        <dl className="mt-3 space-y-3 leading-relaxed [&_b]:font-semibold [&_b]:text-fg">
          {STUCK.map(([when, how]) => <div key={when}><dt className="font-medium">{when}</dt><dd className="text-fg-2">{how}</dd></div>)}
        </dl>
      </details>
    </>
  );
}
