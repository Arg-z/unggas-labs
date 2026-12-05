import type { Metadata } from "next";
import Link from "next/link";
import { getLocale } from "@/lib/locale";
import { PageHeader, Card, Badge } from "@/components/ui";
import { INGREDIENTS } from "@/data/feed/ingredients";
import { REQUIREMENT_PROFILES } from "@/data/feed/requirements";

export const metadata: Metadata = {
  title: "Feed Formulation Engine",
  description: "Least-cost poultry feed formulation with a real linear-programming solver, transparent constraints and independent verification.",
  alternates: { canonical: "/feed-formulation" },
};

const LINKS = [
  ["/feed-formulation/workspace", "Formulation workspace", "Select ingredients, set constraints and solve."],
  ["/feed-formulation/ingredients", "Ingredient database", "Reference ingredients, prices and custom ingredients."],
  ["/feed-formulation/nutrient-requirements", "Nutrient requirements", "Reference profiles and their sources."],
  ["/feed-formulation/saved-formulas", "Saved formulas", "Local formulations and project export."],
  ["/feed-formulation/comparison", "Comparison", "Compare cost, composition and nutrients."],
  ["/feed-formulation/sensitivity", "Sensitivity", "Re-solve price scenarios and inspect substitution."],
  ["/feed-formulation/methodology", "Methodology", "The LP model, solver, tolerances and limits."],
  ["/feed-formulation/references", "References", "Scientific and technical sources."],
  ["/feed-formulation/documentation", "Documentation", "Architecture, model, data and testing notes."],
];

export default async function FeedFormulationPage() {
  const locale = await getLocale();
  return (
    <div className="mx-auto max-w-6xl px-4 py-12">
      <PageHeader
        eyebrow="Product 002"
        title="Feed Formulation Engine"
        lead="Precision nutrition through mathematical optimization. Least-cost formulation runs locally with HiGHS WebAssembly; every result is recalculated and checked independently before it is shown as valid."
      />
      <div className="mt-6 flex flex-wrap gap-2">
        <Badge tone="accent">HiGHS LP solver</Badge>
        <Badge>Client-side</Badge>
        <Badge>{INGREDIENTS.length} reference ingredients</Badge>
        <Badge>{REQUIREMENT_PROFILES.length} profiles</Badge>
        <Badge tone="warn">Reference data needs review</Badge>
      </div>

      <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {LINKS.map(([href, title, summary]) => (
          <Link key={href} href={href}>
            <Card className="h-full p-4 transition-colors hover:border-accent/50">
              <h2 className="font-medium text-foreground">{title}</h2>
              <p className="mt-1.5 text-sm leading-relaxed text-muted">{summary}</p>
            </Card>
          </Link>
        ))}
      </div>

      <section className="mt-10 grid gap-6 lg:grid-cols-2">
        <Card className="p-5">
          <h2 className="font-semibold">What the engine actually does</h2>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-relaxed text-muted">
            <li>Minimizes Σ priceᵢ × inclusionᵢ subject to a 100% mass balance.</li>
            <li>Applies minimum and maximum nutrient constraints and ingredient inclusion bounds.</li>
            <li>Supports locked ingredients, stock limits, manual formulations and price scenarios.</li>
            <li>Recomputes nutrients and cost from the final composition, independent of the solver output.</li>
            <li>Returns infeasible or invalid models as failures, never as a valid ration.</li>
          </ul>
        </Card>
        <Card className="p-5">
          <h2 className="font-semibold">What it does not claim</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            A mathematically optimal ration is not automatically safe, complete or profitable. Ingredient values are
            secondary reference transcriptions and must be replaced with laboratory analyses. Anti-nutritional factors,
            processing, mycotoxins, digestibility, animal health and local feed regulation are outside the model.
            Consult a qualified poultry nutritionist before commercial use.
          </p>
          <p className="mt-3 text-sm text-muted">
            Scientific descriptions are English; interface chrome follows the selected language.
          </p>
          <p className="mt-3 text-xs text-muted">Current locale: {locale}.</p>
        </Card>
      </section>
    </div>
  );
}
