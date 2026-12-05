import type { Metadata } from "next";
import { getLocale } from "@/lib/locale";
import { PageHeader } from "@/components/ui";
import { Comparison } from "@/features/feed-formulation/comparison";

export const metadata: Metadata = {
  title: "Compare feed formulas",
  description: "Compare cost, ingredient inclusion and nutrient composition of two saved poultry formulations.",
  alternates: { canonical: "/feed-formulation/comparison" },
};

export default async function ComparisonPage() {
  const locale = await getLocale();
  return (
    <div className="mx-auto max-w-5xl px-4 py-10">
      <PageHeader eyebrow="Feed Formulation Engine" title="Formula comparison" lead="Compare two saved formulations using normalised units. Cheaper is not automatically biologically better." />
      <div className="mt-8"><Comparison locale={locale} /></div>
    </div>
  );
}
