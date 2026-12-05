import type { Metadata } from "next";
import Link from "next/link";
import { getLocale } from "@/lib/locale";
import { t } from "@/lib/i18n";
import { CALCULATORS } from "@/lib/calculations";
import { PageHeader, Card } from "@/components/ui";

export const metadata: Metadata = {
  title: "Documentation",
  description: "Architecture, specification, methodology, testing and deployment documentation for UnggasLabs Poultry Calculator.",
  alternates: { canonical: "/documentation" },
};

const DOCS = [
  ["ARCHITECTURE.md", "Layers, registry, engine, rendering and data flow."],
  ["SRS.md", "Software requirements and acceptance criteria."],
  ["CALCULATOR_SPECIFICATION.md", "Input, output, unit and formula contract for all 40 calculators."],
  ["SCIENTIFIC_METHODOLOGY.md", "Formula classes, validation policy, rounding and rejected inputs."],
  ["SCIENTIFIC_REFERENCES.md", "Citation list and what each source supports."],
  ["TESTING.md", "Unit, integration and end-to-end test strategy."],
  ["DEPLOYMENT.md", "Docker, systemd, nginx and TLS on a VPS."],
  ["ROADMAP.md", "Released scope and deliberately deferred products."],
  ["DESIGN_SYSTEM.md", "Colour tokens, type scale, components and layout rules."],
  ["I18N.md", "Bilingual interface model and translation policy."],
  ["SECURITY_MODEL.md", "Trust boundaries, input handling, CSP and privacy."],
  ["PERFORMANCE.md", "Targets, design choices and how to measure honestly."],
];

export default async function DocumentationPage() {
  const locale = await getLocale();

  return (
    <div className="mx-auto max-w-4xl px-4 py-12">
      <PageHeader
        eyebrow={t(locale, "navDocs")}
        title="Documentation"
        lead={`Implementation notes for a registry of ${CALCULATORS.length} calculators. The repository is the source of truth; this page indexes it.`}
      />
      <div className="mt-8 grid gap-3 sm:grid-cols-2">
        {DOCS.map(([file, summary]) => (
          <Card key={file} className="p-4">
            <p className="font-mono text-sm font-medium">docs/{file}</p>
            <p className="mt-1 text-sm leading-relaxed text-muted">{summary}</p>
          </Card>
        ))}
      </div>
      <div className="mt-8 space-y-3 text-sm leading-relaxed text-muted">
        <p>
          Repository:{" "}
          <a className="text-accent hover:underline" href="https://github.com/Arg-z/unggas-labs" target="_blank" rel="noopener noreferrer">
            github.com/Arg-z/unggas-labs
          </a>
        </p>
        <p>
          Adding a calculator means adding one registry entry with inputs, outputs, formula, references and a pure
          compute function. No UI change is required; the directory, search, metadata, sitemap and tests pick it up.
        </p>
        <p>
          <Link className="text-accent hover:underline" href="/methodology">{t(locale, "navMethodology")}</Link>{" "}
          · <Link className="text-accent hover:underline" href="/references">{t(locale, "navReferences")}</Link>
        </p>
      </div>
    </div>
  );
}
