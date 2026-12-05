import type { Metadata } from "next";
import { getLocale } from "@/lib/locale";
import { t } from "@/lib/i18n";
import { REFERENCES } from "@/data/references";
import { CALCULATORS } from "@/lib/calculations";
import { PageHeader, Card, Badge } from "@/components/ui";

export const metadata: Metadata = {
  title: "Scientific references",
  description: "Sources used by UnggasLabs calculators: FAO, NRC, breeder management guides, peer-reviewed journals and standards.",
  alternates: { canonical: "/references" },
};

export default async function ReferencesPage() {
  const locale = await getLocale();

  return (
    <div className="mx-auto max-w-4xl px-4 py-12">
      <PageHeader
        eyebrow={t(locale, "navReferences")}
        title="Scientific references"
        lead="Only sources that can be checked are listed. Where a calculator is conventional rather than published, its status says so instead of borrowing authority it does not have."
      />
      <ol className="mt-8 space-y-3">
        {REFERENCES.map((reference, index) => (
          <li key={reference.id}>
            <Card className="p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="text-sm font-medium text-foreground">[{index + 1}] {reference.authors} ({reference.year})</p>
                <Badge>{reference.type}</Badge>
              </div>
              <p className="mt-1 text-sm text-muted">{reference.title}. {reference.source}.</p>
              <div className="mt-2 flex flex-wrap items-center gap-3 text-xs">
                {reference.url ? (
                  <a className="text-accent hover:underline" href={reference.url} target="_blank" rel="noopener noreferrer">
                    Source link
                  </a>
                ) : (
                  <span className="text-muted">Print publication</span>
                )}
                <span className="text-muted">
                  Used by{" "}
                  {CALCULATORS.filter((calculator) => calculator.referenceIds.includes(reference.id)).length}{" "}
                  {t(locale, "calculatorCount")}
                </span>
              </div>
            </Card>
          </li>
        ))}
      </ol>
      <p className="mt-6 text-xs text-muted">
        Citation style is a short author-year form for readability. Full bibliographic detail is kept in{" "}
        <code>docs/SCIENTIFIC_REFERENCES.md</code>.
      </p>
    </div>
  );
}
