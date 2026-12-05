import type { Metadata } from "next";
import { PageHeader, Card } from "@/components/ui";

export const metadata: Metadata = {
  title: "Feed formulation methodology",
  description: "Linear-programming model, HiGHS solver, tolerances, verification, infeasibility diagnostics and scientific limits.",
  alternates: { canonical: "/feed-formulation/methodology" },
};

export default function FeedMethodologyPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-12">
      <PageHeader eyebrow="Feed Formulation Engine" title="Methodology" lead="A linear program is only as honest as its constraints and data. This page records the model, the solver and the checks applied before a result is presented." />
      <div className="mt-8 space-y-5 text-sm leading-relaxed text-muted">
        <Card className="p-5">
          <h2 className="text-base font-semibold text-foreground">Mathematical model</h2>
          <p className="mt-2">Minimize Z = Σ cᵢxᵢ subject to Σxᵢ = 1, Lⱼ ≤ Σ aⱼᵢxᵢ ≤ Uⱼ, and minᵢ ≤ xᵢ ≤ maxᵢ, xᵢ ≥ 0. xᵢ is the as-fed fraction of ingredient i; cᵢ is price per kg; aⱼᵢ is nutrient j per kg of ingredient i.</p>
          <p className="mt-2">Fixed inclusions set xᵢ lower = upper. Stock limits cap the upper bound at stock/batch. The objective is cost per kg; batch cost is the objective multiplied by batch mass.</p>
        </Card>
        <Card className="p-5">
          <h2 className="text-base font-semibold text-foreground">Solver</h2>
          <p className="mt-2">HiGHS 1.16 is compiled to WebAssembly (MIT licence) and runs client-side in a Web Worker. The adapter uses CPLEX LP text, simplex, presolve and a 10 s time limit. No server or feed data upload is involved.</p>
          <p className="mt-2">Solver status is mapped explicitly: optimal, feasible, infeasible, unbounded, time limit, numerical error, invalid model or unavailable. Infeasible is never displayed as a ration.</p>
        </Card>
        <Card className="p-5">
          <h2 className="text-base font-semibold text-foreground">Independent verification</h2>
          <p className="mt-2">The final composition is recomputed from ingredient data. Mass balance, every hard nutrient bound, inclusion bounds, cost and finiteness are checked with a documented tolerance of 1e-6. If verification fails, the result is returned as a numerical error and composition is withheld.</p>
        </Card>
        <Card className="p-5">
          <h2 className="text-base font-semibold text-foreground">Infeasibility and sensitivity</h2>
          <p className="mt-2">When infeasible, the engine re-solves with one nutrient constraint removed at a time and reports constraints that explain the conflict. This is diagnostic, not a relaxed recommendation. Sensitivity re-solves price scenarios; shadow prices are shown only when the solver returns finite duals and are local values, not safety advice.</p>
        </Card>
        <Card className="p-5">
          <h2 className="text-base font-semibold text-foreground">Limits</h2>
          <p className="mt-2">The model is linear. It does not represent nutrient interactions, digestibility kinetics, anti-nutritional factors, feed processing, mycotoxins, animal health, welfare limits or market constraints that are not entered. Reference ingredient and requirement values are secondary transcriptions and require laboratory and professional review.</p>
        </Card>
      </div>
    </div>
  );
}
