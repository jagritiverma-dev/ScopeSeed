import { useEffect, useRef } from "react";
import type { Finding } from "../../../shared/data/projectExamples";
import type { ClientQuestion } from "../../../shared/types/project";
import { useProject } from "../../../shared/context/ProjectContext";
import { verifyEvidence } from "../../../shared/utils/evidenceVerification";
import { hasCondition } from "../utils/developerWorkspace";
import { boardQuestions } from "../utils/analysisBoardQuestions";
import "../styles/analysis-board.css";

const categories = [
  ["confirmed", "Confirmed", "Requirements explicitly stated by the client."],
  ["unclear", "Unclear", "Requirements that need clarification."],
  ["missing", "Missing", "Important information absent from the request."],
] as const;

export function AnalysisBoard({
  findings,
  onDetails,
}: {
  findings: Finding[];
  onDetails: (finding: Finding, trigger: HTMLButtonElement) => void;
}) {
  const {
    analysisResult,
    sourceAnalysis,
    clientQuestions,
    setClientQuestions,
    reviewedFindingIds,
    toggleReviewedFinding,
  } = useProject();
  const board = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const media = window.matchMedia("(max-width: 640px)");
    const expand = () => {
      if (!media.matches)
        board.current
          ?.querySelectorAll<HTMLDetailsElement>(".analysis-board-column")
          .forEach((el) => {
            el.open = true;
          });
    };
    media.addEventListener("change", expand);
    return () => media.removeEventListener("change", expand);
  }, []);
  const special = (f: Finding) =>
    f.exclusion || hasCondition(f, sourceAnalysis);
  const additional = findings.filter(special);
  const shownQuestions = new Map<string, { id: string; title: string }>();
  function selectQuestion(question: ClientQuestion, active: boolean) {
    const matching = clientQuestions.find(
      (q) =>
        q.id === question.id ||
        q.wording.trim().toLowerCase() ===
          question.wording.trim().toLowerCase(),
    );
    setClientQuestions(
      matching
        ? clientQuestions.map((q) =>
            q.id === matching.id ? { ...q, active } : q,
          )
        : [...clientQuestions, { ...question, active }],
    );
  }
  function card(finding: Finding) {
    const evidence = verifyEvidence(analysisResult?.request ?? "", finding);
    const questions = boardQuestions(finding, clientQuestions, sourceAnalysis);
    return (
      <article className="analysis-board-card" key={finding.id}>
        <h3>{finding.title}</h3>
        {finding.quote &&
          (evidence.state === "verified" || evidence.state === "ambiguous") && (
            <blockquote>{finding.quote}</blockquote>
          )}
        {finding.status !== "confirmed" && <p>{finding.explanation}</p>}
        {questions.map((question) => {
          const key = question.wording
            .trim()
            .toLowerCase()
            .replace(/\s+/g, " ");
          const shared = shownQuestions.get(key);
          if (shared)
            return (
              <p key={question.id}>
                <a href={`#${shared.id}`}>
                  Shared clarification: {shared.title}
                </a>
              </p>
            );
          const questionId = `analysis-board-question-${encodeURIComponent(question.id)}`;
          shownQuestions.set(key, { id: questionId, title: finding.title });
          const current = clientQuestions.find(
            (q) =>
              q.id === question.id ||
              q.wording.trim().toLowerCase() ===
                question.wording.trim().toLowerCase(),
          );
          return (
            <div
              className="analysis-board-question"
              id={questionId}
              tabIndex={-1}
              key={question.id}
            >
              <label>
                <input
                  type="checkbox"
                  checked={current?.active ?? false}
                  onChange={(event) =>
                    selectQuestion(question, event.target.checked)
                  }
                />
                <span>{question.wording}</span>
              </label>
              {question.priority !== "unassigned" && (
                <small>{question.priority} priority</small>
              )}
            </div>
          );
        })}
        <details className="analysis-board-secondary">
          <summary>Supporting details</summary>
          {finding.status === "confirmed" && <p>{finding.explanation}</p>}
          {special(finding) && (
            <p>
              {finding.exclusion
                ? "Excluded from scope"
                : "Conditional requirement"}{" "}
              · Analysis classification: {finding.status}
            </p>
          )}
          {finding.quote &&
            evidence.state !== "verified" &&
            evidence.state !== "ambiguous" && (
              <p>
                Source quotation could not be verified. Open evidence to review.
              </p>
            )}
          {questions
            .filter((q) => q.response.trim())
            .map((q) => (
              <div key={q.id}>
                <p>Recorded response: {q.response}</p>
                <p>{q.resolution.replaceAll("-", " ")}</p>
              </div>
            ))}
          <button
            type="button"
            onClick={(event) => onDetails(finding, event.currentTarget)}
          >
            View source & evidence
          </button>
        </details>
        <button
          className="analysis-board-review"
          type="button"
          aria-pressed={reviewedFindingIds.has(finding.id)}
          onClick={() => toggleReviewedFinding(finding.id)}
        >
          {reviewedFindingIds.has(finding.id)
            ? "Reviewed · Undo"
            : "Mark reviewed"}
        </button>
      </article>
    );
  }
  return (
    <div className="analysis-board-wrap" ref={board}>
      <p className="analysis-board-help">
        Select questions to include in the Questions section. Nothing is sent
        until you choose to send it.
      </p>
      <p role="status" className="analysis-board-total">
        {findings.length} findings in this view
      </p>
      <div className="analysis-board">
        {categories.map(([status, title, description]) => {
          const items = findings.filter(
            (f) => f.status === status && !special(f),
          );
          return (
            <details
              open
              className={`analysis-board-column analysis-board-${status}`}
              key={status}
            >
              <summary
                onClick={(event) => {
                  if (!window.matchMedia("(max-width: 640px)").matches)
                    event.preventDefault();
                }}
              >
                <span className="analysis-board-dot" aria-hidden="true" />
                <h2>{title}</h2>
                <span className="analysis-board-count">{items.length}</span>
              </summary>
              <p className="analysis-board-description">{description}</p>
              <div className="analysis-board-cards">
                {items.length ? (
                  items.map(card)
                ) : (
                  <p className="analysis-board-empty">
                    No {status} findings in this view.
                  </p>
                )}
              </div>
            </details>
          );
        })}
      </div>
      {additional.length > 0 && (
        <details className="analysis-board-additional">
          <summary>
            Excluded & conditional requirements ({additional.length})
          </summary>
          <div className="analysis-board-cards">{additional.map(card)}</div>
        </details>
      )}
    </div>
  );
}
