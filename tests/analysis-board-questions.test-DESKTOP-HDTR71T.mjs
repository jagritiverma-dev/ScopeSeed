import test from "node:test";
import assert from "node:assert/strict";
import { boardQuestions } from "../src/features/workspace/utils/analysisBoardQuestions.ts";
import { projectExamples } from "../src/shared/data/projectExamples.ts";

test("manual analysis mapping preserves multi-finding question IDs, priority and recorded edits", () => {
  const finding = {
    id: "delivery",
    title: "Delivery date",
    status: "unclear",
    quote: "ASAP",
    explanation: "No date specified",
    question: "",
  };
  const source = {
    questions: [
      {
        id: "q-date",
        finding_ids: ["launch", "delivery"],
        question: "What is the deadline?",
        priority: "high",
        options: [],
      },
    ],
  };
  const existing = [
    {
      id: "q-date",
      findingId: "launch",
      wording: "Which date and time zone?",
      response: "1 May",
      priority: "high",
      active: false,
    },
  ];
  const before = JSON.stringify({ source, existing, finding });
  assert.deepEqual(boardQuestions(finding, existing, source), existing);
  assert.equal(JSON.stringify({ source, existing, finding }), before);
  const generated = boardQuestions(finding, [], source)[0];
  assert.equal(generated.id, "q-date");
  assert.equal(generated.priority, "high");
  assert.equal(generated.active, false);
});

test("demo findings use their own questions, never confirmed or excluded findings", () => {
  for (const finding of projectExamples[0].findings) {
    const questions = boardQuestions(finding, [], null);
    if (finding.status === "confirmed" || finding.exclusion)
      assert.equal(questions.length, 0);
    else {
      assert.equal(questions[0].wording, finding.question);
      assert.equal(questions[0].findingId, finding.id);
    }
  }
});

test("fallback questions are contextual, duplicate and unrelated questions are omitted", () => {
  const finding = {
    id: "budget",
    title: "Budget range",
    status: "missing",
    quote: null,
    explanation: "Not supplied",
    question: "",
  };
  const fallback = boardQuestions(finding, [], null)[0];
  assert.match(fallback.wording, /Budget range/);
  assert.equal(fallback.active, false);
  const questions = [
    { ...fallback, id: "one", wording: "What budget?" },
    { ...fallback, id: "two", wording: " what BUDGET? " },
    { ...fallback, id: "other", findingId: "hosting", wording: "Which host?" },
  ];
  assert.equal(boardQuestions(finding, questions, null).length, 1);
});
