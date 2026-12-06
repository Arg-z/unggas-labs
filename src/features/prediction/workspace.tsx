"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Download, Play, Save } from "lucide-react";
import type { Locale } from "@/lib/i18n";
import { Badge, Button, Card, Field, Input, PageHeader, Select } from "@/components/ui";
import { getDataset, getDatasetVersion, initPredictionStorage, listDatasets, listObservations, saveModelArtifact, savePredictionHistory } from "@/lib/prediction/db";
import { predictFromArtifact, type TrainRequest, type TrainSuccess } from "@/lib/prediction/engine";
import type { DatasetMetadata, DatasetVersion, FeatureDefinition, Observation } from "@/lib/prediction/schema";
import { TARGETS, TARGET_IDS, type TargetId } from "@/lib/prediction/targets";
import type { ModelFamily } from "@/lib/prediction/models";
import { buildDiagnostics } from "@/lib/prediction/diagnostics";
import { batchRowsToCsv, batchTemplate, MAX_BATCH_ROWS, predictBatch, type BatchPredictionResult } from "@/lib/prediction/batch";
import { artifactFile } from "@/lib/prediction/artifact";
import { GrowthCurveChart, ObservedVsPredictedChart, ResidualChart } from "./charts";
import { usePredictionTrainer } from "./use-trainer";

const FEATURES: FeatureDefinition[] = [
  { id: "age", label: "Age (days)", sourceField: "ageDays", type: "numeric", unit: "day", requiredAtPrediction: true, missingPolicy: "reject" },
  { id: "sample", label: "Sample size", sourceField: "sampleSize", type: "numeric", unit: "count", requiredAtPrediction: false, missingPolicy: "allow" },
  { id: "species", label: "Species", sourceField: "species", type: "categorical", unit: null, requiredAtPrediction: true, missingPolicy: "reject" },
  { id: "sex", label: "Sex", sourceField: "sex", type: "categorical", unit: null, requiredAtPrediction: false, missingPolicy: "allow" },
  { id: "phase", label: "Production phase", sourceField: "productionPhase", type: "categorical", unit: null, requiredAtPrediction: false, missingPolicy: "allow" },
];

const FAMILY_LABELS: Record<ModelFamily, string> = {
  mean_baseline: "Mean baseline",
  simple_linear_regression: "Simple linear regression",
  multiple_linear_regression: "Multiple linear regression",
  ridge_regression: "Ridge regression",
  polynomial_regression: "Polynomial regression (degree 1–3)",
  gompertz: "Gompertz growth",
  logistic: "Logistic growth",
};

function defaultFamily(targetId: TargetId): ModelFamily {
  return targetId === "BW" ? "gompertz" : "multiple_linear_regression";
}

export function PredictionWorkspace({ locale }: { locale: Locale }) {
  const trainer = usePredictionTrainer();
  const [datasets, setDatasets] = useState<DatasetMetadata[]>([]);
  const [datasetId, setDatasetId] = useState("");
  const [dataset, setDataset] = useState<DatasetMetadata | null>(null);
  const [version, setVersion] = useState<DatasetVersion | null>(null);
  const [observations, setObservations] = useState<Observation[]>([]);
  const [targetId, setTargetId] = useState<TargetId>("BW");
  const [family, setFamily] = useState<ModelFamily>("gompertz");
  const [featureIds, setFeatureIds] = useState<string[]>(["age"]);
  const [splitStrategy, setSplitStrategy] = useState<"group" | "temporal">("group");
  const [degree, setDegree] = useState(2);
  const [ridge, setRidge] = useState(0.1);
  const [lastRequest, setLastRequest] = useState<TrainRequest | null>(null);
  const [predictionInputs, setPredictionInputs] = useState<Record<string, string>>({});
  const [prediction, setPrediction] = useState<{ value: number; interval: [number, number] | null; extrapolation: boolean } | null>(null);
  const [batchText, setBatchText] = useState("");
  const [batch, setBatch] = useState<BatchPredictionResult | null>(null);
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => { void (async () => { await initPredictionStorage(); setDatasets(await listDatasets()); })(); }, []);

  useEffect(() => {
    void (async () => {
      if (!datasetId) { setDataset(null); setVersion(null); setObservations([]); return; }
      const meta = await getDataset(datasetId);
      if (!meta) return;
      const [versionRecord, rows] = await Promise.all([getDatasetVersion(datasetId, meta.currentVersion), listObservations(datasetId, meta.currentVersion)]);
      setDataset(meta); setVersion(versionRecord); setObservations(rows);
      setFeatureIds(["age"]);
      setLastRequest(null); setBatch(null); setBatchText("");
    })();
  }, [datasetId]);

  const target = TARGETS[targetId];
  const derived = target.derivedFrom.length > 0;
  const availableFamilies = useMemo(() => {
    if (derived) return [];
    const set = new Set<ModelFamily>(["mean_baseline", ...target.compatibleModels.filter((item): item is ModelFamily => item in FAMILY_LABELS)]);
    return [...set];
  }, [derived, target.compatibleModels]);
  const selectedFeatures = FEATURES.filter((feature) => featureIds.includes(feature.id));
  const groups = new Set(observations.map((row) => row.flockId).filter(Boolean)).size;
  const temporal = observations.filter((row) => row.observationDate).length > 0;
  const completed = trainer.result?.status === "completed" ? trainer.result : null;
  const diagnostics = useMemo(() => {
    if (!completed || !lastRequest) return null;
    return buildDiagnostics(observations, lastRequest, completed.runtime);
  }, [completed, lastRequest, observations]);

  function changeTarget(next: TargetId) {
    setTargetId(next);
    setFamily(defaultFamily(next));
    setFeatureIds(["age"]);
    trainer.cancel();
  }

  function toggleFeature(id: string) {
    setFeatureIds((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
  }

  async function train() {
    if (!dataset || !version || observations.length === 0) { setMessage("Select a dataset with observations first."); return; }
    if (derived) { setMessage(`${targetId} is a derived target and cannot be trained directly.`); return; }
    setMessage(""); setBatch(null);
    const request: TrainRequest = {
      datasetId: dataset.datasetId,
      datasetVersion: version.version,
      targetId,
      family,
      features: selectedFeatures,
      splitStrategy,
      groupField: splitStrategy === "group" ? "flockId" : null,
      timeField: splitStrategy === "temporal" ? "observationDate" : null,
      allocation: { train: 0.6, validation: 0.2, test: 0.2 },
      preprocessing: { numeric: "standardize", categorical: "one_hot" },
      randomSeed: 42,
      degree,
      ridgeLambda: ridge,
    };
    setLastRequest(request);
    const result = await trainer.train(observations, request, dataset);
    if (result.status === "completed") seedPrediction(result);
  }

  function seedPrediction(result: TrainSuccess) {
    const input: Record<string, string> = {};
    for (const feature of result.runtime.features) {
      if (feature.type === "numeric") {
        const range = result.runtime.inputRanges[feature.id] ?? (result.runtime.family === "gompertz" || result.runtime.family === "logistic" ? result.runtime.inputRanges.ageDays : undefined);
        input[feature.id] = range ? String((range[0] + range[1]) / 2) : "0";
      } else input[feature.id] = "";
    }
    setPredictionInputs(input);
    setPrediction(null);
  }

  async function predict() {
    if (!trainer.result || trainer.result.status !== "completed" || !dataset || !version) return;
    const input: Record<string, number | string | null> = {};
    for (const feature of trainer.result.runtime.features) {
      const raw = predictionInputs[feature.id] ?? "";
      if (feature.type === "numeric") input[feature.id] = raw === "" ? null : Number(raw);
      else input[feature.id] = raw || null;
    }
    if (trainer.result.runtime.family === "gompertz" || trainer.result.runtime.family === "logistic") input.ageDays = predictionInputs.age ? Number(predictionInputs.age) : null;
    try {
      const value = predictFromArtifact(trainer.result.artifact, input);
      setPrediction(value);
      await savePredictionHistory({
        id: `pred-${crypto.randomUUID()}`,
        modelId: trainer.result.artifact.modelId,
        modelVersion: trainer.result.artifact.modelVersion,
        datasetId: dataset.datasetId,
        datasetVersion: version.version,
        targetId,
        input,
        value: value.value,
        interval: value.interval,
        extrapolation: value.extrapolation,
        createdAt: new Date().toISOString(),
      });
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Prediction failed.");
    }
  }

  async function saveModel() {
    if (!trainer.result || trainer.result.status !== "completed") return;
    setSaving(true);
    try {
      await saveModelArtifact(trainer.result.artifact);
      setMessage(`Saved model ${trainer.result.artifact.modelId} (${trainer.result.artifact.modelVersion}).`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Model could not be saved.");
    } finally { setSaving(false); }
  }

  function exportModel() {
    if (!trainer.result || trainer.result.status !== "completed") return;
    const blob = new Blob([JSON.stringify(trainer.result.artifact, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url; anchor.download = artifactFile(trainer.result.artifact); anchor.click();
    URL.revokeObjectURL(url);
  }

  function fillBatchTemplate() {
    if (completed) setBatchText(batchTemplate(completed.runtime.features));
  }

  function runBatch() {
    if (!completed) return;
    setBatch(predictBatch(batchText, completed.runtime.features, completed.artifact));
  }

  function exportBatch() {
    if (!batch || !completed || batch.rows.length === 0) return;
    const blob = new Blob([batchRowsToCsv(batch.rows, completed.runtime.features, completed.artifact.targetUnit)], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url; anchor.download = `${completed.artifact.modelId}-batch.csv`; anchor.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <PageHeader eyebrow="Product 003 · No-code workspace" title="Prediction workspace" lead="Configure a dataset, target, features and model. Training runs in a Web Worker; no dataset is uploaded." />
        <div className="flex flex-wrap gap-2">
          <Link href="/poultry-prediction/datasets" className="inline-flex min-h-10 items-center rounded-md border border-line px-3 text-sm hover:bg-surface-2">Datasets</Link>
          <Link href="/poultry-prediction/models" className="inline-flex min-h-10 items-center rounded-md border border-line px-3 text-sm hover:bg-surface-2">Models</Link>
          <Link href="/poultry-prediction/derived" className="inline-flex min-h-10 items-center rounded-md border border-line px-3 text-sm hover:bg-surface-2">Derived tools</Link>
        </div>
      </div>

      <Card className="mt-6 p-5">
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Dataset" htmlFor="pw-dataset"><Select id="pw-dataset" value={datasetId} onChange={(event) => setDatasetId(event.target.value)}><option value="">Select dataset</option>{datasets.map((item) => <option key={item.datasetId} value={item.datasetId}>{item.name} · v{item.currentVersion}</option>)}</Select></Field>
          <Field label="Prediction target" htmlFor="pw-target"><Select id="pw-target" value={targetId} onChange={(event) => changeTarget(event.target.value as TargetId)}>{TARGET_IDS.map((id) => <option key={id} value={id}>{id} — {TARGETS[id].name[locale]}</option>)}</Select></Field>
          {!derived ? <Field label="Model family" htmlFor="pw-family"><Select id="pw-family" value={family} onChange={(event) => setFamily(event.target.value as ModelFamily)}>{availableFamilies.map((item) => <option key={item} value={item}>{FAMILY_LABELS[item]}</option>)}</Select></Field> : null}
          {!derived ? <Field label="Split strategy" htmlFor="pw-split"><Select id="pw-split" value={splitStrategy} onChange={(event) => setSplitStrategy(event.target.value as "group" | "temporal")}><option value="group" disabled={groups < 3}>Group by flock ({groups} groups)</option><option value="temporal" disabled={!temporal}>Temporal by observation date</option></Select></Field> : null}
        </div>

        {derived ? <p className="mt-4 rounded-md border border-amber-500/30 bg-amber-500/5 px-3 py-2 text-sm text-amber-700 dark:text-amber-300">{targetId} is derived from {target.derivedFrom.join(" + ")}. It cannot be trained as an independent model. Use compatible parent predictions and the derivation contract: {target.limitations.join(" ")}</p> : (
          <>
            <fieldset className="mt-5">
              <legend className="text-sm font-medium">Input features</legend>
              <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {FEATURES.map((feature) => <label key={feature.id} className="flex items-center gap-2 rounded-md border border-line px-3 py-2 text-sm"><input type="checkbox" className="h-4 w-4" checked={featureIds.includes(feature.id)} onChange={() => toggleFeature(feature.id)} /> {feature.label}{feature.requiredAtPrediction ? " *" : ""}</label>)}
              </div>
            </fieldset>
            {family === "ridge_regression" ? <Field label="Ridge lambda" htmlFor="pw-ridge"><Input id="pw-ridge" type="number" min={0} step="any" value={ridge} onChange={(event) => setRidge(Number(event.target.value))} /></Field> : null}
            {family === "polynomial_regression" ? <Field label="Polynomial degree (1–3)" htmlFor="pw-degree"><Input id="pw-degree" type="number" min={1} max={3} step={1} value={degree} onChange={(event) => setDegree(Number(event.target.value))} /></Field> : null}
            <div className="mt-5 flex flex-wrap items-center gap-2">
              <Button onClick={() => void train()} disabled={trainer.status === "training" || !datasetId}><Play className="h-4 w-4" aria-hidden /> {trainer.status === "training" ? "Training…" : "Train model"}</Button>
              <Button variant="outline" onClick={() => trainer.cancel()} disabled={trainer.status !== "training"}>Cancel</Button>
              {completed ? <><Button variant="outline" onClick={() => void saveModel()} disabled={saving}><Save className="h-4 w-4" aria-hidden /> Save model</Button><Button variant="outline" onClick={exportModel}><Download className="h-4 w-4" aria-hidden /> Export model JSON</Button></> : null}
            </div>
          </>
        )}
        <p className="mt-3 text-xs text-muted">{version ? `Dataset version ${version.version} · ${observations.length} observations · ${version.contentHash.slice(0, 12)}…` : "Select a dataset to begin."}</p>
      </Card>

      {trainer.error ? <Card className="mt-4 border-red-500/30 p-4 text-sm text-red-700 dark:text-red-300">{trainer.error}</Card> : null}
      {trainer.result?.status === "failed" && !trainer.error ? <Card className="mt-4 border-red-500/30 p-4 text-sm text-red-700 dark:text-red-300">{trainer.result.message}</Card> : null}
      {completed ? (
        <>
          <div className="mt-4 grid gap-4 lg:grid-cols-[1.1fr_0.9fr]">
            <Card className="p-4">
              <div className="flex flex-wrap items-center gap-2"><h2 className="text-sm font-semibold uppercase tracking-wider text-muted">Training result</h2><Badge tone="accent">user_fitted</Badge><Badge>{Math.round(completed.durationMs)} ms</Badge></div>
              <p className="mt-2 text-xs text-muted">{completed.counts.observations} observations · train {completed.counts.training} · validation {completed.counts.validation} · test {completed.counts.test}</p>
              <table className="mt-3 w-full text-left text-xs"><thead className="border-b border-line text-muted"><tr><th className="py-2">Split</th><th>n</th><th>MAE</th><th>RMSE</th><th>R²</th><th>Bias</th></tr></thead><tbody>{(["train", "validation", "test"] as const).map((split) => { const metric = completed.metrics[split]; return <tr key={split} className="border-b border-line/60"><td className="py-2">{split}</td><td>{metric.n}</td><td>{metric.mae?.toFixed(3) ?? "—"}</td><td>{metric.rmse?.toFixed(3) ?? "—"}</td><td>{metric.r2?.toFixed(3) ?? "—"}</td><td>{metric.bias?.toFixed(3) ?? "—"}</td></tr>; })}</tbody></table>
              {completed.warnings.length > 0 ? <ul className="mt-3 list-disc space-y-1 pl-5 text-xs text-amber-700 dark:text-amber-300">{completed.warnings.map((warning) => <li key={warning}>{warning}</li>)}</ul> : null}
              <p className="mt-3 text-xs text-muted">Model {completed.artifact.modelId} · {completed.artifact.modelFamily} · production eligibility: {completed.artifact.productionEligible ? "eligible" : "not eligible"}. User-fitted models are not scientifically validated.</p>
            </Card>
            <Card className="p-4">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-muted">Prediction</h2>
              <div className="mt-3 space-y-3">
                {completed.runtime.features.map((feature) => feature.type === "numeric" ? <Field key={feature.id} label={`${feature.label}${feature.unit ? ` (${feature.unit})` : ""}`} htmlFor={`pred-${feature.id}`}><Input id={`pred-${feature.id}`} type="number" step="any" value={predictionInputs[feature.id] ?? ""} onChange={(event) => setPredictionInputs({ ...predictionInputs, [feature.id]: event.target.value })} /></Field> : <Field key={feature.id} label={feature.label} htmlFor={`pred-${feature.id}`}><Input id={`pred-${feature.id}`} value={predictionInputs[feature.id] ?? ""} onChange={(event) => setPredictionInputs({ ...predictionInputs, [feature.id]: event.target.value })} /></Field>)}
                <Button size="sm" onClick={() => void predict()}>Predict</Button>
                {prediction ? <div className="rounded-md border border-line bg-surface-2 p-3 text-sm"><p className="font-medium">{prediction.value.toFixed(4)} {completed.artifact.targetUnit}</p>{prediction.interval ? <p className="mt-1 text-xs text-muted">95% prediction interval: {prediction.interval[0].toFixed(3)}–{prediction.interval[1].toFixed(3)}</p> : <p className="mt-1 text-xs text-muted">Uncertainty unavailable for this model. Growth models and the mean baseline do not publish intervals.</p>}{prediction.extrapolation ? <p className="mt-1 flex items-center gap-1 text-xs text-amber-700 dark:text-amber-300"><AlertTriangle className="h-3.5 w-3.5" aria-hidden /> Outside the validated age range; exploratory only.</p> : null}</div> : null}
              </div>
            </Card>
          </div>

          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <Card className="p-4"><h2 className="text-sm font-semibold uppercase tracking-wider text-muted">Observed vs predicted</h2><div className="mt-3">{diagnostics ? <ObservedVsPredictedChart diagnostics={diagnostics} /> : <p className="text-xs text-muted">Diagnostics are unavailable for this split.</p>}</div></Card>
            <Card className="p-4"><h2 className="text-sm font-semibold uppercase tracking-wider text-muted">Residual plot</h2><div className="mt-3">{diagnostics ? <ResidualChart diagnostics={diagnostics} /> : <p className="text-xs text-muted">Diagnostics are unavailable for this split.</p>}</div></Card>
            {completed.runtime.family === "gompertz" || completed.runtime.family === "logistic" ? <Card className="p-4 lg:col-span-2"><h2 className="text-sm font-semibold uppercase tracking-wider text-muted">Fitted growth curve</h2><div className="mt-3">{diagnostics ? <GrowthCurveChart runtime={completed.runtime} diagnostics={diagnostics} /> : null}</div></Card> : null}
          </div>

          <Card className="mt-4 p-4">
            <div className="flex flex-wrap items-center gap-2"><h2 className="text-sm font-semibold uppercase tracking-wider text-muted">Bounded batch prediction</h2><Badge>max {MAX_BATCH_ROWS} rows</Badge></div>
            <p className="mt-2 text-xs leading-relaxed text-muted">Paste CSV with a header row or a JSON array. Columns must use the feature IDs shown below. Each row is validated; invalid rows are reported instead of guessed. Predictions stay in this browser.</p>
            <p className="mt-2 text-xs text-muted">Columns: {completed.runtime.features.map((feature) => feature.id).join(", ")}{completed.runtime.family === "gompertz" || completed.runtime.family === "logistic" ? ", ageDays" : ""}</p>
            <label className="mt-3 block text-sm font-medium" htmlFor="pw-batch">CSV or JSON batch input</label>
            <textarea id="pw-batch" className="mt-1 min-h-32 w-full rounded-md border border-line bg-surface px-3 py-2 font-mono text-xs" value={batchText} onChange={(event) => setBatchText(event.target.value)} placeholder={"ageDays,species\n14,broiler\n21,broiler"} />
            <div className="mt-2 flex flex-wrap gap-2"><Button variant="outline" size="sm" onClick={fillBatchTemplate}>Use template</Button><Button size="sm" onClick={runBatch} disabled={!batchText.trim()}>Run batch</Button>{batch && batch.rows.length > 0 ? <Button variant="outline" size="sm" onClick={exportBatch}><Download className="h-3.5 w-3.5" aria-hidden /> Export CSV</Button> : null}</div>
            {batch ? <>
              {batch.errors.length > 0 ? <ul role="alert" className="mt-3 list-disc space-y-1 pl-5 text-xs text-red-700 dark:text-red-300">{batch.errors.slice(0, 12).map((error) => <li key={error}>{error}</li>)}</ul> : null}
              {batch.warnings.length > 0 ? <ul className="mt-3 list-disc space-y-1 pl-5 text-xs text-amber-700 dark:text-amber-300">{batch.warnings.map((warning) => <li key={warning}>{warning}</li>)}</ul> : null}
              {batch.rows.length > 0 ? <div className="mt-3 overflow-x-auto"><table className="w-full min-w-[520px] text-left text-xs"><thead className="border-b border-line text-muted"><tr><th className="py-2">Row</th><th>Prediction ({completed.artifact.targetUnit})</th><th>Interval</th><th>Extrapolation</th></tr></thead><tbody>{batch.rows.slice(0, 25).map((row) => <tr key={row.index} className="border-b border-line/60"><td className="py-2">{row.index}</td><td>{row.value.toFixed(4)}</td><td>{row.lower === null ? "—" : `${row.lower.toFixed(3)}–${row.upper?.toFixed(3)}`}</td><td>{row.extrapolation ? "yes" : "no"}</td></tr>)}</tbody></table><p className="mt-2 text-xs text-muted">Showing {Math.min(25, batch.rows.length)} of {batch.rows.length} valid rows. Export contains all rows.</p></div> : null}
            </> : null}
          </Card>
        </>
      ) : null}
      {message ? <p className="mt-4 rounded-md border border-line bg-surface-2 px-3 py-2 text-sm text-muted">{message}</p> : null}
    </div>
  );
}
