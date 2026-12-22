import type { AgentRun, ApprovalRequest } from "@/types";

type Source = { projectId: string; quote: string; documentIds?: string[] };
type ReviewEvidence = { lgEvidence?: Source & { reason: string }; strategyEvidence?: { sources: Source[] } };

export const approvalReviewHref = (id: string, home = false) =>
  `/inbox?tab=approvals&focus=${encodeURIComponent(id)}&review=1${home ? "&from=home" : ""}`;

export const holdReviewHref = (id: string) =>
  `/inbox?tab=activity&run=${encodeURIComponent(id)}&review=1&from=home`;

export function readReviewEvidence(run?: AgentRun): ReviewEvidence {
  const artifact = run?.steps.find(step => step.artifact?.name === "matching.json")?.artifact;
  if (!artifact) return {};
  try {
    return JSON.parse(artifact.content) as ReviewEvidence ?? {};
  } catch {
    return {};
  }
}

export function reviseReviewDraft(approval: ApprovalRequest, lines: string[]): ApprovalRequest {
  const diff = approval.diff;
  if (!diff?.length || lines.length !== diff.length || lines.some(line => !line.trim())) return approval;
  let body = approval.outbox?.body;
  const changes = diff.map((row, index) => {
    const after = lines[index].trim();
    if (body && after !== row.after) {
      const candidates = [`${row.field} — ${row.after}`, `${row.field}: ${row.before} → ${row.after}`];
      const previous = candidates.find(line => body?.split("\n").includes(line));
      body = previous
        ? body.split("\n").map(line => line === previous ? previous.slice(0, previous.length - row.after.length) + after : line).join("\n")
        : `${body}\n${row.field} — ${after}`;
    }
    return { ...row, after };
  });
  return {
    ...approval,
    diff: changes,
    outbox: approval.outbox && body !== undefined ? { ...approval.outbox, body } : approval.outbox,
  };
}
