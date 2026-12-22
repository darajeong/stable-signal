import Link from "next/link";
import type { InterviewQuestion } from "@/types";

export function QuestionBasis({ basis }: { basis: InterviewQuestion["basis"] }) {
  if (!basis.length) return null;
  return (
    <ul aria-label="질문 근거" className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
      {basis.map(({ kind, text, href }) => (
        <li key={kind + text}>
          {href ? <Link href={href} className="text-primary underline-offset-2 hover:underline">{text}</Link> : text}
        </li>
      ))}
    </ul>
  );
}
