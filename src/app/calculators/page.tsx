import type { Metadata } from "next";
import Link from "next/link";
import { getLocale } from "@/lib/locale";
import { t } from "@/lib/i18n";
import { CALCULATORS, CATEGORIES, SEARCH_INDEX, calculatorsInCategory } from "@/lib/calculations";
import { CalculatorDirectory } from "@/components/directory";
import { PageHeader } from "@/components/ui";

export const metadata: Metadata = {
  title: "Calculator directory",
  description: `${CALCULATORS.length} scientific poultry calculators across growth, egg production, nutrition, hatchery, population, housing, water and economics.`,
  alternates: { canonical: "/calculators" },
};

export default async function CalculatorsPage() {
  const locale = await getLocale();

  return (
    <div className="mx-auto max-w-6xl px-4 py-12">
      <PageHeader
        eyebrow={t(locale, "navCalculators")}
        title={`${CALCULATORS.length} poultry calculators`}
        lead="Every entry documents its formula, units, assumptions and references. Search by name or browse a category."
      />

      <div className="mt-8 flex flex-wrap gap-2">
        {CATEGORIES.map((category) => (
          <Link
            key={category.id}
            href={`/calculators/${category.slug}`}
            className="rounded-full border border-line bg-surface px-3 py-1 text-sm hover:bg-surface-2"
          >
            {category.name[locale]}
            <span className="ml-1.5 text-xs text-muted">{calculatorsInCategory(category.id).length}</span>
          </Link>
        ))}
      </div>

      <div className="mt-8">
        <CalculatorDirectory entries={SEARCH_INDEX} locale={locale} />
      </div>
    </div>
  );
}
