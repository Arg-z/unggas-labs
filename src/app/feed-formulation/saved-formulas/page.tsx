import type { Metadata } from "next";
import { getLocale } from "@/lib/locale";
import { PageHeader } from "@/components/ui";
import { SavedFormulas } from "@/features/feed-formulation/saved-formulas";

export const metadata: Metadata = {
  title: "Saved feed formulas",
  description: "Local saved poultry formulations, project export and import.",
  alternates: { canonical: "/feed-formulation/saved-formulas" },
};

export default async function SavedPage() {
  const locale = await getLocale();
  return (
    <div className="mx-auto max-w-5xl px-4 py-10">
      <PageHeader eyebrow="Feed Formulation Engine" title="Saved formulas" lead="Formulations are stored in this browser only. Export a project file if you need a portable backup." />
      <div className="mt-8"><SavedFormulas locale={locale} /></div>
    </div>
  );
}
