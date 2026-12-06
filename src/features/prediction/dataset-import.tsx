"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import type { Locale } from "@/lib/i18n";
import { Badge, Button, Card, Field, Input, PageHeader, Select } from "@/components/ui";
import { parseCsv } from "@/lib/nutrition/csv";
import { normalizeSourceUrl } from "@/lib/nutrition/source-url";
import { auditObservations } from "@/lib/prediction/audit";
import { canonicalObservationJson, OBSERVATION_FIELDS, parseCsvObservations, parseJsonObservations, sha256Hex, suggestMapping } from "@/lib/prediction/import";
import { observationSchema, type DatasetMetadata, type Observation } from "@/lib/prediction/schema";
import { saveDatasetBundle, type ImportRecord, type StoredAudit, type StoredDatasetVersion, type StoredObservation } from "@/lib/prediction/db";
import { AGE_UNITS, OBSERVATION_TYPES, SPECIES, TARGETS, TARGET_IDS, type AgeUnit, type ObservationType, type Species, type TargetId } from "@/lib/prediction/targets";
import { p } from "./i18n";

type Mode = "file" | "manual";
type FileKind = "csv" | "json" | null;

interface ManualState {
  species: Species;
  targetId: TargetId;
  ageValue: string;
  ageUnit: AgeUnit;
  observedValue: string;
  measurementUnit: string;
  flockId: string;
  sampleSize: string;
  observationType: ObservationType;
}

const initialManual: ManualState = {
  species: "broiler",
  targetId: "BW",
  ageValue: "",
  ageUnit: "day",
  observedValue: "",
  measurementUnit: "g",
  flockId: "",
  sampleSize: "",
  observationType: "individual",
};

export function DatasetImport({ locale }: { locale: Locale }) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("file");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [sourceName, setSourceName] = useState("User import");
  const [sourceUrl, setSourceUrl] = useState("");
  const [synthetic, setSynthetic] = useState(false);
  const [fileKind, setFileKind] = useState<FileKind>(null);
  const [fileText, setFileText] = useState("");
  const [fileName, setFileName] = useState("");
  const [headers, setHeaders] = useState<string[]>([]);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [manual, setManual] = useState<ManualState>(initialManual);
  const [pending, setPending] = useState<Observation[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [previewCount, setPreviewCount] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  async function inspectFile(file: File) {
    setErrors([]); setWarnings([]); setPreviewCount(null); setFileKind(null); setFileText(""); setFileName(file.name);
    if (file.size > 5_000_000) { setErrors(["File is larger than 5 MB."]); return; }
    const text = await file.text();
    if (file.name.toLowerCase().endsWith(".json")) {
      setFileKind("json"); setFileText(text); setHeaders([]); setMapping({});
      const parsed = parseJsonObservations({ text, datasetId: "preview", datasetVersion: 1, isSynthetic: synthetic, sourceName: sourceName || file.name, sourceUrl: sourceUrl || null });
      setPreviewCount(parsed.observations.length); setErrors(parsed.errors); setWarnings(parsed.warnings);
      if (!name && parsed.name) setName(parsed.name);
      if (!description && parsed.description) setDescription(parsed.description);
      return;
    }
    if (!file.name.toLowerCase().endsWith(".csv")) { setErrors(["Unsupported file type. Use CSV or JSON."]); return; }
    try {
      const table = parseCsv(text, { maxRows: 10_001, maxColumns: 80, maxCellLength: 4_000 });
      setFileKind("csv"); setFileText(text); setHeaders(table.header); setMapping(suggestMapping(table.header)); setPreviewCount(table.rows.length);
    } catch (error) {
      setErrors([error instanceof Error ? error.message : "CSV could not be parsed."]);
    }
  }

  function trust(isSynthetic: boolean) {
    return isSynthetic
      ? { verificationStatus: "synthetic" as const, licenseStatus: "PUBLIC_DOMAIN_CONFIRMED" as const }
      : { verificationStatus: "unverified" as const, licenseStatus: "LICENSE_UNRESOLVED" as const };
  }

  function addManual() {
    setErrors([]);
    try {
      if (manual.targetId === "FCR") throw new Error("FCR requires interval start/end ages and a feed basis; use CSV or JSON for FCR observations.");
      const now = new Date().toISOString();
      const observation = observationSchema.parse({
        observationId: `obs-manual-${Date.now()}-${pending.length}`,
        datasetId: "pending",
        datasetVersion: 1,
        sourceId: sourceName || "manual",
        species: manual.species,
        sex: "unknown" as const,
        productionPurpose: "unknown" as const,
        productionPhase: "unknown" as const,
        ageValue: Number(manual.ageValue),
        ageUnit: manual.ageUnit,
        targetId: manual.targetId,
        observedValue: Number(manual.observedValue),
        valueStatus: "present" as const,
        measurementUnit: manual.measurementUnit,
        sampleSize: manual.sampleSize ? Number(manual.sampleSize) : null,
        observationType: synthetic ? "synthetic_fixture" : manual.observationType,
        flockId: manual.flockId || null,
        studyId: null,
        animalId: null,
        breedOrStrain: null,
        observationDate: now,
        treatmentGroup: null,
        feedingContext: null,
        environmentContext: null,
        verificationStatus: trust(synthetic).verificationStatus,
        licenseStatus: trust(synthetic).licenseStatus,
        sourceUrl: sourceUrl ? normalizeSourceUrl(sourceUrl) ?? null : null,
        sourceCitation: null,
        notes: null,
        parentObservationId: null,
        derivationMethod: null,
        intervalStartAgeDays: null,
        intervalEndAgeDays: null,
        feedBasis: "not_applicable",
        isSynthetic: synthetic,
        originalValue: manual.observedValue,
        originalUnit: manual.measurementUnit,
      });
      setPending((current) => [...current, observation]);
    } catch (error) {
      setErrors([error instanceof Error ? error.message : "Observation is invalid."]);
    }
  }

  async function saveObservations(observations: Observation[], format: "csv" | "json" | "manual") {
    if (!name.trim()) { setErrors(["Dataset name is required."]); return; }
    if (observations.length === 0) { setErrors(["At least one valid observation is required."]); return; }
    let normalizedSourceUrl: string | null = null;
    try {
      normalizedSourceUrl = sourceUrl.trim() ? normalizeSourceUrl(sourceUrl) ?? null : null;
    } catch (error) {
      setErrors([error instanceof Error ? error.message : "Source URL is invalid."]);
      return;
    }
    setBusy(true);
    try {
      const datasetId = `ds-${crypto.randomUUID()}`;
      const version = 1;
      const now = new Date().toISOString();
      const finalObservations = observations.map((observation) => ({
        ...observation,
        datasetId,
        datasetVersion: version,
        verificationStatus: trust(synthetic).verificationStatus,
        licenseStatus: trust(synthetic).licenseStatus,
        isSynthetic: synthetic,
        observationType: synthetic ? "synthetic_fixture" as const : observation.observationType,
        sourceUrl: normalizedSourceUrl,
      }));
      const audit = auditObservations(finalObservations);
      const contentHash = await sha256Hex(canonicalObservationJson(finalObservations));
      const metadata: DatasetMetadata = {
        datasetId,
        name: name.trim(),
        description: description.trim(),
        createdAt: now,
        updatedAt: now,
        sourceName: sourceName.trim() || fileName || "User import",
        sourceUrl: normalizedSourceUrl,
        licenseStatus: synthetic ? "PUBLIC_DOMAIN_CONFIRMED" : "LICENSE_UNRESOLVED",
        verificationStatus: synthetic ? "synthetic" : "unverified",
        schemaVersion: "1.0.0",
        isSynthetic: synthetic,
        currentVersion: version,
      };
      const auditSummary = {
        observationCount: audit.observationCount,
        missingValues: audit.missingValues,
        duplicateIds: audit.duplicateIds,
        provenanceIncomplete: audit.provenanceIncomplete,
        licensingIncomplete: audit.licensingIncomplete,
        groupCount: audit.studyCount + audit.flockCount + audit.treatmentGroupCount,
        repeatedMeasurementGroups: audit.repeatedMeasurementGroups,
        leakageWarnings: audit.leakageWarnings,
      };
      const versionRecord: StoredDatasetVersion = {
        datasetId,
        version,
        createdAt: now,
        observationCount: finalObservations.length,
        targetIds: [...new Set(finalObservations.map((observation) => observation.targetId))],
        species: [...new Set(finalObservations.map((observation) => observation.species))],
        contentHash,
        parentVersion: null,
        immutable: true,
        auditSummary,
        key: `${datasetId}@${version}`,
      };
      const storedObservations: StoredObservation[] = finalObservations.map((observation) => ({
        ...observation,
        key: `${datasetId}@${version}:${observation.observationId}`,
        datasetKey: `${datasetId}@${version}`,
      }));
      const storedAudit: StoredAudit = { ...audit, datasetKey: `${datasetId}@${version}`, datasetId, version, createdAt: now };
      const importRecord: ImportRecord = {
        importId: `import-${crypto.randomUUID()}`,
        datasetId,
        version,
        createdAt: now,
        format,
        fileName: fileName || null,
        rowCount: finalObservations.length,
        errorCount: 0,
        warningCount: audit.warnings.length,
      };
      await saveDatasetBundle({ metadata, version: versionRecord as StoredDatasetVersion, observations: storedObservations, audit: storedAudit, importRecord });
      router.push(`/poultry-prediction/datasets/${datasetId}`);
    } catch (error) {
      setErrors([error instanceof Error ? error.message : "Dataset could not be imported."]);
      setBusy(false);
    }
  }

  async function validateAndImport() {
    setErrors([]); setWarnings([]);
    if (mode === "manual") {
      await saveObservations(pending, "manual");
      return;
    }
    if (!fileKind) { setErrors(["Choose a CSV or JSON file first."]); return; }
    const result = fileKind === "csv"
      ? parseCsvObservations({ text: fileText, mapping, datasetId: "pending", datasetVersion: 1, isSynthetic: synthetic, sourceName: sourceName || fileName, sourceUrl: sourceUrl || null })
      : parseJsonObservations({ text: fileText, datasetId: "pending", datasetVersion: 1, isSynthetic: synthetic, sourceName: sourceName || fileName, sourceUrl: sourceUrl || null });
    setErrors(result.errors);
    setWarnings(result.warnings);
    if (result.errors.length > 0) return;
    await saveObservations(result.observations, fileKind);
  }

  const requiredFields = OBSERVATION_FIELDS.filter((field) => field.required);
  const optionalFields = OBSERVATION_FIELDS.filter((field) => !field.required);

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <PageHeader eyebrow="Product 003 · Dataset foundation" title={p(locale, "importTitle")} lead={p(locale, "importLead")} />

      <div className="mt-6 flex flex-wrap gap-2">
        <Button variant={mode === "file" ? "primary" : "outline"} onClick={() => setMode("file")}>{p(locale, "csvJson")}</Button>
        <Button variant={mode === "manual" ? "primary" : "outline"} onClick={() => setMode("manual")}>{p(locale, "manual")}</Button>
      </div>

      <Card className="mt-4 p-5">
        <div className="grid gap-4 md:grid-cols-2">
          <Field label={p(locale, "datasetName")} htmlFor="pd-name"><Input id="pd-name" value={name} onChange={(event) => setName(event.target.value)} /></Field>
          <Field label={p(locale, "sourceName")} htmlFor="pd-source"><Input id="pd-source" value={sourceName} onChange={(event) => setSourceName(event.target.value)} /></Field>
          <Field label={p(locale, "description")} htmlFor="pd-description"><Input id="pd-description" value={description} onChange={(event) => setDescription(event.target.value)} /></Field>
          <Field label={p(locale, "sourceUrl")} htmlFor="pd-url"><Input id="pd-url" type="url" value={sourceUrl} onChange={(event) => setSourceUrl(event.target.value)} /></Field>
        </div>
        <label className="mt-4 flex items-start gap-3 text-sm">
          <input type="checkbox" className="mt-1 h-4 w-4" checked={synthetic} onChange={(event) => setSynthetic(event.target.checked)} />
          <span><span className="font-medium">{p(locale, "synthetic")}</span><span className="mt-1 block text-xs text-muted">{p(locale, "syntheticHint")}</span></span>
        </label>
        <p className="mt-3 rounded-md border border-line bg-surface-2 px-3 py-2 text-xs text-muted">
          Imported user data is stored as <strong>unverified</strong> with <strong>LICENSE_UNRESOLVED</strong>. A review record is required before it can support a production-eligible model.
        </p>
      </Card>

      {mode === "file" ? (
        <Card className="mt-4 p-5">
          <Field label={p(locale, "file")} htmlFor="pd-file">
            <input id="pd-file" type="file" accept=".csv,.json,text/csv,application/json" className="block w-full text-sm" onChange={(event) => { const file = event.target.files?.[0]; if (file) void inspectFile(file); event.target.value = ""; }} />
          </Field>
          {fileName ? <p className="mt-2 text-xs text-muted">{fileName} · {previewCount ?? 0} rows</p> : null}
          {fileKind === "csv" ? (
            <div className="mt-5">
              <div className="flex items-center gap-2"><h2 className="text-sm font-semibold uppercase tracking-wider text-muted">{p(locale, "mapping")}</h2><Badge>{headers.length} columns</Badge></div>
              <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {requiredFields.map((field) => (
                  <Field key={field.key} label={`${field.label} (${p(locale, "required")})`} htmlFor={`map-${field.key}`}>
                    <Select id={`map-${field.key}`} value={mapping[field.key] ?? ""} onChange={(event) => setMapping({ ...mapping, [field.key]: event.target.value })}>
                      <option value="">—</option>
                      {headers.map((header) => <option key={header} value={header}>{header}</option>)}
                    </Select>
                  </Field>
                ))}
              </div>
              <details className="mt-4">
                <summary className="cursor-pointer text-sm text-muted">{p(locale, "optional")}</summary>
                <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {optionalFields.map((field) => (
                    <Field key={field.key} label={field.label} htmlFor={`map-${field.key}`}>
                      <Select id={`map-${field.key}`} value={mapping[field.key] ?? ""} onChange={(event) => setMapping({ ...mapping, [field.key]: event.target.value })}>
                        <option value="">—</option>
                        {headers.map((header) => <option key={header} value={header}>{header}</option>)}
                      </Select>
                    </Field>
                  ))}
                </div>
              </details>
            </div>
          ) : null}
          {mode === "file" ? <div className="mt-5"><Button onClick={() => void validateAndImport()} disabled={busy}>{busy ? p(locale, "loading") : p(locale, "validate")}</Button></div> : null}
        </Card>
      ) : (
        <div className="mt-4 grid gap-4 lg:grid-cols-[1.1fr_0.9fr]">
          <Card className="p-5">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={p(locale, "species")} htmlFor="pm-species"><Select id="pm-species" value={manual.species} onChange={(event) => setManual({ ...manual, species: event.target.value as Species, targetId: TARGET_IDS.find((id) => TARGETS[id].species.includes(event.target.value as Species)) ?? "BW" })}>{SPECIES.map((item) => <option key={item} value={item}>{item}</option>)}</Select></Field>
              <Field label={p(locale, "target")} htmlFor="pm-target"><Select id="pm-target" value={manual.targetId} onChange={(event) => setManual({ ...manual, targetId: event.target.value as TargetId })}>{TARGET_IDS.filter((id) => TARGETS[id].species.includes(manual.species)).map((id) => <option key={id} value={id}>{id}</option>)}</Select></Field>
              <Field label={p(locale, "age")} htmlFor="pm-age"><Input id="pm-age" type="number" min={0} step="any" value={manual.ageValue} onChange={(event) => setManual({ ...manual, ageValue: event.target.value })} /></Field>
              <Field label={p(locale, "ageUnit")} htmlFor="pm-age-unit"><Select id="pm-age-unit" value={manual.ageUnit} onChange={(event) => setManual({ ...manual, ageUnit: event.target.value as AgeUnit })}>{AGE_UNITS.map((item) => <option key={item} value={item}>{item}</option>)}</Select></Field>
              <Field label={p(locale, "value")} htmlFor="pm-value"><Input id="pm-value" type="number" step="any" value={manual.observedValue} onChange={(event) => setManual({ ...manual, observedValue: event.target.value })} /></Field>
              <Field label={p(locale, "unit")} htmlFor="pm-unit"><Select id="pm-unit" value={manual.measurementUnit} onChange={(event) => setManual({ ...manual, measurementUnit: event.target.value })}>{TARGETS[manual.targetId].allowedUnits.map((item) => <option key={item} value={item}>{item}</option>)}</Select></Field>
              <Field label={p(locale, "flock")} htmlFor="pm-flock"><Input id="pm-flock" value={manual.flockId} onChange={(event) => setManual({ ...manual, flockId: event.target.value })} /></Field>
              <Field label={p(locale, "sampleSize")} htmlFor="pm-sample"><Input id="pm-sample" type="number" min={1} step={1} value={manual.sampleSize} onChange={(event) => setManual({ ...manual, sampleSize: event.target.value })} /></Field>
              <Field label={p(locale, "observationType")} htmlFor="pm-type"><Select id="pm-type" value={manual.observationType} onChange={(event) => setManual({ ...manual, observationType: event.target.value as ObservationType })}>{OBSERVATION_TYPES.filter((item) => item !== "synthetic_fixture").map((item) => <option key={item} value={item}>{item}</option>)}</Select></Field>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button variant="outline" onClick={addManual}><Plus className="h-4 w-4" aria-hidden /> {p(locale, "addObservation")}</Button>
              <Button onClick={() => void validateAndImport()} disabled={busy}>{busy ? p(locale, "loading") : p(locale, "save")}</Button>
            </div>
            <p className="mt-3 text-xs text-muted">Manual FCR is disabled: FCR requires explicit interval start/end ages and a feed basis, available through CSV/JSON.</p>
          </Card>
          <Card className="p-5">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-muted">{p(locale, "pending")} ({pending.length})</h2>
            <div className="mt-3 space-y-2">
              {pending.map((observation) => (
                <div key={observation.observationId} className="flex items-center justify-between gap-2 rounded-md border border-line px-3 py-2 text-xs">
                  <span>{observation.species} · {observation.targetId} · {observation.ageValue} {observation.ageUnit} · {observation.observedValue} {observation.measurementUnit}</span>
                  <Button variant="ghost" size="sm" aria-label={`Remove ${observation.observationId}`} onClick={() => setPending((current) => current.filter((item) => item.observationId !== observation.observationId))}><Trash2 className="h-3.5 w-3.5" aria-hidden /></Button>
                </div>
              ))}
              {pending.length === 0 ? <p className="text-xs text-muted">No manual observations yet.</p> : null}
            </div>
          </Card>
        </div>
      )}

      {errors.length > 0 ? <Card className="mt-4 border-red-500/30 p-4"><h2 className="text-sm font-semibold text-red-700 dark:text-red-300">{p(locale, "errors")}</h2><ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-red-700 dark:text-red-300">{errors.slice(0, 20).map((error) => <li key={error}>{error}</li>)}</ul></Card> : null}
      {warnings.length > 0 ? <Card className="mt-4 border-amber-500/30 p-4"><h2 className="text-sm font-semibold text-amber-700 dark:text-amber-300">{p(locale, "warnings")}</h2><ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-amber-700 dark:text-amber-300">{warnings.slice(0, 20).map((warning) => <li key={warning}>{warning}</li>)}</ul></Card> : null}
    </div>
  );
}
