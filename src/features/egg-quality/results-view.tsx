"use client";

import { useMemo, useState } from "react";
import { Badge, Button, Select } from "@/components/ui";
import { writeDerivedValues } from "@/lib/egg-quality/db";
import { computeDerived, type ComputeDerivedResult, type InterpretationResult } from "@/lib/egg-quality/engine";
import { allFormulaProvenance, type FormulaProvenance } from "@/lib/egg-quality/provenance";
import { evaluateSpeciesGate } from "@/lib/egg-quality/species-gate";
import type { Observation, SpeciesId } from "@/lib/egg-quality/schema";
import type { Locale } from "@/lib/i18n";
import { sampleIndex, speciesForObservation, type ProjectBundle } from "./data";
import {
  derivationLabel,
  fieldLabel,
  formatNumber,
  formatUnit,
  nowIso,
  observationTypeLabel,
  speciesLabel,
  translate,
} from "./format";
import { EmptyState, Note, ObjectBadge, SectionCard, Stamp } from "./ui";

/**
 * Derived-value view. Every number is rendered together with the metadata that
 * produced it (A2): formula id, version, derivation class, equation, inputs and
 * the citation list. The species gate is evaluated by `species-gate.ts` and its
 * outcome is shown before any computation, so a blocked formula is visible as
 * blocked rather than as an absent row.
 */

type GateSummary = {
  readonly allowed: number;
  readonly warned: number;
  readonly blocked: readonly string[];
};

function gateSummaryFor(species: SpeciesId, electOutsideScope: boolean): GateSummary {
  let allowed = 0;
  let warned = 0;
  const blocked: string[] = [];
  for (const provenance of allFormulaProvenance()) {
    const decision = evaluateSpeciesGate(provenance.formulaId, species, { electOutsideScope });
    if (decision.status === "allowed") allowed += 1;
    else if (decision.status === "allowed-with-warning") warned += 1;
    else blocked.push(provenance.formulaId);
  }
  return { allowed, warned, blocked };
}

const FIELD_LABEL_LOOKUP: Record<string, true> = {
  eggWeight: true,
  eggLength: true,
  eggWidth: true,
  eggVolume: true,
  albumenWeight: true,
  albumenHeight: true,
  albumenLength: true,
  albumenWidth: true,
  yolkWeight: true,
  yolkHeight: true,
  yolkDiameter: true,
  shellWeight: true,
  shellThickness: true,
  breakingStrength: true,
  airCellDepth: true,
  submergedWeight: true,
  waterTemperatureC: true,
};

function inputLabel(locale: Locale, id: string): string {
  return id in FIELD_LABEL_LOOKUP ? fieldLabel(locale, id as Parameters<typeof fieldLabel>[1]) : id;
}

function ProvenanceBlock({ provenance, locale }: { provenance: FormulaProvenance; locale: Locale }) {
  const tr = translate(locale);
  return (
    <details className="mt-2 rounded-md border border-line bg-surface-2 px-3 py-2">
      <summary className="cursor-pointer text-xs font-medium text-foreground">{tr("eqShowProvenance")}</summary>
      <dl className="mt-2 space-y-2 text-xs leading-relaxed">
        <div>
          <dt className="font-medium uppercase tracking-wide text-muted">{tr("eqEquation")}</dt>
          <dd className="mt-0.5 break-words font-mono text-[11px] text-foreground">{provenance.equation}</dd>
        </div>
        <div>
          <dt className="font-medium uppercase tracking-wide text-muted">{tr("eqFormulaInputs")}</dt>
          <dd className="mt-0.5 text-muted">
            {provenance.inputs.map((input) => `${input.label} (${formatUnit(input.unit)})`).join(", ")}
          </dd>
        </div>
        <div>
          <dt className="font-medium uppercase tracking-wide text-muted">{tr("eqAttribution")}</dt>
          <dd className="mt-0.5 space-y-1 text-muted">
            {provenance.references.map((reference) => (
              <span key={reference.id} className="block">
                {reference.citation}
                {reference.doiOrUrl ? ` ${reference.doiOrUrl}` : ""}
              </span>
            ))}
          </dd>
        </div>
        {provenance.prerequisites.length > 0 ? (
          <div>
            <dt className="font-medium uppercase tracking-wide text-muted">{tr("eqPrerequisites")}</dt>
            <dd className="mt-0.5 text-muted">{provenance.prerequisites.join(" ")}</dd>
          </div>
        ) : null}
        {provenance.limitations.length > 0 ? (
          <div>
            <dt className="font-medium uppercase tracking-wide text-muted">{tr("limitations")}</dt>
            <dd className="mt-0.5 text-muted">{provenance.limitations.join(" ")}</dd>
          </div>
        ) : null}
        <div>
          <dt className="font-medium uppercase tracking-wide text-muted">{tr("eqRegistryVersion")}</dt>
          <dd className="mt-0.5 font-mono text-[11px] text-muted">
            {provenance.formulaId} v{provenance.version} · registry {provenance.registryVersion}
          </dd>
        </div>
      </dl>
    </details>
  );
}

function InterpretationRow({ outcome, locale }: { outcome: InterpretationResult; locale: Locale }) {
  const tr = translate(locale);
  const provenance = outcome.provenance;
  const body =
    outcome.status === "interpretation"
      ? "bandLabel" in outcome
        ? outcome.bandLabel
        : "classLabel" in outcome
          ? outcome.classLabel
          : ""
      : outcome.status === "species-gated"
        ? tr("eqSpeciesBlocked")
        : outcome.status === "missing-input"
          ? tr("eqMissingInput")
          : outcome.message;
  return (
    <li className="py-2.5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-sm font-medium text-foreground">{provenance.outputLabel}</p>
        <Stamp>
          {outcome.formulaId} v{provenance.version}
        </Stamp>
      </div>
      <p className="mt-1 text-sm text-muted">{body}</p>
      {outcome.status === "interpretation" && outcome.warnings.length > 0 ? (
        <p className="mt-1 text-xs leading-relaxed text-amber-800 dark:text-amber-200">
          {outcome.warnings.map((warning) => warning.message).join(" ")}
        </p>
      ) : null}
      <p className="mt-1 text-xs leading-relaxed text-muted">{provenance.references.map((r) => r.citation).join(" ")}</p>
    </li>
  );
}

export function ResultsView({
  locale,
  bundle,
  selectedObservationId,
  onSelectObservation,
}: {
  locale: Locale;
  bundle: ProjectBundle;
  selectedObservationId: string | null;
  onSelectObservation: (observationId: string) => void;
}) {
  const tr = translate(locale);
  const [electOutsideScope, setElectOutsideScope] = useState(false);
  const [result, setResult] = useState<ComputeDerivedResult | null>(null);
  const [computedFor, setComputedFor] = useState<string | null>(null);
  const [message, setMessage] = useState<{ readonly tone: "ok" | "error"; readonly text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const samples = useMemo(() => sampleIndex(bundle.samples), [bundle.samples]);
  const observation: Observation | null =
    bundle.observations.find((candidate) => candidate.id === selectedObservationId) ?? null;
  const species: SpeciesId = observation ? speciesForObservation(observation, samples) : "chicken";
  const gate = useMemo(() => gateSummaryFor(species, electOutsideScope), [species, electOutsideScope]);

  function compute(observationToCompute: Observation) {
    setBusy(true);
    setMessage(null);
    try {
      const sample = samples.get(observationToCompute.sampleId);
      const computed = computeDerived({
        projectId: observationToCompute.projectId,
        observationId: observationToCompute.id,
        datasetVersion: observationToCompute.datasetVersion,
        species: sample?.species ?? "chicken",
        measurements: observationToCompute.measurements,
        computedAt: nowIso(),
        albumenHeightPoints: sample?.protocol.albumenHeightPoints ?? null,
        electOutsideScope,
        includeInterpretations: true,
      });
      setResult(computed);
      setComputedFor(observationToCompute.id);
    } catch (error) {
      setMessage({ tone: "error", text: error instanceof Error ? error.message : tr("eqLoadError") });
    } finally {
      setBusy(false);
    }
  }

  async function persist() {
    if (!result || !observation) return;
    setBusy(true);
    setMessage(null);
    try {
      const write = await writeDerivedValues(observation.id, result.derivedValues);
      setMessage({
        tone: "ok",
        text: `${tr("eqSave")}: ${write.written.length} / ${result.derivedValues.length}`,
      });
    } catch (error) {
      setMessage({ tone: "error", text: error instanceof Error ? error.message : tr("eqLoadError") });
    } finally {
      setBusy(false);
    }
  }

  const visibleResult = result && computedFor === observation?.id ? result : null;

  return (
    <SectionCard id="eq-results" title={tr("eqResultsTitle")} lead={tr("eqResultsLead")}>
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
        <div className="min-w-0">
          <label htmlFor="eq-results-observation" className="block text-sm font-medium text-foreground">
            {tr("eqDerivedFor")}
          </label>
          <Select
            id="eq-results-observation"
            className="mt-1.5"
            value={selectedObservationId ?? ""}
            onChange={(event) => onSelectObservation(event.target.value)}
          >
            <option value="">{tr("eqUnspecified")}</option>
            {bundle.observations.map((candidate) => {
              const sample = samples.get(candidate.sampleId);
              return (
                <option key={candidate.id} value={candidate.id}>
                  {`${sample?.sampleLabel ?? candidate.sampleId} · ${observationTypeLabel(locale, candidate.observationType)} · ${candidate.createdAt.slice(0, 16).replace("T", " ")}`}
                </option>
              );
            })}
          </Select>
        </div>
        <Button onClick={() => observation && compute(observation)} disabled={!observation || busy}>
          {busy ? tr("eqComputing") : tr("eqCompute")}
        </Button>
      </div>

      {observation ? (
        <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
          <ObjectBadge type={observation.observationType} locale={locale} />
          <Stamp>{observation.id}</Stamp>
          <span className="text-muted">{speciesLabel(locale, species)}</span>
        </div>
      ) : (
        <div className="mt-3">
          <EmptyState>{tr("eqNoDerived")}</EmptyState>
        </div>
      )}

      <div className="mt-4 rounded-md border border-line p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-foreground">{tr("eqSpeciesScope")}</h3>
          <span className="text-xs text-muted">
            {`${tr("eqGateApproved")} ${gate.allowed} · ${tr("eqGateWarned")} ${gate.warned} · ${tr("eqBlocked")} ${gate.blocked.length}`}
          </span>
        </div>
        <p className="mt-1 text-xs leading-relaxed text-muted">{tr("eqInterpretationChickenOnly")}</p>
        {species !== "chicken" ? (
          <p className="mt-2 text-xs leading-relaxed text-amber-800 dark:text-amber-200">{tr("eqSpeciesOutsideScope")}</p>
        ) : null}
        {gate.blocked.length > 0 ? (
          <div className="mt-2 space-y-2">
            <p className="text-xs text-muted">{`${tr("eqBlocked")}: ${gate.blocked.join(", ")}`}</p>
            <label className="flex min-h-11 items-center gap-2 text-sm text-foreground">
              <input
                type="checkbox"
                checked={electOutsideScope}
                onChange={(event) => setElectOutsideScope(event.target.checked)}
                className="h-4 w-4 accent-[var(--accent)]"
              />
              {tr("eqElectOutsideScope")}
            </label>
          </div>
        ) : null}
      </div>

      {visibleResult ? (
        <div className="mt-4">
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button
              variant="outline"
              onClick={() => void persist()}
              disabled={busy || visibleResult.derivedValues.length === 0}
            >
              {tr("eqSaveDerived")}
            </Button>
          </div>

          {visibleResult.evaluations.length === 0 ? (
            <div className="mt-2">
              <EmptyState>{tr("eqNoDerived")}</EmptyState>
            </div>
          ) : (
            <ul className="mt-2 divide-y divide-line">
              {visibleResult.evaluations.map((evaluation) => {
                const provenance = evaluation.provenance;
                const estimate = evaluation.status === "estimate" || provenance.estimateLabelled;
                return (
                  <li key={evaluation.formulaId} className="py-3">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-foreground">{provenance.outputLabel}</p>
                        <div className="mt-1 flex flex-wrap items-center gap-1">
                          <Stamp>
                            {evaluation.formulaId} v{evaluation.formulaVersion}
                          </Stamp>
                          <Stamp>{derivationLabel(locale, provenance.derivationClass)}</Stamp>
                          {estimate ? <Badge tone="accent">{tr("eqEstimate")}</Badge> : null}
                        </div>
                      </div>
                      <div className="shrink-0 text-left sm:text-right">
                        {evaluation.status === "ok" || evaluation.status === "estimate" ? (
                          <p className="font-mono text-base text-foreground">
                            {formatNumber(evaluation.value, true)}{" "}
                            <span className="text-xs text-muted">{formatUnit(evaluation.unit)}</span>
                          </p>
                        ) : (
                          <p className="text-sm font-medium text-red-700 dark:text-red-300">
                            {evaluation.status === "missing-input" ? tr("eqMissingInput") : tr("eqDomainError")}
                          </p>
                        )}
                      </div>
                    </div>

                    {evaluation.status === "missing-input" ? (
                      <p className="mt-1 text-xs leading-relaxed text-muted">
                        {evaluation.missingInputs.map((input) => inputLabel(locale, input)).join(", ")}
                      </p>
                    ) : null}
                    {evaluation.status === "domain-error" ? (
                      <p className="mt-1 text-xs leading-relaxed text-red-700 dark:text-red-300">{evaluation.message}</p>
                    ) : null}
                    {estimate ? <p className="mt-1 text-xs leading-relaxed text-muted">{tr("eqEstimateNote")}</p> : null}
                    {(evaluation.status === "ok" || evaluation.status === "estimate") &&
                    evaluation.warnings.length > 0 ? (
                      <p className="mt-1 text-xs leading-relaxed text-amber-800 dark:text-amber-200">
                        {evaluation.warnings.map((warning) => warning.message).join(" ")}
                      </p>
                    ) : null}
                    {(evaluation.status === "ok" || evaluation.status === "estimate") &&
                    evaluation.conversions.length > 0 ? (
                      <p className="mt-1 font-mono text-[11px] text-muted">
                        {`${tr("eqConvertedFrom")} ${evaluation.conversions
                          .map((conversion) => `${conversion.fromUnit} → ${conversion.toUnit}`)
                          .join(", ")}`}
                      </p>
                    ) : null}

                    <ProvenanceBlock provenance={provenance} locale={locale} />
                  </li>
                );
              })}
            </ul>
          )}

          {visibleResult.interpretations.length > 0 ? (
            <div className="mt-4 rounded-md border border-line p-3">
              <h4 className="text-sm font-semibold text-foreground">{tr("eqInterpretation")}</h4>
              <ul className="mt-1 divide-y divide-line">
                {visibleResult.interpretations.map((outcome) => (
                  <InterpretationRow key={outcome.formulaId} outcome={outcome} locale={locale} />
                ))}
              </ul>
            </div>
          ) : null}

          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            <div className="rounded-md border border-line p-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted">{tr("eqBlocked")}</p>
              <p className="mt-1 text-sm text-muted">
                {visibleResult.blocked.length === 0
                  ? tr("eqGateNoneBlocked")
                  : visibleResult.blocked.map((entry) => `${entry.formulaId} · ${entry.message}`).join(" ")}
              </p>
            </div>
            <div className="rounded-md border border-line p-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted">{tr("eqSkipped")}</p>
              <p className="mt-1 text-sm text-muted">
                {visibleResult.skipped.length === 0
                  ? tr("eqSkippedNone")
                  : visibleResult.skipped.map((entry) => entry.formulaId).join(", ")}
              </p>
            </div>
          </div>
        </div>
      ) : null}

      <div role="status" aria-live="polite" className="mt-3">
        {message ? <Note tone={message.tone === "ok" ? "ok" : "error"}>{message.text}</Note> : null}
      </div>
    </SectionCard>
  );
}
