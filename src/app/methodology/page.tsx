import type { Metadata } from "next";
import Link from "next/link";
import { getLocale } from "@/lib/locale";
import { t } from "@/lib/i18n";
import { CALCULATORS, CATEGORIES } from "@/lib/calculations";
import { PageHeader, Card, Badge } from "@/components/ui";

export const metadata: Metadata = {
  title: "Scientific methodology",
  description:
    "How UnggasLabs classifies formulas, handles validation status, units, rounding, rejected inputs and scientific limitations.",
  alternates: { canonical: "/methodology" },
};

export default async function MethodologyPage() {
  const locale = await getLocale();
  const counts = {
    verified: CALCULATORS.filter((calculator) => calculator.validationStatus === "verified").length,
    experimental: CALCULATORS.filter((calculator) => calculator.validationStatus === "experimental").length,
    unverified: CALCULATORS.filter((calculator) => calculator.validationStatus === "unverified").length,
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-12">
      <PageHeader
        eyebrow={t(locale, "navMethodology")}
        title="Scientific methodology"
        lead="A calculator is only as trustworthy as its stated assumptions. This page records how formulas are classified, verified and presented."
      />

      <div className="mt-8 grid gap-3 sm:grid-cols-3">
        <Card className="p-4"><p className="text-xs text-muted">{t(locale, "verified")}</p><p className="mt-1 text-2xl font-semibold">{counts.verified}</p></Card>
        <Card className="p-4"><p className="text-xs text-muted">{t(locale, "experimental")}</p><p className="mt-1 text-2xl font-semibold">{counts.experimental}</p></Card>
        <Card className="p-4"><p className="text-xs text-muted">{t(locale, "unverified")}</p><p className="mt-1 text-2xl font-semibold">{counts.unverified}</p></Card>
      </div>

      <div className="mt-10 space-y-8 text-sm leading-relaxed text-muted">
        <section>
          <h2 className="text-lg font-semibold text-foreground">Formula classes</h2>
          <dl className="mt-3 space-y-3">
            <div><dt className="font-medium text-foreground">Definitional</dt><dd>A direct consequence of a definition, e.g. FCR = feed / gain. The equation is not disputed; the inputs still are.</dd></div>
            <div><dt className="font-medium text-foreground">Empirical</dt><dd>An index or coefficient fitted to industry practice, e.g. Performance Index and EPEF. Useful for comparison, not a biological law.</dd></div>
            <div><dt className="font-medium text-foreground">Technical estimate</dt><dd>A planning approximation such as ventilation airflow per kilogram of live weight. Requires local engineering verification.</dd></div>
            <div><dt className="font-medium text-foreground">Strain standard</dt><dd>A reference value published by a breeding company for a named strain and age. Never applied across species or strains.</dd></div>
          </dl>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-foreground">Validation status</h2>
          <ul className="mt-3 list-disc space-y-2 pl-5">
            <li><Badge tone="accent">{t(locale, "verified")}</Badge> the equation follows a published definition and its references are traceable.</li>
            <li><Badge tone="warn">{t(locale, "experimental")}</Badge> conventional or empirical; usable with context, not presented as validated biology.</li>
            <li><Badge>{t(locale, "unverified")}</Badge> reserved for methods whose primary source could not be confirmed. No calculator is currently in this class.</li>
          </ul>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-foreground">Numbers, units and rounding</h2>
          <p className="mt-3">
            Inputs are converted to one base unit per dimension before calculation: grams for mass, litres for
            volume, kilocalories for energy, days for time. Intermediate results are never rounded; rounding happens
            only when the value is displayed, using the precision declared by each output.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-foreground">Rejected inputs</h2>
          <p className="mt-3">
            Missing values, non-numeric text, negative quantities, zero denominators, non-finite results, whole-number
            fields with decimals, and impossible values such as fertile eggs exceeding eggs set are blocked with an
            explicit message. A blank field is never treated as zero.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-foreground">What this platform refuses to claim</h2>
          <ul className="mt-3 list-disc space-y-2 pl-5">
            <li>No Excellent / Good / Poor rating without a verifiable benchmark for that strain, age and system.</li>
            <li>No universal recommendation that depends on climate, strain, housing or market.</li>
            <li>No invented reference, DOI, page number or standard value.</li>
            <li>No cross-species transfer of a parameter without stating it.</li>
          </ul>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-foreground">Categories</h2>
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">
            {CATEGORIES.map((category) => (
              <li key={category.id}>
                <Link className="text-accent hover:underline" href={`/calculators/${category.slug}`}>
                  {category.name[locale]}
                </Link>
                <span className="ml-2 text-xs">{CALCULATORS.filter((item) => item.category === category.id).length}</span>
              </li>
            ))}
          </ul>
        </section>

        <p className="border-t border-line pt-4 text-xs">
          Full written specification: repository <code>docs/SCIENTIFIC_METHODOLOGY.md</code> and{" "}
          <code>docs/CALCULATOR_SPECIFICATION.md</code>. {t(locale, "scientificNote")}
        </p>
      </div>
    </div>
  );
}
