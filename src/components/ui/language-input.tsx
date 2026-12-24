"use client";
/** 어학: 언어 → 시험 → 등급(점수)을 골라 '영어 OPIc IH'처럼 넣는다 */
import * as React from "react";
import { Plus, X } from "lucide-react";
import { LANGUAGE_TESTS, langLabel } from "@/mocks/catalog";
import { NativeSelect, Input } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";

export function LanguageInput({ id, value, onChange }: { id?: string; value: string[]; onChange: (v: string[]) => void }) {
  const langs = Object.keys(LANGUAGE_TESTS);
  // 고르지 않은 값이 내 성적처럼 보이지 않게 모두 빈칸에서 시작한다
  const [lang, setLang] = React.useState("");
  const tests = LANGUAGE_TESTS[lang] ?? [];
  const [testName, setTestName] = React.useState("");
  const test = tests.find((t) => t.name === testName);
  const [grade, setGrade] = React.useState("");
  const [other, setOther] = React.useState("");

  const pickLang = (l: string) => { setLang(l); const only = LANGUAGE_TESTS[l]?.length === 1 ? LANGUAGE_TESTS[l][0].name : ""; setTestName(only); setGrade(""); };
  const pickTest = (n: string) => { setTestName(n); setGrade(""); };
  const label = test ? langLabel(lang === "기타" ? other.trim() || "기타" : lang, test.name, grade) : "";
  const valid = !!test && !!grade && (lang !== "기타" || !!other.trim()) && (!test.score || (Number(grade) >= test.score.min && Number(grade) <= test.score.max));
  const add = () => { if (!valid || value.includes(label)) return; onChange([...value, label]); pickLang(""); setOther(""); };

  return (
    <div>
      {value.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-1.5">
          {value.map((v) => <span key={v} className="inline-flex h-7 items-center gap-1 rounded-[7px] bg-surface-2 pr-1 pl-2.5 text-[13px]">{v}<button type="button" onClick={() => onChange(value.filter((x) => x !== v))} className="rounded p-0.5 text-muted hover:text-fg" aria-label={`${v} 삭제`}><X className="size-3" /></button></span>)}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-1.5">
        <NativeSelect id={id} aria-label="언어" placeholder="언어" value={lang} onChange={(e) => pickLang(e.target.value)} className="h-9 w-[92px]">{langs.map((l) => <option key={l}>{l}</option>)}</NativeSelect>
        {lang === "기타" && <Input aria-label="언어 이름" value={other} onChange={(e) => setOther(e.target.value)} placeholder="예: 스페인어" className="h-9 w-[110px]" />}
        <NativeSelect aria-label="시험" placeholder="시험" disabled={!lang} value={testName} onChange={(e) => pickTest(e.target.value)} className="h-9 w-[150px] disabled:opacity-60">{tests.map((t) => <option key={t.name}>{t.name}</option>)}</NativeSelect>
        {!test?.score
          ? <NativeSelect aria-label="등급" placeholder={test ? "등급" : "등급·점수"} disabled={!test} value={grade} onChange={(e) => setGrade(e.target.value)} className="h-9 w-[140px] disabled:opacity-60">{test?.grades?.map((g) => <option key={g}>{g}</option>)}</NativeSelect>
          : <Input aria-label="점수" type="number" min={test.score.min} max={test.score.max} step={test.score.step} value={grade} onChange={(e) => setGrade(e.target.value)} placeholder={`점수 (${test.score.min}~${test.score.max})`} className="h-9 w-[140px]" />}
        <Button type="button" size="sm" variant="secondary" onClick={add} disabled={!valid || value.includes(label)}><Plus />추가</Button>
      </div>
    </div>
  );
}
