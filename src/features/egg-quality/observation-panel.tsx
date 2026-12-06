"use client";

import { useMemo, useState } from "react";
import { Button, Field, Input, Select } from "@/components/ui";
import { saveObservation } from "@/lib/egg-quality/db";
import {
  EGG_QUALITY_SCHEMA_VERSION,
  MEASUREMENT_FIELDS,
  MEASUREMENT_FIELD_KEYS,
  type EggSample,
  type MeasurementFieldKey,
  type MeasurementRecord,
  type Observation,
  type ObservationType,
} from "@/lib/egg-quality/schema";
import type { EggUnit } from "@/lib/egg-quality/units";
import {
  buildMeasurementRecord,
  canonicalValues,
  validateLocatedMeasurement,
  validateMeasurement,
  validateObservationDomain,
  type MeasurementValidation,
} from "@/lib/egg-quality/validation";
import type { Locale, MessageKey } from "@/lib/i18n";
import { currentDatasetVersionNumber, groupObservationsBySample, sampleIndex, type ProjectBundle } from "./data";
import { fieldLabel, formatNumber, formatUnit, newId, nowIso, observationTypeHint, translate, unitsForField } from "./format";
import { EmptyState, Note, ObjectBadge, SectionCard, ScrollArea, Td, Th } from "./ui";

/**
 * Measurement entry grid.
 *
 * One row per registry measurement field: label, value, and the unit the
 * operator actually used. The unit list is the schema enum filtered to the
 * field's dimension, so an impossible pairing cannot be chosen. Validation is
 * read from `validation.ts` and shown beside the field, never reimplemented:
 * impossible values are rejected before storage, and no plausibility bound is
 * invented here (unusual-value warnings only appear when a bound is supplied).
 */

const FIELD_GROUPS: readonly { readonly titleKey: MessageKey; readonly fields: readonly MeasurementFieldKey[] }[] = [
  { titleKey: "eqGroupWholeEgg", fields: ["eggWeight", "eggLength", "eggWidth", "eggVolume", "airCellDepth"] },
  { titleKey: "eqGroupAlbumen", fields: ["albumenWeight", "albumenHeight", "albumenLength", "albumenWidth"] },
  { titleKey: "eqGroupYolk", fields: ["yolkWeight", "yolkHeight", "yolkDiameter"] },
  { titleKey: "eqGroupShell", fields: ["shellWeight", "shellThickness", "breakingStrength"] },
  { titleKey: "eqGroupDensity", fields: ["submergedWeight", "waterTemperatureC"] },
];

type Status = "accepted" | "missing" | "rejected";

export function ObservationPanel({
  locale,
  bundle,
  selectedSampleId,
  onChanged,
  onSelectObservation,
  selectedObservationId,
}: {
  locale: Locale;
  bundle: ProjectBundle;
  selectedSampleId: string | null;
  onChanged: () => Promise<void>;
  onSelectObservation: (observationId: string) => void;
  selectedObservationId: string | null;
}) {
  const tr = translate(locale);
  const [observationType, setObservationType] = useState<ObservationType>("individual");
  const [aggregateSize, setAggregateSize] = useState("");
  const [values, setValues] = useState<Record<string, string>>({});
  const [sites, setSites] = useState<Record<string, readonly string[]>>({});
  const [units, setUnits] = useState<Record<string, EggUnit>>({});
  const [citation, setCitation] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ readonly tone: "ok" | "error"; readonly text: string } | null>(null);

  const samples = useMemo(() => sampleIndex(bundle.samples), [bundle.samples]);
  const sample: EggSample | null = selectedSampleId ? samples.get(selectedSampleId) ?? null : null;
  const observationsBySample = useMemo(() => groupObservationsBySample(bundle.observations), [bundle.observations]);

  const siteNames = useMemo(() => {
    const declared = sample?.protocol.thicknessLocations ?? [];
    if (declared.length >= 2) return declared;
    const count = Math.max(declared.length, 2);
    return Array.from({ length: count }, (_, index) => declared[index] ?? `#${index + 1}`);
  }, [sample]);

  function unitOf(field: MeasurementFieldKey): EggUnit {
    return units[field] ?? (MEASUREMENT_FIELDS[field].canonicalUnit as EggUnit);
  }

  const validations = useMemo(() => {
    const entries = new Map<MeasurementFieldKey, MeasurementValidation>();
    for (const field of MEASUREMENT_FIELD_KEYS) {
      const unit = units[field] ?? (MEASUREMENT_FIELDS[field].canonicalUnit as EggUnit);
      if (MEASUREMENT_FIELDS[field].multiReading) {
        const readings = (sites[field] ?? []).map((value, index) => ({
          location: siteNames[index] ?? null,
          value,
        }));
        entries.set(field, validateLocatedMeasurement({ field, readings, unit }));
        continue;
      }
      entries.set(field, validateMeasurement({ field, value: values[field] ?? "", unit }));
    }
    return entries;
  }, [values, sites, units, siteNames]);

  const build = useMemo(() => buildMeasurementRecord(Array.from(validations.values())), [validations]);
  const domain = useMemo(() => validateObservationDomain(canonicalValues(build.record)), [build.record]);
  const rejectedCount = build.rejected.length;

  function setValue(field: MeasurementFieldKey, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
  }

  function setSiteValue(field: MeasurementFieldKey, index: number, value: string) {
    setSites((current) => {
      const next = [...(current[field] ?? siteNames.map(() => ""))];
      next[index] = value;
      return { ...current, [field]: next };
    });
  }

  function setUnit(field: MeasurementFieldKey, unit: EggUnit) {
    setUnits((current) => ({ ...current, [field]: unit }));
  }

  async function submit() {
    if (!sample) return;
    setBusy(true);
    setMessage(null);
    try {
      const measurements: MeasurementRecord = build.record;
      if (Object.keys(measurements).length === 0) {
        setMessage({ tone: "error", text: tr("eqEmptyMeasurement") });
        return;
      }
      if (build.rejected.length > 0) {
        setMessage({ tone: "error", text: tr("eqRejected") });
        return;
      }
      const observation: Observation = {
        schemaVersion: EGG_QUALITY_SCHEMA_VERSION,
        id: newId("observation"),
        projectId: bundle.project.id,
        sampleId: sample.id,
        observationType,
        measurements,
        aggregateSampleSize: observationType === "aggregate" ? Math.max(1, Math.trunc(Number(aggregateSize) || 1)) : null,
        sourceCitation: citation.trim().length > 0 ? citation.trim() : null,
        notes: notes.trim().length > 0 ? notes.trim() : null,
        datasetVersion: currentDatasetVersionNumber(bundle.datasetVersions),
        createdAt: nowIso(),
      };
      await saveObservation(observation);
      setValues({});
      setSites({});
      setMessage({ tone: "ok", text: tr("eqObservationSaved") });
      await onChanged();
    } catch (error) {
      setMessage({ tone: "error", text: error instanceof Error ? error.message : tr("eqLoadError") });
    } finally {
      setBusy(false);
    }
  }

  const sampleObservations = sample ? observationsBySample.get(sample.id) ?? [] : [];

  return (
    <SectionCard id="eq-entry" title={tr("eqEntryTitle")} lead={tr("eqEntryLead")}>
      {!sample ? (
        <EmptyState>{tr("eqSelectSample")}</EmptyState>
      ) : (
        <>
          <div className="rounded-md border border-line bg-surface-2 px-3 py-2 text-sm">
            <span className="font-medium text-foreground">{sample.sampleLabel}</span>
            <span className="ml-2 text-muted">
              {tr("eqReplicate")}: {sample.replicate}
            </span>
          </div>

          <fieldset className="mt-4 min-w-0">
            <legend className="text-xs font-semibold uppercase tracking-wide text-muted">{tr("eqObservationType")}</legend>
            <div className="mt-2 grid gap-2 sm:grid-cols-3">
              {(["individual", "aggregate", "synthetic"] as const).map((type) => (
                <label
                  key={type}
                  className={`flex min-h-11 cursor-pointer items-start gap-2 rounded-md border p-2.5 text-sm ${
                    observationType === type ? "border-accent bg-accent/5" : "border-line"
                  }`}
                >
                  <input
                    type="radio"
                    name="eq-observation-type"
                    value={type}
                    checked={observationType === type}
                    onChange={() => setObservationType(type)}
                    className="mt-1 h-4 w-4 accent-[var(--accent)]"
                  />
                  <span className="min-w-0">
                    <span className="block font-medium text-foreground">
                      {type === "individual" ? tr("eqIndividual") : type === "aggregate" ? tr("eqAggregate") : tr("eqSynthetic")}
                    </span>
                    <span className="mt-0.5 block text-xs leading-relaxed text-muted">{observationTypeHint(locale, type)}</span>
                  </span>
                </label>
              ))}
            </div>
            {observationType === "aggregate" ? (
              <div className="mt-3 max-w-xs">
                <Field label={tr("eqAggregateSize")} htmlFor="eq-aggregate-size" hint={tr("eqRequired")}>
                  <Input
                    id="eq-aggregate-size"
                    type="number"
                    min={1}
                    step={1}
                    value={aggregateSize}
                    onChange={(event) => setAggregateSize(event.target.value)}
                  />
                </Field>
              </div>
            ) : null}
          </fieldset>

          <div className="mt-5 space-y-5">
            {FIELD_GROUPS.map((group) => (
              <fieldset key={group.titleKey} className="min-w-0 rounded-md border border-line p-3">
                <legend className="px-1 text-xs font-semibold uppercase tracking-wide text-muted">
                  {tr(group.titleKey)}
                </legend>
                <div className="space-y-3">
                  {group.fields.map((field) => {
                    const definition = MEASUREMENT_FIELDS[field];
                    const validation = validations.get(field);
                    const status: Status = validation ? validation.status : "missing";
                    const messages =
                      validation && validation.status === "rejected"
                        ? validation.errors.map((error) => error.message)
                        : validation && validation.status === "accepted" && validation.warnings.length > 0
                          ? validation.warnings.map((warning) => warning.message)
                          : [];
                    const descriptionId = `eq-desc-${field}`;
                    const validationId = `eq-validation-${field}`;
                    return (
                      <div key={field} className="min-w-0">
                        <div className="grid grid-cols-[minmax(0,1fr)_5.5rem] gap-2 sm:grid-cols-[minmax(0,1fr)_9rem_7rem] sm:items-start">
                          <div className="col-span-2 min-w-0 sm:col-span-1">
                            <label htmlFor={`eq-input-${field}`} className="block text-sm font-medium text-foreground">
                              {fieldLabel(locale, field)}
                            </label>
                            <p id={descriptionId} className="mt-0.5 text-xs text-muted">
                              {definition.registryId ? `${definition.registryId} · ` : ""}
                              {formatUnit(definition.canonicalUnit)}
                              {definition.multiReading ? ` · ${tr("eqSite")}` : ""}
                            </p>
                          </div>

                          <div className={definition.multiReading ? "col-span-2 min-w-0 sm:col-span-1" : "min-w-0"}>
                            {definition.multiReading ? (
                              <div className="space-y-2">
                                {siteNames.map((site, index) => (
                                  <div key={`${field}-${site}`} className="flex items-center gap-2">
                                    <span className="w-16 shrink-0 truncate text-xs text-muted" title={site}>
                                      {site}
                                    </span>
                                    <Input
                                      id={index === 0 ? `eq-input-${field}` : undefined}
                                      aria-label={`${fieldLabel(locale, field)} ${site}`}
                                      aria-describedby={`${descriptionId} ${validationId}`}
                                      aria-invalid={status === "rejected"}
                                      inputMode="decimal"
                                      value={(sites[field] ?? [])[index] ?? ""}
                                      onChange={(event) => setSiteValue(field, index, event.target.value)}
                                    />
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <Input
                                id={`eq-input-${field}`}
                                aria-describedby={`${descriptionId} ${validationId}`}
                                aria-invalid={status === "rejected"}
                                inputMode="decimal"
                                value={values[field] ?? ""}
                                onChange={(event) => setValue(field, event.target.value)}
                              />
                            )}
                          </div>

                          <Select
                            aria-label={`${fieldLabel(locale, field)}: ${tr("eqUnit")}`}
                            value={unitOf(field)}
                            onChange={(event) => setUnit(field, event.target.value as EggUnit)}
                          >
                            {unitsForField(field).map((unit) => (
                              <option key={unit} value={unit}>
                                {formatUnit(unit)}
                              </option>
                            ))}
                          </Select>
                        </div>
                        <p
                          id={validationId}
                          className={`mt-1 text-xs leading-relaxed ${
                            status === "rejected" ? "text-red-700 dark:text-red-300" : status === "accepted" ? "text-accent" : "text-muted"
                          }`}
                        >
                          {status === "rejected"
                            ? `${tr("eqRejected")}: ${messages.join(" ")}`
                            : status === "accepted"
                              ? messages.length > 0
                                ? `${tr("eqUnusual")}: ${messages.join(" ")}`
                                : `${tr("eqAccepted")} · ${formatNumber(
                                    validation && validation.status === "accepted" ? validation.values[0] : null,
                                  )} ${formatUnit(validation && validation.status === "accepted" ? validation.unit : null)}`
                              : tr("eqMissingIsNotZero")}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </fieldset>
            ))}
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <Field label={tr("eqSourceCitation")} htmlFor="eq-observation-citation" hint={tr("eqOptional")}>
              <Input
                id="eq-observation-citation"
                value={citation}
                onChange={(event) => setCitation(event.target.value)}
                maxLength={1000}
              />
            </Field>
            <Field label={tr("eqObservationNotes")} htmlFor="eq-observation-notes" hint={tr("eqOptional")}>
              <Input
                id="eq-observation-notes"
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                maxLength={1000}
              />
            </Field>
          </div>

          <div className="mt-3 rounded-md border border-line bg-surface-2 px-3 py-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">{tr("eqCrossFieldCheck")}</p>
            <p className="mt-1 text-sm leading-relaxed text-muted">
              {domain.errors.length === 0
                ? tr("eqCrossFieldClean")
                : domain.errors.map((error) => error.message).join(" ")}
            </p>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Button onClick={() => void submit()} disabled={busy || rejectedCount > 0}>
              {tr("eqSaveObservation")}
            </Button>
            {rejectedCount > 0 ? <span className="text-xs text-red-700 dark:text-red-300">{tr("eqFieldErrors")}</span> : null}
          </div>
        </>
      )}

      <div role="status" aria-live="polite" className="mt-3">
        {message ? <Note tone={message.tone === "ok" ? "ok" : "error"}>{message.text}</Note> : null}
      </div>

      <div className="mt-6">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-muted">{tr("eqObservationList")}</h3>
        {sampleObservations.length === 0 ? (
          <EmptyState>{tr("eqNoObservations")}</EmptyState>
        ) : (
          <div className="mt-2">
            <ScrollArea label={tr("eqObservationList")}>
              <table className="w-full min-w-[40rem] border-collapse">
                <thead className="border-b border-line">
                  <tr>
                    <Th>{tr("eqObservationType")}</Th>
                    <Th>{tr("eqCreatedAt")}</Th>
                    <Th>{tr("eqMeasurementsRecorded")}</Th>
                    <Th>{tr("eqRegistryVersion")}</Th>
                    <Th className="text-right">{tr("eqSectionResults")}</Th>
                  </tr>
                </thead>
                <tbody>
                  {sampleObservations.map((observation) => (
                    <tr
                      key={observation.id}
                      className={`border-b border-line/60 last:border-0 ${
                        observation.id === selectedObservationId ? "bg-surface-2" : ""
                      }`}
                    >
                      <Td>
                        <ObjectBadge type={observation.observationType} locale={locale} />
                      </Td>
                      <Td className="whitespace-nowrap font-mono text-xs text-muted">{observation.createdAt.slice(0, 16).replace("T", " ")}</Td>
                      <Td className="max-w-[20rem] text-xs leading-relaxed text-muted">
                        {Object.entries(observation.measurements)
                          .slice(0, 4)
                          .map(([key, entry]) => `${fieldLabel(locale, key as MeasurementFieldKey)} ${formatNumber(entry.readings[0]?.value ?? null)}`)
                          .join(" · ")}
                        {Object.keys(observation.measurements).length > 4 ? " …" : ""}
                      </Td>
                      <Td className="whitespace-nowrap font-mono text-xs text-muted">v{observation.datasetVersion}</Td>
                      <Td className="text-right">
                        <Button variant="outline" onClick={() => onSelectObservation(observation.id)}>
                          {tr("eqCompute")}
                        </Button>
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </ScrollArea>
          </div>
        )}
      </div>
    </SectionCard>
  );
}
