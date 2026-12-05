"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Loader2, Play } from "lucide-react";
import type { SolveResult } from "@/lib/nutrition/types";
import { allIngredientsAsync, initFeedStorage, loadLastResultAsync } from "@/features/feed-formulation/db";
import { profileFromInput } from "@/features/feed-formulation/storage";
import { useOptimizer } from "@/features/feed-formulation/use-optimizer";
import { formatMoney, formatNumber } from "@/lib/nutrition/conversions";
import { Badge, Button, Card } from "@/components/ui";

export function SensitivityRunner() {
  const [baseline, setBaseline] = useState<SolveResult | null>(null);
  const optimizer = useOptimizer();

  useEffect(() => {
    void (async () => {
      await initFeedStorage();
      setBaseline(await loadLastResultAsync());
    })();
  }, []);

  if (!baseline) {
    return (
      <Card className="p-5 text-sm text-muted">
        Run an optimal formulation in the <Link className="text-accent hover:underline" href="/feed-formulation/workspace">workspace</Link> first. Sensitivity uses the last verified result stored in this browser.
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <Card className="flex flex-wrap items-center gap-3 p-4">
        <div>
          <p className="font-medium">{baseline.input.name}</p>
          <p className="text-xs text-muted">Baseline {baseline.status} · {baseline.objectivePerKg === null ? "—" : formatMoney(baseline.objectivePerKg)}/kg</p>
        </div>
        <Button className="ml-auto" onClick={() => void allIngredientsAsync().then((catalogue) => optimizer.runSensitivity(baseline.input, catalogue, profileFromInput(baseline.input)))} disabled={optimizer.running}>
          {optimizer.running ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />} Run scenarios
        </Button>
        <Button variant="outline" onClick={optimizer.cancel} disabled={!optimizer.running}>Cancel</Button>
      </Card>
      {optimizer.error ? <p className="text-sm text-amber-600">{optimizer.error}</p> : null}
      {optimizer.sensitivity ? (
        <>
          <p className="text-sm text-muted">{optimizer.sensitivity.note}</p>
          <Card className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead className="bg-surface-2 text-left text-xs text-muted"><tr><th className="p-2">Scenario</th><th className="p-2">Status</th><th className="p-2">Cost/kg</th><th className="p-2">Δ cost/kg</th><th className="p-2">Largest substitutions</th></tr></thead>
              <tbody>{optimizer.sensitivity.scenarios.map((scenario) => (
                <tr key={`${scenario.scope}-${scenario.priceChangePct}-${scenario.label}`} className="border-t border-line/70">
                  <td className="p-2">{scenario.label}</td>
                  <td className="p-2"><Badge tone={scenario.status === "optimal" ? "accent" : "warn"}>{scenario.status}</Badge></td>
                  <td className="p-2 font-mono">{scenario.costPerKg === null ? "—" : formatMoney(scenario.costPerKg)}</td>
                  <td className="p-2 font-mono">{scenario.deltaPerKg === null ? "—" : `${scenario.deltaPerKg >= 0 ? "+" : ""}${formatMoney(scenario.deltaPerKg)}`}</td>
                  <td className="p-2 text-xs text-muted">{scenario.changes.slice(0, 3).map((change) => `${change.ingredientId} ${change.deltaPct >= 0 ? "+" : ""}${formatNumber(change.deltaPct, 2)}%`).join(", ") || "none"}</td>
                </tr>
              ))}</tbody>
            </table>
          </Card>
        </>
      ) : null}
    </div>
  );
}
