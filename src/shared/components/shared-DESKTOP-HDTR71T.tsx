import { Play } from "lucide-react";
import { Link } from "react-router-dom";
import { useRef, type ReactNode } from "react";
import {
  statusIcons,
  statusLabels,
  type Status,
} from "../data/homepageExamples";

import { BrandLogo } from "./BrandLogo";
export function Logo({ compact = false }: { compact?: boolean }) {
  return <BrandLogo compact={compact} />;
}
export function StatusLabel({ status }: { status: Status }) {
  return (
    <span className={`status ${status}`}>
      <span aria-hidden="true">{statusIcons[status]}</span>{" "}
      {statusLabels[status]}
    </span>
  );
}
export function Actions({ label = "Is My Brief Perfect ?" }: { label?: string }) {
  return (
    <div className="actions">
      <Link className="button secondary demo-cta-button" to="/demo">
        <Play size={16} aria-hidden="true" /> {label}
      </Link>
    </div>
  );
}
export function Heading({
  eyebrow,
  title,
  children,
}: {
  eyebrow: string;
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="section-heading">
      <span className="eyebrow">{eyebrow}</span>
      <h2>{title}</h2>
      {children && <p>{children}</p>}
    </div>
  );
}
export function Tabs({
  id,
  labels,
  selected,
  onSelect,
  children,
}: {
  id: string;
  labels: string[];
  selected: number;
  onSelect: (index: number) => void;
  children: ReactNode;
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  return (
    <>
      <div className="tabs" role="tablist" aria-label={id.replaceAll("-", " ")}>
        {labels.map((label, i) => (
          <button
            key={label}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="tab"
            id={`${id}-tab-${i}`}
            aria-selected={selected === i}
            aria-controls={`${id}-panel`}
            tabIndex={selected === i ? 0 : -1}
            onClick={() => onSelect(i)}
            onKeyDown={(event) => {
              let next = i;
              if (event.key === "ArrowRight") next = (i + 1) % labels.length;
              else if (event.key === "ArrowLeft")
                next = (i - 1 + labels.length) % labels.length;
              else if (event.key === "Home") next = 0;
              else if (event.key === "End") next = labels.length - 1;
              else return;
              event.preventDefault();
              onSelect(next);
              refs.current[next]?.focus();
            }}
          >
            {label}
          </button>
        ))}
      </div>
      <div
        role="tabpanel"
        id={`${id}-panel`}
        aria-labelledby={`${id}-tab-${selected}`}
        tabIndex={0}
      >
        {children}
      </div>
    </>
  );
}
