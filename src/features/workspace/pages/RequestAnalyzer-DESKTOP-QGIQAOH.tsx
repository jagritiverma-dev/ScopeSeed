import { MicInput, MicTextarea } from "../components/MicField";
import type { RequestDetails } from "../../../shared/types/project";
import { useWorkspaceMode } from "../context/WorkspaceModeContext";
import {
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { AlertCircle, Check, ChevronDown, Clipboard, Eraser, FlaskConical, FileText, RotateCcw, Upload, X } from "lucide-react";









import {
  projectExamples,
  type ProjectExample,
} from "../../../shared/data/projectExamples";
import { useProject } from "../../../shared/context/ProjectContext";
import { useWorkspacePreferences } from "../../../shared/context/PreferencesContext";
import { WorkspaceAnalysisLoading } from "../components/WorkspaceAnalysisLoading";
import type { WorkingIdentity } from "../../../shared/types/preferences";
import { useWorkingIdentity } from "../hooks/useWorkingIdentity";
import { routes } from "../../../app/routes";
import {
  analyzeGuestRequest,
  GuestAllowanceUsed,
} from "../../../shared/utils/guestAnalysis";
import { GuestRegistrationDialog } from "../../auth/components/GuestRegistrationDialog";
import { extractPdfText } from "../../../shared/utils/extractPdfText";
import { extractDocxText } from "../../../shared/utils/extractDocxText";
import { workspaceAnswers } from "../utils/workspaceAnswers";
import { completeSampleRequest, professionalDraftKey, readProfessionalDraft, saveProfessionalDraft, sampleClientRequest, type ProfessionalRequestHandoff } from "../utils/professionalRequestHandoff";
import "../styles/analyzer.css";

const guidanceByRole: Partial<Record<WorkingIdentity, string>> = {
  freelancer:
    "Include the client's requested features, timeline and scope expectations.",
  developer:
    "Include functional requirements, integrations and technical constraints.",
  agency: "Include deliverables, responsibilities and approval expectations.",
  client:
    "Describe what you want to build and what you expect from the project.",
  general: "Describe your idea or paste your original notes.",
};

export function RequestAnalyzer() {
  const location = useLocation();
  const { preferences } = useWorkspacePreferences();
  const professional = ["freelancer", "developer", "agency"].includes(
    preferences.role,
  );
  return <RequestAnalyzerForm key={professional ? location.key : "shared"} />;
}

function RequestAnalyzerForm() {
  const navigate = useNavigate();
  const location = useLocation();
  const consumedHandoff = useRef<string | null>(null);
  const { mode } = useWorkspaceMode();
  const guestDialog = useRef<HTMLDialogElement>(null);
  const analysisPending = useRef(false);
  const analysisTrigger = useRef<HTMLElement | null>(null);
  const { config } = useWorkingIdentity();
  const {
    draftRequest: sharedDraftRequest,
    setDraftRequest: setSharedDraftRequest,
    project,
    clarificationAnswers,
    analysisResult,
    clientQuestions,
    changeRequests,
    requestDetails: sharedRequestDetails,
    setRequestDetails: setSharedRequestDetails,
    importAnalysis,
    updateBriefProjectTitle,
    setProject,
  } = useProject();
  const { preferences } = useWorkspacePreferences();
  const freelancer = ["freelancer", "developer", "agency"].includes(
    preferences.role,
  );
  const individual = preferences.role === "general";
  const enhanced = freelancer || individual;
  const sampleLocked = Boolean(mode) && !freelancer;
  const transferred = (
    location.state as {
      professionalRequest?: ProfessionalRequestHandoff;
    } | null
  )?.professionalRequest;
  const selectedSample = Boolean(freelancer && transferred?.source === "ananya-sample" && transferred.originalRequest === sampleClientRequest.originalRequest);
  const connected = Boolean(
    freelancer &&
    transferred &&
    (selectedSample || project?.originalRequest === transferred.originalRequest),
  );
  const draftKey = professionalDraftKey(connected ? transferred : undefined);
  const [savedDraft] = useState(() => freelancer ? readProfessionalDraft(setSharedDraftRequest, draftKey) : undefined);
  const [professionalDraft, setProfessionalDraft] = useState(
    savedDraft?.request ?? (connected ? transferred!.originalRequest : ""),
  );
  const [professionalDetails, setProfessionalDetails] =
    useState<RequestDetails>(
      savedDraft?.details ?? (connected
        ? transferred!.details
        : { title: "", clientName: "", clientEmail: "", references: [] }),
    );
  const draftRequest = freelancer ? professionalDraft : sharedDraftRequest;
  const setDraftRequest = freelancer
    ? setProfessionalDraft
    : setSharedDraftRequest;
  const requestDetails = freelancer
    ? professionalDetails
    : sharedRequestDetails;
  const setRequestDetails = freelancer
    ? setProfessionalDetails
    : setSharedRequestDetails;
  const [reference, setReference] = useState(savedDraft?.reference ?? "");
  const [validation, setValidation] = useState("");
  const [status, setStatus] = useState("");
  const [clipboardStatus, setClipboardStatus] = useState("");
  const [sourceFileName, setSourceFileName] = useState<string | null>(savedDraft?.sourceFileName ?? null);
  const [isReadingFile, setIsReadingFile] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [examplesOpen, setExamplesOpen] = useState(false);
  const [pendingExample, setPendingExample] = useState<ProjectExample | null>(
    null,
  );
  const replaceDialog = useRef<HTMLDialogElement>(null);
  const examplesButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (freelancer) saveProfessionalDraft(setSharedDraftRequest, draftKey, {
      request: professionalDraft, details: professionalDetails, reference, sourceFileName,
    });
  }, [freelancer, setSharedDraftRequest, draftKey, professionalDraft, professionalDetails, reference, sourceFileName]);

  useEffect(() => {
    if (pendingExample) replaceDialog.current?.showModal();
  }, [pendingExample]);

  const startTransferredRequest = useEffectEvent(() => {
    void runAnalysis();
  });
  useEffect(() => {
    if (freelancer) return;
    const handoff = location.state as {
      analyzeRequestOnce?: string;
      originalRequest?: string;
    } | null;
    const token = handoff?.analyzeRequestOnce;
    if (
      !token ||
      consumedHandoff.current === token ||
      handoff.originalRequest !== draftRequest
    )
      return;
    consumedHandoff.current = token;
    // Consume the history state before execution, so refresh cannot repeat an AI request.
    navigate(location.pathname, { replace: true, state: null });
    try {
      const key = "scopeseed-analysis-handoff";
      if (sessionStorage.getItem(key) === token) return;
      sessionStorage.setItem(key, token);
    } catch {
      /* The consumed history state still prevents refresh replay. */
    }
    startTransferredRequest();
  }, [location.state, location.pathname, draftRequest, navigate, freelancer]);

  const characterCount = draftRequest.length;
  const wordCount = draftRequest.trim()
    ? draftRequest.trim().split(/\s+/u).length
    : 0;
  const roleGuidance =
    guidanceByRole[preferences.role] ?? guidanceByRole.general;
  const requestChangedFromProject =
    project !== null && draftRequest !== project.originalRequest;

  function updateRequest(next: string) {
    setDraftRequest(next);
    setValidation("");
    setStatus("");
    setClipboardStatus("");
  }

  async function handlePdfChange(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;

    const docx = enhanced && file.name.toLowerCase().endsWith(".docx");
    if (
      !docx &&
      file.type !== "application/pdf" &&
      !file.name.toLowerCase().endsWith(".pdf")
    ) {
      setValidation(
        enhanced ? "Choose a PDF or DOCX file." : "Choose a PDF file.",
      );
      input.value = "";
      return;
    }

    setValidation("");
    setStatus("");
    if (enhanced && file.size > 10 * 1024 * 1024) {
      setValidation("Choose a document under 10 MB.");
      input.value = "";
      return;
    }
    setIsReadingFile(true);
    try {
      const text = docx
        ? (await extractDocxText(file)).text
        : await extractPdfText(file);
      if (!text.trim()) {
        throw new Error(
          "No selectable text was found. Scanned or image-only PDFs are not supported.",
        );
      }
      if (
        enhanced &&
        draftRequest.trim() &&
        text !== draftRequest &&
        !window.confirm(
          "Replace the current request with this document? Existing analyzed outputs remain until you analyze again.",
        )
      )
        return;
      setDraftRequest(text);
      setSourceFileName(file.name);
      setClipboardStatus(`Text extracted from ${file.name}.`);
    } catch (error) {
      const detail =
        error instanceof Error ? error.message : "Unknown PDF parsing error.";
      setValidation(`Could not read ${file.name}. ${detail}`);
    } finally {
      setIsReadingFile(false);
      input.value = "";
    }
  }

  async function handleAudioChange(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;

    const fileName = file.name.toLowerCase();
    const supported =
      file.type.startsWith("audio/") ||
      [".mp3", ".wav", ".m4a", ".ogg", ".flac", ".aac", ".webm"].some(
        (extension) => fileName.endsWith(extension),
      );
    if (!supported) {
      setValidation("Choose an MP3, WAV, M4A, OGG, FLAC, AAC, or WebM file.");
      input.value = "";
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      setValidation("Choose an audio file smaller than 25 MB.");
      input.value = "";
      return;
    }

    setValidation("");
    setStatus("");
    setClipboardStatus("");
    setIsReadingFile(true);
    try {
      const form = new FormData();
      form.append("audio", file, file.name);
      const response = await fetch("/api/source/voice/transcribe", {
        method: "POST",
        body: form,
        signal: AbortSignal.timeout(120000),
      });
      const result = (await response.json().catch(() => null)) as {
        text?: string;
        detail?: string;
        error?: string;
      } | null;
      if (!response.ok)
        throw new Error(
          result?.detail || result?.error || "Voice transcription failed.",
        );
      if (!result?.text) throw new Error("No speech could be recognized.");

      setDraftRequest(
        draftRequest.trim()
          ? `${draftRequest.trim()}\n\n${result.text}`
          : result.text,
      );
      setSourceFileName(file.name);
      setClipboardStatus(`Voice text extracted from ${file.name}.`);
    } catch (error) {
      const detail =
        error instanceof Error ? error.message : "Voice transcription failed.";
      setValidation(`Could not transcribe ${file.name}. ${detail}`);
    } finally {
      setIsReadingFile(false);
      input.value = "";
    }
  }

  async function pasteFromClipboard() {
    setClipboardStatus("");
    try {
      if (!navigator.clipboard?.readText) throw new Error("Unsupported");
      const text = await navigator.clipboard.readText();
      if (
        enhanced &&
        draftRequest.trim() &&
        text !== draftRequest &&
        !window.confirm("Replace the request text with clipboard contents?")
      )
        return;
      updateRequest(text);
      setClipboardStatus("Request pasted from your clipboard.");
    } catch {
      setClipboardStatus(
        "Clipboard access is unavailable. Paste manually using Ctrl+V, Cmd+V or your device paste menu.",
      );
    }
  }

  function requestExample(example: ProjectExample) {
    setExamplesOpen(false);
    examplesButton.current?.focus();
    if (draftRequest.trim() && draftRequest !== example.request) {
      setPendingExample(example);
      return;
    }
    setDraftRequest(example.request);
    setSourceFileName(null);
    setValidation("");
    setStatus("");
  }

  function closeReplacementDialog() {
    replaceDialog.current?.close();
    setPendingExample(null);
  }

  function confirmExampleReplacement() {
    if (!pendingExample) return;
    setDraftRequest(pendingExample.request);
    setSourceFileName(null);
    setValidation("");
    setStatus("");
    closeReplacementDialog();
  }

  function clearRequest() {
    if (!draftRequest && !project) return;
    if (
      enhanced &&
      !window.confirm(
        "Clear the request text? Existing analyzed outputs remain available.",
      )
    )
      return;
    setDraftRequest("");
    setSourceFileName(null);
    setValidation("");
    setStatus("");
    setClipboardStatus("Request cleared.");
  }

  async function runAnalysis() {
    if (enhanced && reference.trim()) {
      setValidation("Add the reference URL or clear it before continuing.");
      return;
    }
    if (mode) {
      if (freelancer && draftRequest !== analysisResult?.request) {
        setValidation(
          "This demo only includes its prepared analysis. Your draft is kept; sign in to analyze a new request.",
        );
        return;
      }
      if (freelancer && requestDetails.title.trim()) {
        updateBriefProjectTitle(requestDetails.title.trim());
        if (project)
          setProject({ ...project, title: requestDetails.title.trim() });
      }
      navigate(routes.workspace.requirements);
      return;
    }
    if (analysisPending.current || isReadingFile) return;
    if (changeRequests.length) {
      setValidation(
        "Analysis replacement is unavailable while change requests are recorded because the current importer would discard them. Copy your package from Review & Copy; change-aware analysis needs integration.",
      );
      return;
    }
    analysisTrigger.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    if (!draftRequest.trim()) {
      setValidation(
        individual
          ? "Enter your idea or requirements before continuing."
          : "Enter a client request before continuing.",
      );
      setStatus("");
      return;
    }
    setValidation("");
    setStatus("");
    if (
      enhanced &&
      project &&
      !window.confirm(
        "Analyze again? On success, the new analysis replaces workspace edits and resets human review. Cancel to keep the current work.",
      )
    )
      return;
    analysisPending.current = true;
    setIsSubmitting(true);
    try {
      const answers =
        (!freelancer || connected) && analysisResult?.request === draftRequest
          ? enhanced
            ? workspaceAnswers(clarificationAnswers, clientQuestions)
            : clarificationAnswers
          : [];
      const analysis = await analyzeGuestRequest(draftRequest, answers);
      if (freelancer) {
        importAnalysis(analysis, answers, [], requestDetails);
        navigate(routes.workspace.requirements);
        return;
      }
      if (individual) importAnalysis(analysis, answers, [], requestDetails);
      navigate(routes.report.href, {
        state: {
          requestText: draftRequest,
          references: individual ? requestDetails.references : [],
          sourceFileName,
          clarificationAnswers: answers,
          analysis,
        },
      });
    } catch (error) {
      if (error instanceof GuestAllowanceUsed) {
        guestDialog.current?.showModal();
        return;
      }
      setStatus(
        error instanceof Error
          ? error.message
          : "An unexpected error occurred while analyzing this request.",
      );
    } finally {
      analysisPending.current = false;
      setIsSubmitting(false);
    }
  }

  function analyzeRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (selectedSample) {
      if (reference.trim() || requestDetails.references.length || !completeSampleRequest(setSharedDraftRequest, draftRequest, requestDetails.title)) {
        setValidation("This demo supports the original request without added references. Restore that input to continue; your draft is saved.");
        return;
      }
      navigate("/workspace/projects?request=sample&section=requirements");
      return;
    }
    void runAnalysis();
  }

  return (
    <div
      className={`request-analyzer${freelancer ? " professional-analyzer" : ""}`}
    >
      <GuestRegistrationDialog
        dialogRef={guestDialog}
        onClose={() => {
          guestDialog.current?.close();
          analysisTrigger.current?.focus();
        }}
      />
      {mode && (
        <p className="request-help" role="note">
          Sample workspace: the analysis action opens the bundled findings. Your
          text is not sent to an API.
        </p>
      )}
      <ol className="analyzer-workflow" aria-label="Project workflow">
        {["Request", "Requirements", "Brief", "Review"].map((stage, index) => (
          <li
            key={stage}
            className={stage === "Request" ? "current" : ""}
            aria-current={stage === "Request" ? "step" : undefined}
          >
            <span>{stage}</span>
            {index < 3 ? <ChevronDown size={14} aria-hidden="true" /> : null}
          </li>
        ))}
      </ol>

      <div className="analyzer-heading">
        <span className="workspace-eyebrow">Request Analyzer</span>
        <h1>
          {individual
            ? "What would you like to clarify?"
            : "Understand before you build."}
        </h1>
        <p>
          {individual
            ? "Turn your ideas and notes into clear requirements. Start with what you know."
            : "Turn your client's words into clear project requirements."}
        </p>
        {!freelancer && (
          <p className="role-page-guidance">{config.pageGuidance.analyze}</p>
        )}
        {freelancer && (
          <p>
            {connected
              ? `${selectedSample ? "Demo · " : ""}Client request: ${requestDetails.clientName || "Selected client"} · ${requestDetails.title}`
              : "Independent analysis · no client selected"}
          </p>
        )}
      </div>

      <div className="analyzer-layout">
        <form
          className={`request-composer${isSubmitting ? " analysis-loading-container" : ""}`}
          onSubmit={analyzeRequest}
          noValidate
          aria-label={isSubmitting ? "Analyzing your request" : undefined}
          aria-busy={isReadingFile || isSubmitting}
        >
          {freelancer && (
            <fieldset
              className="freelancer-details"
              disabled={isSubmitting || isReadingFile}
            >
              <legend>Project Name</legend>
              <label>
                Project Name
                <MicInput
                  maxLength={120}
                  value={requestDetails.title}
                  onChange={(e) =>
                    setRequestDetails({
                      ...requestDetails,
                      title: e.target.value,
                    })
                  }
                />
              </label>
            </fieldset>
          )}
          <div className="composer-label-row">
            <label htmlFor="original-request">
              {individual
                ? "Your idea or requirements"
                : freelancer
                  ? "Requirement Description"
                  : "Original client request"}
            </label>
            {requestChangedFromProject ? (
              <span className="edited-project-note">
                <AlertCircle size={15} aria-hidden="true" />
                Edited after analysis
              </span>
            ) : null}
          </div>
          <p id="request-help" className="request-help">
            Include the original wording so ScopeSeed can identify requirements
            and their source evidence.
          </p>
          <MicTextarea
            id="original-request"
            name="originalRequest"
            value={draftRequest}
            rows={10}
            placeholder={
              individual
                ? "Describe your idea, or paste your notes here…"
                : "Paste your client's original message, email or project description here..."
            }
            aria-invalid={validation ? "true" : "false"}
            aria-describedby={`request-help request-counts${
              validation ? " request-error" : ""
            }${status ? " analysis-status" : ""}`}
            readOnly={sampleLocked}
            onChange={(event) => updateRequest(event.target.value)}
            disabled={isReadingFile || isSubmitting}
          />
          {sourceFileName ? (
            <p className="request-file-name">
              Loaded file: {sourceFileName}
            </p>
          ) : null}

          {validation ? (
            <p id="request-error" className="request-validation" role="alert">
              <AlertCircle size={16} aria-hidden="true" />
              {validation}
            </p>
          ) : null}

          <div className="composer-toolbar">
            <div className="composer-actions">
              <input
                id="request-pdf-upload"
                className="analyzer-file-input"
                type="file"
                accept={
                  enhanced
                    ? ".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                    : ".pdf,application/pdf"
                }
                onChange={handlePdfChange}
                disabled={isReadingFile || isSubmitting || sampleLocked}
                aria-label={enhanced ? "Upload a PDF or DOCX" : "Upload a PDF"}
              />
              <label
                className="composer-upload-button"
                htmlFor="request-pdf-upload"
              >
                <Upload size={16} aria-hidden="true" />
                {enhanced ? "Upload PDF or DOCX" : "Upload PDF"}
              </label>
              <input
                id="request-audio-upload"
                className="analyzer-file-input"
                type="file"
                accept="audio/*,.mp3,.wav,.m4a,.ogg,.flac,.aac,.webm"
                onChange={handleAudioChange}
                disabled={isReadingFile || isSubmitting || sampleLocked}
                aria-label="Upload an audio file"
              />
              <label
                className="composer-upload-button"
                htmlFor="request-audio-upload"
              >
                <Upload size={16} aria-hidden="true" />
                Upload Audio File
              </label>
              <button
                type="button"
                onClick={pasteFromClipboard}
                disabled={isReadingFile || isSubmitting || sampleLocked}
              >
                <Clipboard size={16} aria-hidden="true" />
                Paste from Clipboard
              </button>
              <button
                ref={examplesButton}
                type="button"
                aria-expanded={examplesOpen}
                aria-controls="example-request-selector"
                onClick={() => setExamplesOpen(!examplesOpen)}
                disabled={isReadingFile || isSubmitting || sampleLocked}
              >
                <FileText size={16} aria-hidden="true" />
                Try an Example
              </button>
              <button
                type="button"
                onClick={clearRequest}
                disabled={
                  !draftRequest || isReadingFile || isSubmitting || sampleLocked
                }
              >
                <Eraser size={16} aria-hidden="true" />
                Clear
              </button>
            </div>
            <div id="request-counts" className="request-counts">
              <span>{wordCount} words</span>
              <span>{characterCount} characters</span>
            </div>
          </div>

          {enhanced && (
            <section
              className="freelancer-references"
              aria-label="Project references"
            >
              <div>
                <label>
                  {freelancer ? "PDF Link / Reference Link" : "Reference URL"}
                  <input
                    type="url"
                    value={reference}
                    disabled={isSubmitting}
                    placeholder="https://example.com"
                    onChange={(e) => setReference(e.target.value)}
                  />
                </label>
                <button
                  type="button"
                  className="workspace-secondary-action"
                  disabled={!reference.trim() || isSubmitting || isReadingFile}
                  onClick={async () => {
                    try {
                      const url = new URL(reference.trim());
                      if (!["http:", "https:"].includes(url.protocol))
                        throw new Error();
                      setIsReadingFile(true);
                      setValidation("");
                      const response = await fetch("/api/source/fetch", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ url: url.href }),
                        signal: AbortSignal.timeout(25000),
                      });
                      const result = (await response
                        .json()
                        .catch(() => null)) as {
                        text?: string;
                        error?: string;
                        detail?: string;
                      } | null;
                      if (!response.ok)
                        throw new Error(
                          result?.detail ||
                            result?.error ||
                            "The source URL could not be fetched.",
                        );
                      if (!result?.text)
                        throw new Error(
                          "No readable text was found at this source.",
                        );
                      setDraftRequest(
                        draftRequest.trim()
                          ? `${draftRequest.trim()}\n\n${result.text}`
                          : result.text,
                      );
                      setSourceFileName(url.hostname);
                      setRequestDetails({
                        ...requestDetails,
                        references: [
                          ...new Set([...requestDetails.references, url.href]),
                        ],
                      });
                      setReference("");
                      setClipboardStatus(
                        "Source text added to the source box.",
                      );
                    } catch (error) {
                      setValidation(
                        error instanceof Error &&
                          error.message !== "Invalid URL"
                          ? error.message
                          : "Enter a complete http or https reference URL.",
                      );
                    } finally {
                      setIsReadingFile(false);
                    }
                  }}
                >
                  Add reference
                </button>
              </div>
              <p className="request-help">
                Google Docs and public Google Drive files are added to the
                source box. Other links remain references.
              </p>
              <ul>
                {requestDetails.references.map((url) => (
                  <li key={url}>
                    {url}
                    <button
                      type="button"
                      disabled={isSubmitting}
                      aria-label={`Remove reference ${url}`}
                      onClick={() =>
                        setRequestDetails({
                          ...requestDetails,
                          references: requestDetails.references.filter(
                            (item) => item !== url,
                          ),
                        })
                      }
                    >
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {clipboardStatus ? (
            <p className="clipboard-status" role="status">
              {clipboardStatus}
            </p>
          ) : null}

          {examplesOpen ? (
            <section
              id="example-request-selector"
              className="example-request-selector"
              aria-label="Example requests"
            >
              <div className="example-selector-heading">
                <div>
                  <span>Predefined examples</span>
                  <p>Loading an example does not submit it for analysis.</p>
                </div>
                <button
                  type="button"
                  aria-label="Close examples"
                  onClick={() => setExamplesOpen(false)}
                >
                  <X size={18} aria-hidden="true" />
                </button>
              </div>
              <div className="example-selector-list">
                {projectExamples.map((example) => (
                  <button
                    type="button"
                    key={example.id}
                    onClick={() => requestExample(example)}
                    disabled={isReadingFile || isSubmitting}
                  >
                    <span>{example.category}</span>
                    <strong>{example.title}</strong>
                  </button>
                ))}
              </div>
            </section>
          ) : null}

          {status ? (
            <div id="analysis-status" className="analysis-status" role="status">
              <AlertCircle size={18} aria-hidden="true" />
              <div>
                <strong>Analysis unavailable</strong>
                <p>{status}</p>
              </div>
            </div>
          ) : null}

          <div className="analyzer-primary-row">
            <button
              className="analyze-button"
              title={selectedSample ? "Show prepared analysis; no live AI call" : undefined}
              type="submit"
              disabled={isReadingFile || isSubmitting}
            >
              <FlaskConical size={18} aria-hidden="true" />
              {isSubmitting ? "Analyzing…" : "Analyze Request"}
            </button>
            {status ? (
              <button
                className="analyze-retry"
                type="button"
                onClick={() => void runAnalysis()}
                disabled={isSubmitting || isReadingFile}
              >
                <RotateCcw size={16} aria-hidden="true" />
                Retry
              </button>
            ) : null}
          </div>
          {isReadingFile ? (
            <p className="clipboard-status" role="status">
              Extracting text from your file…
            </p>
          ) : null}
          {isSubmitting ? (
            <WorkspaceAnalysisLoading />
          ) : null}
        </form>

        <aside className="analyzer-context" aria-label="Analysis guidance">
          <div className="role-guidance">
            <span>For your working style</span>
            <p>{roleGuidance}</p>
          </div>
          <div className="classification-guide">
            <h2>What will be identified</h2>
            <div>
              <span
                className="classification-icon confirmed"
                aria-hidden="true"
              >
                <Check size={15} />
              </span>
              <p>
                <strong>Confirmed</strong>
                {individual
                  ? "What you explicitly requested."
                  : "What your client explicitly requested."}
              </p>
            </div>
            <div>
              <span className="classification-icon unclear" aria-hidden="true">
                ?
              </span>
              <p>
                <strong>Unclear</strong>
                What needs a better explanation.
              </p>
            </div>
            <div>
              <span className="classification-icon missing" aria-hidden="true">
                –
              </span>
              <p>
                <strong>Missing</strong>
                What has not been specified.
              </p>
            </div>
          </div>
          <p className="review-guidance">
            Findings still require human review. ScopeSeed should preserve exact
            source evidence and never present missing information as confirmed.
          </p>
        </aside>
      </div>

      <dialog
        ref={replaceDialog}
        className="replace-request-dialog"
        aria-labelledby="replace-request-title"
        onCancel={(event) => {
          event.preventDefault();
          closeReplacementDialog();
        }}
      >
        <div className="replace-request-content">
          <h2 id="replace-request-title">Replace the current request?</h2>
          <p>
            Loading this example will replace the current text in the composer.
            The example will not be analyzed automatically.
          </p>
          {project ? (
            <p>
              {individual
                ? "A successful new analysis replaces your current workspace outputs after confirmation."
                : "Analyzing this request creates a report and leaves the existing workspace outputs unchanged."}
            </p>
          ) : null}
          <div className="replace-request-actions">
            <button type="button" onClick={closeReplacementDialog}>
              Cancel
            </button>
            <button type="button" onClick={confirmExampleReplacement}>
              Replace and Load Example
            </button>
          </div>
        </div>
      </dialog>
    </div>
  );
}
