import type { Metadata } from "next";
import { PageHeader, Card } from "@/components/ui";

export const metadata: Metadata = {
  title: "Feed formulation documentation",
  description: "Technical documentation for the UnggasLabs Feed Formulation Engine.",
  alternates: { canonical: "/feed-formulation/documentation" },
};

const DOCS = [
  ["SRS.md", "Requirements, scope and acceptance criteria."],
  ["ARCHITECTURE.md", "Modules, data flow and worker boundary."],
  ["OPTIMIZATION_ENGINE.md", "Solver choice, adapter, statuses and diagnostics."],
  ["MATHEMATICAL_MODEL.md", "Objective, constraints, units and tolerances."],
  ["INGREDIENT_DATABASE.md", "Schema, provenance, quality flags and limits."],
  ["NUTRIENT_REQUIREMENTS.md", "Profile sources and known gaps."],
  ["SCIENTIFIC_REFERENCES.md", "Citation list and what each source supports."],
  ["UNIT_CONVERSION.md", "Canonical units, as-fed/dry-matter conversion."],
  ["DATA_VALIDATION.md", "Input, model and result validation rules."],
  ["TESTING.md", "Unit, optimization, integration and regression tests."],
  ["PERFORMANCE.md", "Benchmark method and honest reporting status."],
  ["USER_GUIDE.md", "Workspace operation and interpretation."],
  ["ROADMAP.md", "Released scope and deferred features."],
];

export default function FeedDocsPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-12">
      <PageHeader eyebrow="Feed Formulation Engine" title="Documentation" lead="The repository is the source of truth. This page indexes the product-specific documentation." />
      <div className="mt-8 grid gap-3 sm:grid-cols-2">
        {DOCS.map(([file, summary]) => (
          <Card key={file} className="p-4">
            <p className="font-mono text-sm font-medium">docs/feed-formulation/{file}</p>
            <p className="mt-1 text-sm leading-relaxed text-muted">{summary}</p>
          </Card>
        ))}
      </div>
      <p className="mt-6 text-sm text-muted">Repository: <a className="text-accent hover:underline" href="https://github.com/Arg-z/unggas-labs" target="_blank" rel="noopener noreferrer">github.com/Arg-z/unggas-labs</a></p>
    </div>
  );
}
