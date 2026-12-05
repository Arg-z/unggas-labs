import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";
import { SensitivityRunner } from "@/features/feed-formulation/sensitivity-runner";

export const metadata: Metadata = {
  title: "Feed formulation sensitivity",
  description: "Re-solve least-cost poultry formulations under ingredient price changes.",
  alternates: { canonical: "/feed-formulation/sensitivity" },
};

export default function SensitivityPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-10">
      <PageHeader eyebrow="Feed Formulation Engine" title="Sensitivity analysis" lead="Re-solve the last formulation with changed ingredient prices. Scenario results are recalculated formulations, not forecasts." />
      <div className="mt-8"><SensitivityRunner /></div>
    </div>
  );
}
