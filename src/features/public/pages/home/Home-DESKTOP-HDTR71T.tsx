import {
  FileCheck2,
  ListChecks,
  MessagesSquare,
  ScanSearch,
} from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { Actions, Heading } from "../../../../shared/components/shared";
import {
  DevicePreview,
  EvidenceDemo,
  OutputsPreview,
  RequestTransformation,
} from "../../components/HomeDemos";
import { audiences as originalAudiences } from "../../../../shared/data/homepageExamples";
const audiences = originalAudiences
  .filter((item) => item.name !== "Agency" && item.name !== "Developer")
  .map((item) =>
    item.name === "Freelancer"
      ? { ...item, name: "Freelancer / Developer" }
      : item,
  )
  .concat([
    {
      name: "Individual",
      title: "Make your own idea clearer.",
      description:
        "Review requirements, answer open questions and create your personal brief and checklist.",
      concerns: ["What do I need?", "What is unclear?", "What comes next?"],
      short: "A focused brief for your own project.",
      accent: "client",
    },
  ]);

import { routes } from "../../../../app/routes";
import { HomeVideo } from "./HomeVideo";

export function Home() {
  const [role, setRole] = useState(0);
  const audience = audiences[role];
  return (
    <>
      <section
        className="hero"
        id="home"
        tabIndex={-1}
        aria-labelledby="hero-title"
      >
        <svg
          className="hero-ocean-motif"
          viewBox="0 0 560 220"
          fill="none"
          aria-hidden="true"
        >
          <path d="M8 168C94 112 180 208 266 150C350 94 436 168 552 66" />
          <path d="M18 194C112 142 198 226 292 172C378 122 454 178 548 108" />
          <circle cx="266" cy="150" r="7" />
          <circle cx="552" cy="66" r="7" />
        </svg>
        <div className="container">
          <div className="hero-top">
            <div>
              <div className="eyebrow hero-eyebrow">
                <span className="small-line" />A clearer start to every project
              </div>
              <h1 id="hero-title">
                <span className="hero-title-line">Clarity before</span>
                <em className="hero-title-line">creation.</em>
              </h1>
            </div>
            <div className="hero-intro">
              <p className="hero-description">
                Turn unclear client requests into clear, actionable project
                briefs.
              </p>
              <p>
                Understand what is confirmed, what needs clarification and what
                is missing before you start building.
              </p>
              <Actions label="What Am I Missing?" />
              <span className="hero-note">
                Less guesswork. More shared understanding.
              </span>
            </div>
          </div>
          <HomeVideo />
          <RequestTransformation id="examples-preview" />
          <RequestTransformation
            id="analyze-request"
            title="Analyze your request"
            description="Paste a request or upload a document to review its scope."
            variant="quality"
            sampleNote=""
          />
          <div className="hero-bottom">
            <span>Made for the work before the work.</span>
            <span>
              Freelancers / Developers <i /> Clients <i /> Individuals
            </span>
          </div>
        </div>
      </section>

      <section
        className="container product-capabilities"
        aria-label="From analysis to editable scope"
      >
        {[
          {
            icon: ScanSearch,
            title: "Evidence-based analysis",
            text: "Inspect confirmed, unclear, and missing requirements alongside source evidence.",
          },
          {
            icon: FileCheck2,
            title: "Editable project briefs",
            text: "Refine the analysis into a working brief that reflects your agreement.",
          },
          {
            icon: ListChecks,
            title: "Clear deliverables",
            text: "Review the work to be delivered and keep pending decisions visible.",
          },
          {
            icon: MessagesSquare,
            title: "Clarification questions",
            text: "Ask focused questions and preserve the answers as project context.",
          },
        ].map(({ icon: Icon, title, text }) => (
          <article key={title}>
            <Icon size={23} aria-hidden="true" />
            <h2>{title}</h2>
            <p>{text}</p>
          </article>
        ))}
      </section>

      <section
        className="section problem container"
        aria-labelledby="problem-title"
      >
        <div className="section-heading">
          <span className="eyebrow">The cost of assumptions</span>
          <h2 id="problem-title">
            One request.
            <br />
            <em>Different interpretations.</em>
          </h2>
          <p>
            Incomplete expectations can lead to unclear scope, repeated
            communication and avoidable rework.
          </p>
        </div>
        <div className="role-composition">
          <div
            className="role-switch"
            aria-label="View project concerns by role"
          >
            {audiences.map((item, index) => (
              <button
                key={item.name}
                aria-pressed={role === index}
                onClick={() => setRole(index)}
              >
                {item.name}
              </button>
            ))}
          </div>
          <div className={`role-story ${audience.accent}`}>
            <div className="shared-message">
              <span className="eyebrow">One client message</span>
              <blockquote>
                “Make it premium
                <br />
                and deliver it ASAP.”
              </blockquote>
              <span>Same words. Questions worth asking.</span>
            </div>
            <div className="role-insight" aria-live="polite">
              <span className="eyebrow">
                Through a {audience.name.toLowerCase()}’s lens
              </span>
              <h3>{audience.title}</h3>
              <p>{audience.description}</p>
              <div className="concerns">
                {audience.concerns.map((item) => (
                  <span key={item}>{item}</span>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="how-section" id="how-it-works" tabIndex={-1}>
        <div className="container section">
          <Heading
            eyebrow="How it works"
            title="From a message to a clear plan."
          />
          <ol className="steps">
            <li>
              <span className="step-symbol" aria-hidden="true">
                ≋
              </span>
              <h3>Paste a client request.</h3>
              <p>
                Start with the message you already have. Everyday language is
                enough.
              </p>
            </li>
            <li>
              <span className="step-symbol" aria-hidden="true">
                ⌕
              </span>
              <h3>Review the open decisions.</h3>
              <p>
                Check confirmed requirements, unclear expectations and missing
                information against the original words.
              </p>
            </li>
            <li>
              <span className="step-symbol" aria-hidden="true">
                ▤
              </span>
              <h3>Create your project outputs.</h3>
              <p>
                Review your brief, checklist and client questions, then copy
                them into your project workflow.
              </p>
            </li>
          </ol>
          <p className="section-footnote">
            Explore the process in the{" "}
            <Link to={routes.how.href}>How It Works guide</Link>, then explore a
            sample project or analyze your own request.
          </p>
        </div>
      </section>

      <section className="section evidence-section container">
        <Heading
          eyebrow="Clarity, with context"
          title="Understand the request. Not just the words."
        >
          See which information comes directly from the client and which
          decisions still need clarification.
        </Heading>
        <EvidenceDemo />
      </section>

      <section className="outputs-section" id="outputs" tabIndex={-1}>
        <div className="section container output-layout">
          <div>
            <Heading
              eyebrow="Useful from the first conversation"
              title="A brief you can make your own."
            >
              Edit your project brief, refine deliverables, and record answers
              to clarification questions before agreeing on scope.
            </Heading>
            <p className="output-aside">
              Your brief should make uncertainty visible, so a missing decision
              never quietly becomes a promise.
            </p>
            <Link className="button primary" to={routes.login.href}>
              Start a real project
            </Link>
            <p className="small-note">
              Your edits stay in this tab until you reload or close it. Copy
              your work before leaving.
            </p>
          </div>
          <OutputsPreview />
        </div>
      </section>

      <section className="section audience-section container">
        <Heading
          eyebrow="Designed for your work"
          title="Different work. One clearer starting point."
        />
        <div className="audience-strip">
          {audiences.map((item, i) => (
            <article className={`audience-item ${item.accent}`} key={item.name}>
              <span className="audience-symbol" aria-hidden="true">
                {["✦", "⌘", "◈", "◎"][i]}
              </span>
              <h3>
                {item.name === "Freelancer / Developer"
                  ? item.name
                  : item.name === "Individual"
                    ? "Individual"
                    : `${item.name}s`}
              </h3>
              <p>{item.short}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="device-section" id="download" tabIndex={-1}>
        <div className="section container device-layout">
          <div>
            <Heading
              eyebrow="A little more flexibility"
              title="Your workspace. Wherever you work."
            >
              ScopeSeed is designed as a responsive browser-based application,
              for desktop, tablet and mobile.
            </Heading>
            <details className="installation">
              <summary>
                Installation guidance{" "}
                <span className="planned">Browser support</span>
              </summary>
              <p>
                ScopeSeed includes PWA manifest and service worker resources.
                When installation is available, supported browsers may offer an
                install action or an “Add to Home Screen” option.
              </p>
              <p>
                Installation availability varies by browser and hosting context.
                No App Store or Google Play app is available.{" "}
                <Link to={routes.download.href}>
                  Explore device and browser guidance.
                </Link>
              </p>
            </details>
          </div>
          <DevicePreview />
        </div>
      </section>

      <section
        className="section trust-section container"
        id="privacy"
        tabIndex={-1}
      >
        <div>
          <span className="trust-symbol" aria-hidden="true">
            ◇
          </span>
          <Heading
            eyebrow="Clear about what we do"
            title="Your project. Your information."
          />
        </div>
        <div className="trust-copy">
          <p className="lead">
            Good decisions start with information you can inspect.
          </p>
          <ul className="trust-list">
            <li>
              <strong>Exact source evidence.</strong> These examples connect
              findings to the client’s actual words.
            </li>
            <li>
              <strong>Transparent uncertainty.</strong> Missing decisions stay
              visible. Review every output with a person before using it.
            </li>
            <li>
              <strong>Explore before you start.</strong> Interactive examples
              use predefined content. Submit your own request for analysis
              through ScopeSeed: a highly efficient model for your upcoming
              dreams.
            </li>
          </ul>
          <Link to={routes.help.href} className="text-link">
            Help & common questions
          </Link>
        </div>
      </section>

      <section className="help-section container" id="help" tabIndex={-1}>
        <h2>A few useful answers.</h2>
        <div className="faq-list">
          <details>
            <summary>Is the example analyzing my request?</summary>
            <p>
              Yes, a deep detailed analysis is done using our model. Just
              submit, sit &amp; satisfy.
            </p>
          </details>
          <details>
            <summary>What should I do with unclear requirements?</summary>
            <p>
              Ask the client a specific question, agree on the answer and update
              the brief before committing to scope or a deadline.
            </p>
          </details>
          <details>
            <summary>Can I start a project or install ScopeSeed yet?</summary>
            <p>
              Explore public examples or submit a request for analysis. Sign in
              to start a project. Install support depends on your
              browser and hosting environment.
            </p>
          </details>
        </div>
      </section>

      <section className="final-cta" id="get-started" tabIndex={-1}>
        <div className="container final-inner">
          <span className="eyebrow">A better beginning</span>
          <h2>
            Bring your next project
            <br />
            <em>into focus.</em>
          </h2>
          <p>
            Start with a client message. Leave with a clearer understanding of
            what needs to be done.
          </p>
          <Actions />
          <div className="availability" role="note">
            <strong>Your project workspace is available.</strong>
            <span>
              Choose your role, explore existing examples, and refine the
              results in your workspace.
            </span>
          </div>
        </div>
      </section>
    </>
  );
}
