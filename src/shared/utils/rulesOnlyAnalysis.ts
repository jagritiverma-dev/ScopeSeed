import type {
  AnalysisQuestion,
  ClarificationAnswer,
  ConfirmedFinding,
  Evidence,
  OpenFinding,
  PromptAnalysis,
} from "./promptReport.ts";
import { isPromptAnalysis } from "./promptReport.ts";

type SourceText = {
  text: string;
  source: "request" | "answer";
  answerId?: string;
};

function evidenceFor(
  source: SourceText,
  quote: string,
  index: number,
): Evidence {
  const occurrence = source.text.slice(0, index).split(quote).length;
  return source.source === "answer"
    ? {
        source: "answer",
        answer_id: source.answerId!,
        quote,
        occurrence,
      }
    : { source: "request", quote, occurrence };
}

function requestClauses(source: SourceText) {
  const clauses: Array<{ text: string; index: number }> = [];
  const expression = /[^.!?\n]+/gu;
  for (const match of source.text.matchAll(expression)) {
    const raw = match[0];
    const leadingWhitespace = raw.length - raw.trimStart().length;
    const text = raw.trim();
    if (text) {
      clauses.push({
        text,
        index: (match.index ?? 0) + leadingWhitespace,
      });
    }
  }
  return clauses;
}

function explicitFindings(sources: SourceText[]): ConfirmedFinding[] {
  const action =
    /\b(?:build|create|design|develop|add|include|provide|support|integrate|allow|show|display|send|store|track|accept|use|must|shall|need|require)\b/iu;
  const exclusion =
    /\b(?:don't|do not|doesn't|does not|not need|no need|exclude|without)\b/iu;
  return sources
    .flatMap((source) =>
      requestClauses(source)
        .filter((clause) => action.test(clause.text) && !exclusion.test(clause.text))
        .map((clause) => ({ source, ...clause })),
    )
    .slice(0, 20)
    .map(({ source, text, index }, position) => ({
      id: `explicit-${position + 1}`,
      title: `Explicit request ${position + 1}`,
      detail:
        "This statement appears in the source text. A rules-only review does not assess its completeness or feasibility.",
      evidence: [evidenceFor(source, text, index)],
      evidenceQuote: text,
    }));
}

function openFinding(
  id: string,
  title: string,
  detail: string,
  questionText: string,
  evidence: Evidence[],
  required: boolean,
): { finding: OpenFinding; question: AnalysisQuestion } {
  const questionId = `question-${id}`;
  return {
    finding: {
      id,
      title,
      detail,
      evidence,
      evidenceQuote: evidence[0]?.quote ?? "",
      question_ids: [questionId],
    },
    question: {
      id: questionId,
      finding_ids: [id],
      question: questionText,
      required,
      priority: required ? "high" : "medium",
      options: [],
      condition: null,
    },
  };
}

const vaguePatterns = [
  /\bmodern\b/giu,
  /\bpremium\b/giu,
  /\b(?:quick|quickly|fast)\b/giu,
  /\b(?:easy|simple|intuitive)\b/giu,
  /\buser[ -]friendly\b/giu,
  /\bsecure\b/giu,
  /\bscalable\b/giu,
  /\baffordable\b/giu,
  /\bASAP\b/giu,
  /\bsoon\b/giu,
];

const missingChecks = [
  {
    id: "deadline",
    title: "Delivery date",
    question: "Is there a target delivery or launch date?",
    pattern: /\b(?:deadline|due date|launch date|delivery date|by \w+ \d+)\b/iu,
  },
  {
    id: "audience",
    title: "Target users",
    question: "Who are the primary users or audience?",
    pattern: /\b(?:users?|customers?|audience|visitors?|admins?)\b/iu,
  },
  {
    id: "success",
    title: "Acceptance criteria",
    question: "What should be demonstrated for the work to be accepted?",
    pattern: /\b(?:acceptance criteria|success criteria|approved|approval|verified|test)\b/iu,
  },
  {
    id: "platform",
    title: "Target platform",
    question: "Which platform or device should the solution support?",
    pattern: /\b(?:website|web app|ios|android|mobile|desktop|browser|platform)\b/iu,
  },
  {
    id: "content",
    title: "Content responsibility",
    question: "Who will provide the copy, images, and other project content?",
    pattern: /\b(?:content|copy|images?|photos?|assets?|provide)\b/iu,
  },
  {
    id: "scope",
    title: "Scope boundaries",
    question: "Which features or workflows are explicitly in scope, and what should be excluded?",
    pattern: /\b(?:in scope|out of scope|exclude|excluded|not included|phase|feature list|workflow)\b/iu,
  },
  {
    id: "roles",
    title: "Roles and permissions",
    question: "Which user roles are needed, and what may each role view or change?",
    pattern: /\b(?:roles?|permissions?|access|administrator|admin|staff|manager|owner)\b/iu,
  },
  {
    id: "data",
    title: "Data handling",
    question: "What information must be collected, stored, exported, or deleted?",
    pattern: /\b(?:data|records?|database|store|save|export|delete|retention|privacy)\b/iu,
  },
  {
    id: "integrations",
    title: "External integrations",
    question: "Does the solution need to connect to any existing services or systems?",
    pattern: /\b(?:integrat(?:e|ion)|api|third.party|existing system|payment|email service|crm)\b/iu,
  },
  {
    id: "errors",
    title: "Failure behavior",
    question: "How should the main workflow behave when input is invalid or a service is unavailable?",
    pattern: /\b(?:error|failure|offline|retry|invalid input|unavailable|fallback|exception)\b/iu,
  },
  {
    id: "testing",
    title: "Testing approach",
    question: "Which scenarios and devices must be covered before acceptance?",
    pattern: /\b(?:test(?:ing)?|qa|acceptance|verified|devices?|browsers?)\b/iu,
  },
  {
    id: "handoff",
    title: "Launch and handoff",
    question: "Who will deploy, maintain, and receive documentation for the finished work?",
    pattern: /\b(?:deploy|deployment|hosting|maintain|maintenance|handoff|documentation|training)\b/iu,
  },
  {
    id: "workflow",
    title: "Workflow steps",
    question: "What are the main steps users take from starting this task to completing it?",
    pattern: /\b(?:workflow|steps?|journey|process|submit|checkout|book|schedule|complete|sign.?up)\b/iu,
  },
  {
    id: "business_rules",
    title: "Business rules",
    question: "What rules determine which actions or outcomes are allowed?",
    pattern: /\b(?:rule|eligib(?:le|ility)|limit|threshold|calculation|formula|condition|policy)\b/iu,
  },
  {
    id: "statuses",
    title: "Status changes",
    question: "Which statuses can an item have, and what moves it between them?",
    pattern: /\b(?:status|state|pending|approved|rejected|cancelled|completed|transition)\b/iu,
  },
  {
    id: "notifications",
    title: "User notifications",
    question: "Which events should notify users, and how should those notices reach them?",
    pattern: /\b(?:notific(?:ation|ations|y)|alert|reminder|email|sms|text message|push)\b/iu,
  },
  {
    id: "validation",
    title: "Input validation",
    question: "What information is required, and how should invalid or incomplete input be handled?",
    pattern: /\b(?:validat(?:e|ion)|required field|form|input|format|incomplete|invalid)\b/iu,
  },
  {
    id: "security",
    title: "Security and privacy",
    question: "Does the project have specific security, privacy, or data-retention requirements?",
    pattern: /\b(?:security|secure|privacy|personal data|sensitive|encrypt|retention|compliance)\b/iu,
  },
  {
    id: "accessibility",
    title: "Accessibility needs",
    question: "Are there accessibility or language requirements the experience must support?",
    pattern: /\b(?:accessib(?:ility|le)|wcag|screen reader|keyboard|locali[sz]|translation|language)\b/iu,
  },
  {
    id: "migration",
    title: "Existing data migration",
    question: "Does existing information need to be imported or migrated into the new solution?",
    pattern: /\b(?:migrat(?:e|ion)|import|existing data|legacy|spreadsheet|transfer records)\b/iu,
  },
  {
    id: "operations",
    title: "Ongoing operations",
    question: "Who will manage routine updates and support after launch?",
    pattern: /\b(?:operations?|support|owner|administrator|manage|update|maintenance)\b/iu,
  },
];

export function analyzeRequestRulesOnly(
  requestText: string,
  clarificationAnswers: ClarificationAnswer[] = [],
): PromptAnalysis {
  if (!requestText.trim()) {
    throw new Error("Enter request text before running a rules-only review.");
  }
  if (
    !clarificationAnswers.every(
      (answer) =>
        typeof answer.answer_id === "string" &&
        typeof answer.question_id === "string" &&
        typeof answer.question === "string" &&
        typeof answer.text === "string",
    )
  ) {
    throw new Error("The clarification answers are invalid.");
  }

  const sources: SourceText[] = [
    { source: "request", text: requestText },
    ...clarificationAnswers.map((answer) => ({
      source: "answer" as const,
      answerId: answer.answer_id,
      text: answer.text,
    })),
  ];
  const confirmed = explicitFindings(sources);
  const unclearResults: Array<ReturnType<typeof openFinding>> = [];
  const missingResults: Array<ReturnType<typeof openFinding>> = [];

  for (const source of sources) {
    for (const pattern of vaguePatterns) {
      pattern.lastIndex = 0;
      for (const match of source.text.matchAll(pattern)) {
        if (unclearResults.length >= 20) break;
        const quote = match[0];
        const id = `unclear-${unclearResults.length + 1}`;
        unclearResults.push(
          openFinding(
            id,
            `Vague wording: ${quote}`,
            `“${quote}” is subjective or does not define a measurable target. This local rule flags wording for human review; it does not infer a preferred interpretation.`,
            `What specific outcome or measurable criterion should “${quote}” mean?`,
            [evidenceFor(source, quote, match.index ?? 0)],
            true,
          ),
        );
      }
    }
  }

  const combinedText = sources.map((source) => source.text).join("\n");
  for (const check of missingChecks) {
    check.pattern.lastIndex = 0;
    if (!check.pattern.test(combinedText)) {
      missingResults.push(
        openFinding(
          `missing-${check.id}`,
          check.title,
          "This common planning detail was not detected by the local rules. It may not apply to every project.",
          check.question,
          [],
          false,
        ),
      );
    }
  }

  const unclear = unclearResults.map((result) => result.finding);
  const missing = missingResults.map((result) => result.finding);
  const questions = [
    ...unclearResults.map((result) => result.question),
    ...missingResults.map((result) => result.question),
  ];
  const firstClause = requestClauses(sources[0])[0]?.text;
  const analysis: PromptAnalysis = {
    original_request: requestText,
    goal:
      firstClause?.slice(0, 240) ??
      "Local rules-only review of the submitted request.",
    readiness: questions.some((question) => question.required)
      ? "needs_answers"
      : "ready_with_defaults",
    prompt_score: null,
    counts: {
      confirmed: confirmed.length,
      unclear: unclear.length,
      missing: missing.length,
    },
    confirmed,
    unclear,
    missing,
    conditionals: [],
    conflicts: [],
    exclusions: [],
    questions,
    brief: [
      {
        label: "Review mode",
        value:
          "Local rules-only review. Explicit statements are listed as confirmed; flagged gaps and wording require human review.",
        finding_ids: [
          ...confirmed.map((finding) => finding.id),
          ...unclear.map((finding) => finding.id),
          ...missing.map((finding) => finding.id),
        ],
        question_ids: questions.map((question) => question.id),
      },
    ],
    deliverables: [],
    technical_dependencies: [],
    handoff_documentation: [],
    developer_defaults: [],
  };

  if (!isPromptAnalysis(analysis, clarificationAnswers)) {
    throw new Error("The local rules-only review produced invalid report data.");
  }
  return analysis;
}
