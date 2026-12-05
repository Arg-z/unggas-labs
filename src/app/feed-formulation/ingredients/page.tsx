import type { Metadata } from "next";
import { getLocale } from "@/lib/locale";
import { PageHeader } from "@/components/ui";
import { IngredientManager } from "@/features/feed-formulation/ingredient-manager";

export const metadata: Metadata = {
  title: "Feed ingredient database",
  description: "Reference and custom poultry feed ingredients with provenance, prices and nutrient data.",
  alternates: { canonical: "/feed-formulation/ingredients" },
};

export default async function IngredientsPage() {
  const locale = await getLocale();
  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <PageHeader eyebrow="Feed Formulation Engine" title="Ingredient database" lead="Reference ingredients are read-only. Custom ingredients stay in this browser and are labelled unverified until you replace the values with laboratory analyses." />
      <div className="mt-8"><IngredientManager locale={locale} /></div>
    </div>
  );
}
