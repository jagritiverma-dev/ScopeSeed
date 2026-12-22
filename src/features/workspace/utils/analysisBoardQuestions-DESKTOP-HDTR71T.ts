import type { Finding } from "../../../shared/data/projectExamples";
import type { ClientQuestion } from "../../../shared/types/project";
import type { PromptAnalysis } from "../../../shared/utils/promptReport";

export function boardQuestions(
  finding: Finding,
  questions: ClientQuestion[],
  analysis: PromptAnalysis | null,
): ClientQuestion[] {
  if (finding.status === "confirmed" || finding.exclusion) return [];
  const linked =
    analysis?.questions.filter((q) => q.finding_ids.includes(finding.id)) ?? [];
  const existing = questions.filter(
    (q) =>
      q.findingId === finding.id || linked.some((source) => source.id === q.id),
  );
  const candidates: ClientQuestion[] = [...existing];
  for (const q of linked) {
    if (!existing.some((item) => item.id === q.id))
      candidates.push({
        id: q.id,
        wording: q.question,
        originalWording: q.question,
        priority: q.priority,
        category: finding.status,
        explanation: finding.explanation,
        options: q.options,
        origin: "generated",
        findingId: finding.id,
        response: "",
        resolution: "open",
        active: false,
      });
  }
  if (!candidates.some((q) => q.wording.trim())) {
    const wording =
      finding.question.trim() ||
      (finding.status === "unclear"
        ? `What specific outcome do you expect for “${finding.title}”${finding.quote ? `, described as “${finding.quote}”` : ""}?`
        : `What are your requirements for “${finding.title}”?`);
    candidates.push({
      id: `board-${finding.id}`,
      wording,
      originalWording: wording,
      priority: "unassigned",
      category: finding.status,
      explanation: finding.explanation,
      origin: "generated",
      findingId: finding.id,
      response: "",
      resolution: "open",
      active: false,
    });
  }
  const seen = new Set<string>();
  return candidates.filter((q) => {
    const key = q.wording.trim().toLowerCase().replace(/\s+/g, " ");
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
