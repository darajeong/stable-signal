"use client";
import * as React from "react";
import { toast } from "sonner";

type RecognitionResultList = ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>;
type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((e: { resultIndex: number; results: RecognitionResultList }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
};
type RecognitionCtor = new () => Recognition;

const noopSubscribe = () => () => {};

function getCtor(): RecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/**
 * 브라우저 음성 인식(Web Speech API)으로 받아쓰기.
 * 말하는 동안 중간 결과를 바로 보여 주고, 끝나면 확정된 문장만 남긴다.
 * base: 받아쓰기를 시작할 때 이미 입력돼 있던 글자. 받아쓴 글자는 그 뒤에 붙는다.
 */
export function useSpeechInput(onText: (text: string) => void, lang = "ko-KR") {
  const [listening, setListening] = React.useState(false);
  // 서버 렌더링에서는 지원한다고 가정하고, 브라우저에서 실제 지원 여부를 읽는다
  const supported = React.useSyncExternalStore(noopSubscribe, () => !!getCtor(), () => true);
  const recRef = React.useRef<Recognition | null>(null);
  const baseRef = React.useRef("");
  const finalRef = React.useRef("");
  const onTextRef = React.useRef(onText);
  React.useEffect(() => { onTextRef.current = onText; }, [onText]);
  React.useEffect(() => () => recRef.current?.abort(), []);

  const compose = (extra: string) => {
    const said = (finalRef.current + extra).trim();
    const base = baseRef.current.trimEnd();
    return base && said ? `${base} ${said}` : base || said;
  };

  const stop = React.useCallback(() => {
    recRef.current?.stop();
  }, []);

  const start = React.useCallback((currentText: string) => {
    const Ctor = getCtor();
    if (!Ctor) {
      toast.error("이 브라우저는 음성 입력을 지원하지 않아요.", { description: "Chrome, Edge, Safari에서 이용해 주세요." });
      return;
    }
    const rec = new Ctor();
    rec.lang = lang;
    rec.continuous = true;
    rec.interimResults = true;
    baseRef.current = currentText;
    finalRef.current = "";
    rec.onresult = (e) => {
      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) finalRef.current += `${r[0].transcript} `;
        else interim += r[0].transcript;
      }
      onTextRef.current(compose(interim));
    };
    rec.onerror = (e) => {
      if (e.error === "not-allowed" || e.error === "service-not-allowed") {
        toast.error("마이크 권한이 필요해요.", { description: "브라우저 주소창의 마이크 설정에서 허용으로 바꿔 주세요." });
      } else if (e.error === "no-speech") {
        toast("목소리가 들리지 않았어요. 다시 눌러 말해 주세요.");
      } else if (e.error === "audio-capture") {
        toast.error("마이크를 찾지 못했어요.", { description: "마이크가 연결되어 있는지 확인해 주세요." });
      } else if (e.error !== "aborted") {
        toast.error("음성 인식이 중간에 멈췄어요. 다시 시도해 주세요.");
      }
    };
    rec.onend = () => {
      onTextRef.current(compose(""));
      setListening(false);
      recRef.current = null;
    };
    try {
      rec.start();
      recRef.current = rec;
      setListening(true);
    } catch {
      toast.error("음성 인식을 시작하지 못했어요. 다시 시도해 주세요.");
    }
  }, [lang]);

  return { listening, supported, start, stop };
}
