import { boardQuestions } from "../utils/analysisBoardQuestions";
import { AnalysisBoard } from "../components/AnalysisBoard";
import { hasCondition } from "../utils/developerWorkspace";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useLocation, useSearchParams } from "react-router-dom";
import { ReportLink as Link, ReportNavigation } from "../components/ReportNavigation";
import { ChevronDown, ArrowLeft, ArrowRight, Check, Clipboard, Filter, Search, Undo2, X } from "lucide-react";








import {
  projectExamples,
  type Finding,
  type ProjectExample,
} from "../../../shared/data/projectExamples";
import type { Status } from "../../../shared/data/homepageExamples";
import { useProject } from "../../../shared/context/ProjectContext";
import {
  verifyEvidence,
  type EvidenceVerification,
} from "../../../shared/utils/evidenceVerification";
import { PromptScoreboard } from "../../../shared/components/PromptScoreboard";
import "../styles/requirements.css";
import { useWorkingIdentity } from "../hooks/useWorkingIdentity";

type ClassificationFilter =
  "all" | "excluded" | "conditional" | Status | "reviewed" | "not-reviewed";

const classificationLabels: Record<Status, string> = {
  confirmed: "Confirmed",
  unclear: "Unclear",
  missing: "Missing",
};

function evidenceLabel(evidence: EvidenceVerification) {
  if (evidence.state === "verified") return "Exact evidence verified";
  if (evidence.state === "ambiguous")
    return "Evidence present, position ambiguous";
  if (evidence.state === "mismatch")
    return "Evidence does not match the original request";
  if (evidence.state === "not-expected")
    return "No evidence expected for missing decision";
  return "Evidence unavailable";
}

function HighlightedRequest({
  request: originalRequest,
  finding,
}: {
  request: string;
  finding: Finding;
}) {
  const request = finding.evidenceSource ?? originalRequest;
  const evidence = verifyEvidence(request, finding);
  if (evidence.state === "verified") {
    const start = evidence.indices[0];
    const end = start + (finding.quote?.length ?? 0);
    return (
      <p className="source-text">
        {request.slice(0, start)}
        <mark className={`source-highlight ${finding.status}`}>
          {request.slice(start, end)}
        </mark>
        {request.slice(end)}
      </p>
    );
  }
  if (evidence.state === "ambiguous" && finding.quote) {
    const parts: ReactNode[] = [];
    let cursor = 0;
    evidence.indices.forEach((start, index) => {
      parts.push(request.slice(cursor, start));
      parts.push(
        <mark
          className={`source-highlight ${finding.status}`}
          key={`${start}-${index}`}
        >
          {finding.quote}
        </mark>,
      );
      cursor = start + finding.quote!.length;
    });
    parts.push(request.slice(cursor));
    return <p className="source-text">{parts}</p>;
  }
  return <p className="source-text">{request}</p>;
}

export function RequirementReview() {
  const { state } = useLocation();
  const comparison = state?.reanalysisComparison as { request: string; before: Record<Status, number>; after: Record<Status, number> } | undefined;
  const [searchParams, setSearchParams] = useSearchParams();
  const { role } = useWorkingIdentity();
  const {
    analysisResult,
    clarificationAnswers,
    clientQuestions,
    sourceAnalysis,
    draftRequest,
    reviewedFindingIds,
    toggleReviewedFinding,
    isSample,
  } = useProject();
  const result: ProjectExample = analysisResult ?? {
    ...projectExamples[0],
    title: "No analysis available",
    request: draftRequest,
    findings: [],
  };

  const [filter, setFilter] = useState<ClassificationFilter>("all");
  const [reviewFilter, setReviewFilter] = useState<
    "all" | "reviewed" | "not-reviewed"
  >("all");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(() =>
    role === "developer" ? searchParams.get("finding") : null,
  );
  const [clipboardStatus, setClipboardStatus] = useState("");
  const [sourceOpen, setSourceOpen] = useState(false);
  const evidenceDialog = useRef<HTMLDialogElement>(null);
  const sourceDialog = useRef<HTMLDialogElement>(null);
  const selectedTrigger = useRef<HTMLButtonElement | null>(null);
  const sourceTrigger = useRef<HTMLButtonElement | null>(null);

  const selectedFinding =
    result.findings.find((finding) => finding.id === selectedId) ?? null;

  useEffect(() => {
    if (selectedFinding) evidenceDialog.current?.showModal();
  }, [selectedFinding]);

  useEffect(() => {
    if (sourceOpen) sourceDialog.current?.showModal();
  }, [sourceOpen]);

  const counts = {
    confirmed: result.findings.filter(
      (finding) =>
        finding.status === "confirmed" &&
        (!["developer", "freelancer"].includes(role) ||
          (!finding.exclusion && !hasCondition(finding, sourceAnalysis))),
    ).length,
    unclear: result.findings.filter((finding) => finding.status === "unclear")
      .length,
    missing: result.findings.filter((finding) => finding.status === "missing")
      .length,
  };

  const visibleFindings = result.findings.filter((finding) => {
    const classificationMatches =
      filter === "all" ||
      (filter === "excluded" && finding.exclusion) ||
      (filter === "conditional" &&
        !finding.exclusion &&
        hasCondition(finding, sourceAnalysis)) ||
      (filter === "confirmed" &&
        finding.status === "confirmed" &&
        (!["developer", "freelancer"].includes(role) ||
          (!finding.exclusion && !hasCondition(finding, sourceAnalysis)))) ||
      (filter === "unclear" && finding.status === "unclear") ||
      (filter === "missing" && finding.status === "missing") ||
      (filter === "reviewed" && reviewedFindingIds.has(finding.id)) ||
      (filter === "not-reviewed" && !reviewedFindingIds.has(finding.id));
    const reviewMatches =
      reviewFilter === "all" ||
      (reviewFilter === "reviewed" && reviewedFindingIds.has(finding.id)) ||
      (reviewFilter === "not-reviewed" && !reviewedFindingIds.has(finding.id));
    const haystack = [
      finding.title,
      finding.explanation,
      finding.quote ?? "",
      finding.question,
      ...(role === "freelancer" ? boardQuestions(finding, clientQuestions, sourceAnalysis).map(q => q.wording) : []),
    ]
      .join(" ")
      .toLowerCase();
    return (
      classificationMatches &&
      reviewMatches &&
      haystack.includes(search.trim().toLowerCase())
    );
  });

  function closeEvidence() {
    evidenceDialog.current?.close();
    setSelectedId(null);
    if (searchParams.has("finding")) {
      const next = new URLSearchParams(searchParams);
      next.delete("finding");
      setSearchParams(next, { replace: true });
    }
    requestAnimationFrame(() => selectedTrigger.current?.focus());
  }

  function closeSource() {
    sourceDialog.current?.close();
    setSourceOpen(false);
    requestAnimationFrame(() => sourceTrigger.current?.focus());
  }

  async function copyOriginalRequest() {
    setClipboardStatus("");
    try {
      if (!navigator.clipboard?.writeText) throw new Error("Unsupported");
      await navigator.clipboard.writeText(result.request);
      setClipboardStatus("Original request copied.");
    } catch {
      setClipboardStatus(
        "Clipboard access is unavailable. Select the text in the original request dialog and copy it manually.",
      );
    }
  }

  function clearFilters() {
    setFilter("all");
    setReviewFilter("all");
    setSearch("");
  }

  const reviewProgress =
    result.findings.length === 0
      ? 0
      : Math.round((reviewedFindingIds.size / result.findings.length) * 100);

  if (!analysisResult) return <section className="freelancer-empty"><h1>No analysis available</h1><p>Analyze your request to review its evidence. No sample findings have been substituted.</p><Link to="/workspace/analyze">Analyze a request</Link></section>;

  return (
    <div className="requirement-review">
      <ReportNavigation />
      {comparison && analysisResult?.request === comparison.request &&
        (["confirmed", "unclear", "missing"] as const).every(status =>
          Number.isInteger(comparison.before?.[status]) && comparison.before[status] >= 0 &&
          comparison.after?.[status] === analysisResult.findings.filter(f => f.status === status).length) && (
        <section className="reanalysis-comparison" aria-label="Reanalysis comparison">
          <h2>What changed after your answers</h2>
          <p>Classification counts from the previous and new analyses. Review the evidence before accepting the updated scope.</p>
          <table><thead><tr><th scope="col">Classification</th><th scope="col">Before</th><th scope="col">After</th></tr></thead>
            <tbody>{(["confirmed", "unclear", "missing"] as const).map(status => <tr key={status}><th scope="row">{classificationLabels[status]}</th><td>{comparison.before[status]}</td><td>{comparison.after[status]}</td></tr>)}</tbody>
          </table>
        </section>
      )}

      {analysisResult.qualityScore ? (
        <details className="analysis-quality"><summary>Request quality</summary>
          <PromptScoreboard score={analysisResult.qualityScore} />
        </details>
      ) : null}

      {role !== "freelancer" && <section className="requirement-summary" aria-label="Requirement summary">
        <button
          type="button"
          className={filter === "all" ? "active" : ""}
          aria-pressed={filter === "all"}
          onClick={() => setFilter("all")}
        >
          <span>All</span>
          <strong>{result.findings.length}</strong>
        </button>
        {(["confirmed", "unclear", "missing"] as const).map((status) => (
          <button
            type="button"
            key={status}
            className={`summary-${status}${filter === status ? " active" : ""}`}
            aria-pressed={filter === status}
            onClick={() => setFilter(status)}
          >
            <span>{classificationLabels[status]}</span>
            <strong>{counts[status]}</strong>
          </button>
        ))}
      </section>}

      <div className={role === "freelancer" ? "analysis-board-toolbar" : undefined} style={role === "freelancer" ? undefined : { display: "contents" }}>
      <div className="requirement-tools">
        <label className="requirement-search">
          <Search size={17} aria-hidden="true" />
          <span className="sr-only">Search requirements</span>
          <input type="search" value={search} placeholder="Search requirements" onChange={(event) => setSearch(event.target.value)} />
        </label>
        <details className="requirement-filter-menu" onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.currentTarget.open = false;
            event.currentTarget.querySelector("summary")?.focus();
          }
        }}>
          <summary><Filter size={16} aria-hidden="true" /> Filters{filter === "excluded" || filter === "conditional" || reviewFilter !== "all" ? " ? Active" : ""}</summary>
          <div className="requirement-filter-options">
            <label>Requirement type
              <select aria-label="Requirement type" value={filter} onChange={(event) => setFilter(event.target.value as ClassificationFilter)}>
                <option value="all">All requirements</option>
                <option value="confirmed">Confirmed</option><option value="unclear">Unclear</option><option value="missing">Missing</option>
                <option value="excluded">Excluded requirements</option><option value="conditional">Conditional requirements</option>
              </select>
            </label>
            <label>Review status
              <select value={reviewFilter} onChange={(event) => setReviewFilter(event.target.value as typeof reviewFilter)}>
                <option value="all">All review states</option><option value="reviewed">Reviewed</option><option value="not-reviewed">Unreviewed</option>
              </select>
            </label>
            <button className="clear-filters" type="button" onClick={clearFilters}>Reset filters</button>
          </div>
        </details>
        <button className="workspace-secondary-action" ref={sourceTrigger} type="button" onClick={() => setSourceOpen(true)}>View Original Request</button>
      </div>

      <div className="review-progress" aria-label="Review progress">
        <span>
          {reviewedFindingIds.size} of {result.findings.length} findings marked
          reviewed
        </span>
        <strong>{reviewProgress}%</strong>
      </div>

      </div>
      {role === "freelancer" ? <AnalysisBoard findings={visibleFindings} onDetails={(finding, trigger) => { selectedTrigger.current = trigger; setSelectedId(finding.id); }} /> : <section className="requirement-list compact-requirements" aria-label="Requirement findings">
        <p className="requirements-result-count" role="status">{visibleFindings.length} of {result.findings.length} requirements</p>
        <div className="requirement-columns" aria-hidden="true"><span>Requirement</span><span>Classification</span><span>Review status</span><span>Expand</span></div>
        {visibleFindings.length === 0 ? (
          <div className="requirement-empty"><h2>No requirements match this view.</h2><button type="button" onClick={clearFilters}>Reset filters</button></div>
        ) : visibleFindings.map((finding) => {
          const isReviewed = reviewedFindingIds.has(finding.id);
          const classification = finding.exclusion ? "Excluded" : hasCondition(finding, sourceAnalysis) ? "Conditional" : classificationLabels[finding.status];
          return <details className={`requirement-item ${finding.status}`} key={finding.id}>
            <summary className="requirement-row-summary">
              <span className="requirement-name">{finding.title}</span>
              <span className="requirement-classification" data-status={classification.toLowerCase()}>{classification}</span>
              <span className="requirement-review-state" data-status={isReviewed ? "reviewed" : "unreviewed"}>{isReviewed ? "Reviewed" : "Unreviewed"}</span>
              <ChevronDown size={18} className="requirement-chevron" aria-hidden="true" />
            </summary>
            <div className="requirement-expanded">
              <section><h3>Explanation</h3><p>{finding.explanation}</p></section>
              {finding.exclusion && <p>Explicit exclusion ? Out of scope</p>}
              {!finding.exclusion && hasCondition(finding, sourceAnalysis) && <p>Conditional requirement ? Not a confirmed deliverable</p>}
              <section><h3>{finding.evidenceSource ? "Clarification answer evidence" : "Original source evidence"}</h3>
                <p className="evidence-verification">{evidenceLabel(verifyEvidence(result.request, finding))}</p>
                <HighlightedRequest request={result.request} finding={finding} />
              </section>
              {finding.question && <section><h3>Clarification question</h3><p>{finding.question}</p></section>}
              {clientQuestions.filter(q => q.active && q.findingId === finding.id).map(q => <section key={q.id}><h3>Related clarification</h3><p>{q.wording}</p>{q.response.trim() && <blockquote>{q.response}</blockquote>}<p>{q.resolution.replaceAll("-", " ")}</p></section>)}
              <div className="requirement-actions">
                <button type="button" onClick={() => toggleReviewedFinding(finding.id)}>{isReviewed ? <Undo2 size={15} aria-hidden="true" /> : <Check size={15} aria-hidden="true" />}{isReviewed ? "Undo Review" : "Mark Reviewed"}</button>
                <button type="button" onClick={(event) => { selectedTrigger.current = event.currentTarget; setSelectedId(finding.id); }}>View Details<ArrowRight size={15} aria-hidden="true" /></button>
              </div>
            </div>
          </details>;
        })}
      </section>}

      <footer className="requirements-next">
        <Link className="workspace-secondary-action" to="/workspace/analyze">
          <ArrowLeft size={16} aria-hidden="true" />
          Back to Request
        </Link>
        <Link
          className="workspace-new-button"
          to={
            role === "developer" && !isSample
              ? "/workspace/dependencies"
              : role === "freelancer" || role === "general" || role === "developer"
                ? "/workspace/questions"
                : "/workspace/brief"
          }
        >
          {role === "developer" && !isSample
            ? "Continue to Dependencies"
            : role === "general"
              ? "Continue to Clarifications"
              : role === "freelancer" || role === "developer"
                ? "Continue to Client Questions"
                : "Continue to Project Brief"}
          <ArrowRight size={17} aria-hidden="true" />
        </Link>
      </footer>

      <dialog
        ref={evidenceDialog}
        className="evidence-dialog"
        aria-labelledby="evidence-title"
        onCancel={(event) => {
          event.preventDefault();
          closeEvidence();
        }}
      >
        {selectedFinding ? (
          <div className="evidence-sheet">
            <header>
              <div>
                <span className={`evidence-status ${selectedFinding.status}`}>
                  {classificationLabels[selectedFinding.status]}
                </span>
                <h2 id="evidence-title">{selectedFinding.title}</h2>
              </div>
              <button
                type="button"
                aria-label="Close evidence"
                onClick={closeEvidence}
              >
                <X size={19} aria-hidden="true" />
              </button>
            </header>
            <div
              className="evidence-scroll"
              tabIndex={0}
              role="region"
              aria-label="Requirement evidence and explanation"
            >
              <span className="evidence-label">
                {selectedFinding.evidenceSource
                  ? "Clarification answer"
                  : role === "general"
                    ? "Your original request"
                    : "Original client request"}
              </span>
              <HighlightedRequest
                request={result.request}
                finding={selectedFinding}
              />
              <div className="verification-state">
                {evidenceLabel(verifyEvidence(result.request, selectedFinding))}
              </div>
              {selectedFinding.evidence?.map((evidence, index) => (
                <section key={index}>
                  <h3>
                    {evidence.source === "answer"
                      ? "Clarification answer evidence"
                      : "Request evidence"}
                  </h3>
                  <blockquote>{evidence.quote}</blockquote>
                  <p>Occurrence {evidence.occurrence}</p>
                  {(["freelancer", "agency", "developer"].includes(role)) && (
                    <details>
                      <summary>Open exact source</summary>
                      {evidence.source === "request" ||
                      clarificationAnswers.some(
                        (a) => a.answer_id === evidence.answer_id,
                      ) ? (
                        <HighlightedRequest
                          request={
                            evidence.source === "request"
                              ? result.request
                              : clarificationAnswers.find(
                                  (a) => a.answer_id === evidence.answer_id,
                                )!.text
                          }
                          finding={{
                            ...selectedFinding,
                            quote: evidence.quote,
                            evidence: [evidence],
                            evidenceSource: undefined,
                          }}
                        />
                      ) : (
                        <p>The original answer source is unavailable.</p>
                      )}
                    </details>
                  )}
                  {evidence.source === "answer" && (
                    <p>
                      {
                        clarificationAnswers.find(
                          (a) => a.answer_id === evidence.answer_id,
                        )?.text
                      }
                    </p>
                  )}
                </section>
              ))}
              {role === "developer" &&
                clientQuestions
                  .filter(
                    (q) =>
                      q.active &&
                      q.findingId === selectedFinding.id &&
                      q.response.trim(),
                  )
                  .map((q) => (
                    <section key={q.id}>
                      <h3>Related recorded answer</h3>
                      <p>{q.wording}</p>
                      <blockquote>{q.response}</blockquote>
                      <p>
                        {q.resolution.replaceAll("-", " ")} — does not
                        automatically confirm this requirement.
                      </p>
                    </section>
                  ))}
              <section>
                <h3>Classification explanation</h3>
                <p>{selectedFinding.explanation}</p>
              </section>
              {selectedFinding.status !== "confirmed" ? (
                <section>
                  <h3>
                    {selectedFinding.status === "missing"
                      ? "Clarification question"
                      : "Relevant next question"}
                  </h3>
                  {selectedFinding.question ? (
                    <p>{selectedFinding.question}</p>
                  ) : (
                    <p>
                      No clarification question was supplied by the analysis
                      result.
                    </p>
                  )}
                </section>
              ) : null}
            </div>
            <footer>
              <button type="button" onClick={closeEvidence}>
                Close
              </button>
              <button
                type="button"
                onClick={() => toggleReviewedFinding(selectedFinding.id)}
              >
                {reviewedFindingIds.has(selectedFinding.id) ? (
                  <>
                    <Undo2 size={16} aria-hidden="true" />
                    Undo Review
                  </>
                ) : (
                  <>
                    <Check size={16} aria-hidden="true" />
                    Mark Reviewed
                  </>
                )}
              </button>
            </footer>
          </div>
        ) : null}
      </dialog>

      <dialog
        ref={sourceDialog}
        className="source-dialog"
        aria-labelledby="source-title"
        onCancel={(event) => {
          event.preventDefault();
          closeSource();
        }}
      >
        <div className="source-sheet">
          <header>
            <div>
              <span className="workspace-eyebrow">Exact source</span>
              <h2 id="source-title">
                {role === "general"
                  ? "Your original request"
                  : "Original client request"}
              </h2>
            </div>
            <button
              type="button"
              aria-label="Close original request"
              onClick={closeSource}
            >
              <X size={19} aria-hidden="true" />
            </button>
          </header>
          <textarea
            readOnly
            value={result.request}
            aria-label="Original client request text"
          />
          <p className="clipboard-status" role="status">
            {clipboardStatus}
          </p>
          <footer>
            <button type="button" onClick={closeSource}>
              Close
            </button>
            <button type="button" onClick={copyOriginalRequest}>
              <Clipboard size={16} aria-hidden="true" />
              Copy Original Request
            </button>
          </footer>
        </div>
      </dialog>
    </div>
  );
}
