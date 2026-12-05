import type { Metadata } from "next";
import { getLocale } from "@/lib/locale";
import { t } from "@/lib/i18n";
import { CALCULATORS, CATEGORIES } from "@/lib/calculations";
import { PageHeader, Card, Badge } from "@/components/ui";

export const metadata: Metadata = {
  title: "Changelog",
  description: "Release history and methodology changes for UnggasLabs Poultry Calculator.",
  alternates: { canonical: "/changelog" },
};

const RELEASES = [
  {
    version: "0.1.0",
    date: "2026-12-05",
    tag: "Initial release",
    items: [
      `${CALCULATORS.length} calculators across ${CATEGORIES.length} categories.`,
      "Shared formula engine for FCR, IP and EPEF; one implementation per formula.",
      "Bilingual interface (English and Indonesian) with scientific prose in English.",
      "Client-side evaluation, favorites and recent-calculator history in localStorage.",
      "Formula, worked example, assumptions, limitations, validation status and references on every page.",
      "Security headers, CSP, sitemap, robots and JSON-LD breadcrumbs.",
    ],
  },
];

export default async function ChangelogPage() {
  const locale = await getLocale();

  return (
    <div className="mx-auto max-w-3xl px-4 py-12">
      <PageHeader
        eyebrow="Changelog"
        title="Release history"
        lead="Methodology changes are versioned per calculator. This page records product-level releases."
      />
      <ol className="mt-8 space-y-4">
        {RELEASES.map((release) => (
          <li key={release.version}>
            <Card className="p-5">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-mono text-lg font-semibold text-foreground">v{release.version}</h2>
                <Badge tone="accent">{release.tag}</Badge>
                <span className="text-xs text-muted">{release.date}</span>
              </div>
              <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-muted">
                {release.items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </Card>
          </li>
        ))}
      </ol>
      <p className="mt-8 text-xs text-muted">
        {CALCULATORS.length} calculators, method version 1.0.0. {t(locale, "scientificNote")}
      </p>
    </div>
  );
}
