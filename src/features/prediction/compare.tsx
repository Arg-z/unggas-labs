"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { Locale } from "@/lib/i18n";
import { Badge, Card, PageHeader } from "@/components/ui";
import { initPredictionStorage, listModelArtifacts } from "@/lib/prediction/db";
import type { ModelArtifact } from "@/lib/prediction/schema";
import { TARGETS } from "@/lib/prediction/targets";

export function ModelComparison({ locale }: { locale: Locale }) {
  const [models, setModels] = useState<ModelArtifact[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [error, setError] = useState("");

  useEffect(() => { void (async () => { try { await initPredictionStorage(); setModels(await listModelArtifacts()); } catch (err) { setError(err instanceof Error ? err.message : "Model registry could not load."); } })(); }, []);

  const chosen = useMemo(() => models.filter((model) => selected.includes(`${model.modelId}@${model.modelVersion}`)), [models, selected]);
  const targets = new Set(chosen.map((model) => model.targetId));
  const units = new Set(chosen.map((model) => model.targetUnit));
  const sameMetadata = targets.size <= 1 && units.size <= 1 && chosen.length >= 2 && chosen.every((model) => model.trainingDatasetId === chosen[0].trainingDatasetId && model.trainingDatasetVersion === chosen[0].trainingDatasetVersion && model.evaluation.splitStrategy === chosen[0].evaluation.splitStrategy);
  // The artifact contract does not retain split membership. Even matching
  // metadata cannot establish a common held-out set, so ranking is blocked.
  const rankingBlocked = chosen.length >= 2;
  const metricKeys = [...new Set(chosen.flatMap((model) => Object.keys(model.evaluation.metrics)))].sort();

  function toggle(key: string) {
    setSelected((current) => current.includes(key) ? current.filter((item) => item !== key) : current.length >= 4 ? current : [...current, key]);
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <PageHeader eyebrow="Product 003 · Model comparison" title="Compare held-out metrics" lead="Compares each artifact's reported held-out metrics. Cross-target or cross-unit pooling is blocked; different splits are labelled, not silently merged." />
        <div className="flex flex-wrap gap-2"><Link href="/poultry-prediction/models" className="inline-flex min-h-10 items-center rounded-md border border-line px-3 text-sm">Models</Link><Link href="/poultry-prediction/history" className="inline-flex min-h-10 items-center rounded-md border border-line px-3 text-sm">History</Link></div>
      </div>
      {error ? <p role="alert" className="mt-4 rounded-md border border-red-500/30 px-3 py-2 text-sm text-red-700 dark:text-red-300">{error}</p> : null}
      <Card className="mt-6 p-4">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-muted">Select up to four artifacts</h2>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {models.map((model) => { const key = `${model.modelId}@${model.modelVersion}`; return <label key={key} className="flex items-start gap-2 rounded-md border border-line px-3 py-2 text-xs"><input type="checkbox" className="mt-0.5 h-4 w-4" checked={selected.includes(key)} onChange={() => toggle(key)} /><span><strong>{model.modelId}</strong> v{model.modelVersion} · {model.targetId} · {model.modelFamily}<span className="mt-1 block text-muted">{model.evaluation.splitStrategy} · {TARGETS[model.targetId].name[locale]}</span></span></label>; })}
        </div>
        {models.length === 0 ? <p className="mt-3 text-xs text-muted">No models available. Train and save a model first.</p> : null}
      </Card>
      {chosen.length > 0 ? (
        <Card className="mt-4 p-4">
          <div className="flex flex-wrap items-center gap-2"><h2 className="text-sm font-semibold uppercase tracking-wider text-muted">Artifact-reported metrics — not a ranking</h2><Badge tone={rankingBlocked ? "warn" : "neutral"}>{rankingBlocked ? "ranking blocked" : "select two models"}</Badge></div>
          <p role="alert" className="mt-2 text-xs leading-relaxed text-red-700 dark:text-red-300">Model ranking is blocked: the artifact contract does not retain observation identifiers or split membership, so a common held-out evaluation cannot be established. {sameMetadata ? "Metadata matches, but that is not sufficient for ranking." : "Targets, units, datasets or split strategies also differ."} Treat the table as individual artifact inspection only.</p>
          <div className="mt-3 overflow-x-auto"><table className="w-full min-w-[640px] text-left text-xs"><thead className="border-b border-line text-muted"><tr><th className="py-2">Artifact</th><th>Target</th><th>Split</th>{metricKeys.map((key) => <th key={key}>{key}</th>)}</tr></thead><tbody>{chosen.map((model) => <tr key={`${model.modelId}@${model.modelVersion}`} className="border-b border-line/60"><td className="py-2">{model.modelId} v{model.modelVersion}</td><td>{model.targetId} ({model.targetUnit})</td><td>{model.evaluation.splitStrategy}</td>{metricKeys.map((key) => <td key={key}>{model.evaluation.metrics[key] === undefined ? "—" : Number(model.evaluation.metrics[key]).toFixed(4)}</td>)}</tr>)}</tbody></table></div>
          <p className="mt-3 text-xs leading-relaxed text-muted">These are the reported metrics from each artifact, not a new common-holdout evaluation. Different split strategies, datasets or age ranges make numerical ranking non-comparable. No production eligibility is inferred.</p>
        </Card>
      ) : null}
    </div>
  );
}
