"use client";

import { useMemo, useState } from "react";
import { Button, Field, Input, Select } from "@/components/ui";
import { saveSample } from "@/lib/egg-quality/db";
import {
  DENSITY_METHODS,
  EGG_QUALITY_SCHEMA_VERSION,
  SPECIES_IDS,
  STRENGTH_ORIENTATIONS,
  UNSPECIFIED,
  type EggSample,
  type SampleProtocol,
  type SpeciesId,
} from "@/lib/egg-quality/schema";
import type { Locale } from "@/lib/i18n";
import { groupObservationsBySample, type ProjectBundle } from "./data";
import {
  densityMethodLabel,
  newId,
  nowIso,
  speciesLabel,
  strengthOrientationLabel,
  translate,
} from "./format";
import { EmptyState, Note, SectionCard, ScrollArea, Td, Th } from "./ui";

/**
 * Sample records. A sample is one experimental unit and it carries the protocol
 * fields that move the measured values (albumen-height point count, membrane
 * state, thickness sites, strength instrument, density method). They are stored
 * with the sample, never inferred later, because two protocols produce
 * incomparable numbers.
 */

type DensityMethod = SampleProtocol["densityMethod"];
type StrengthOrientation = SampleProtocol["strengthOrientation"];
type AlbumenPointChoice = "1" | "3" | typeof UNSPECIFIED;
type MembraneChoice = "included" | "excluded" | typeof UNSPECIFIED;

function parseOptionalNumber(value: string): number | null {
  const trimmed = value.trim();
  if (trimmed.length === 0) return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

export function SamplePanel({
  locale,
  bundle,
  onChanged,
  onSelectSample,
  selectedSampleId,
}: {
  locale: Locale;
  bundle: ProjectBundle;
  onChanged: () => Promise<void>;
  onSelectSample: (sampleId: string) => void;
  selectedSampleId: string | null;
}) {
  const tr = translate(locale);
  const [open, setOpen] = useState(false);
  const [label, setLabel] = useState("");
  const [species, setSpecies] = useState<SpeciesId>("chicken");
  const [flockId, setFlockId] = useState("");
  const [treatmentId, setTreatmentId] = useState("");
  const [replicate, setReplicate] = useState("1");
  const [samplingDate, setSamplingDate] = useState(today());
  const [birdAge, setBirdAge] = useState("");
  const [storageDays, setStorageDays] = useState("");
  const [storageTemp, setStorageTemp] = useState("");
  const [albumenPoints, setAlbumenPoints] = useState<AlbumenPointChoice>("3");
  const [membrane, setMembrane] = useState<MembraneChoice>(UNSPECIFIED);
  const [thicknessSites, setThicknessSites] = useState("blunt, equator, sharp");
  const [dryingProtocol, setDryingProtocol] = useState("");
  const [strengthInstrument, setStrengthInstrument] = useState("");
  const [strengthOrientation, setStrengthOrientation] = useState<StrengthOrientation>(UNSPECIFIED);
  const [loadingSpeed, setLoadingSpeed] = useState("");
  const [densityMethod, setDensityMethod] = useState<DensityMethod>(UNSPECIFIED);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ readonly tone: "ok" | "error"; readonly text: string } | null>(null);

  const observationsBySample = useMemo(() => groupObservationsBySample(bundle.observations), [bundle.observations]);
  const flockLabelById = useMemo(
    () => new Map(bundle.flocks.map((flock) => [flock.id, flock.label] as const)),
    [bundle.flocks],
  );
  const treatmentLabelById = useMemo(
    () => new Map(bundle.treatments.map((treatment) => [treatment.id, treatment.label] as const)),
    [bundle.treatments],
  );

  async function submit() {
    setBusy(true);
    setMessage(null);
    try {
      const sites = thicknessSites
        .split(",")
        .map((site) => site.trim())
        .filter((site) => site.length > 0);
      const sample: EggSample = {
        schemaVersion: EGG_QUALITY_SCHEMA_VERSION,
        id: newId("sample"),
        projectId: bundle.project.id,
        species,
        breed: null,
        flockId: flockId.length > 0 ? flockId : null,
        treatmentId: treatmentId.length > 0 ? treatmentId : null,
        replicate: Math.max(1, Math.trunc(Number(replicate) || 1)),
        sampleLabel: label.trim(),
        samplingDate,
        birdAgeDays: parseOptionalNumber(birdAge),
        storageDurationDays: parseOptionalNumber(storageDays),
        storageTempC: parseOptionalNumber(storageTemp),
        protocol: {
          albumenHeightPoints: albumenPoints === UNSPECIFIED ? UNSPECIFIED : Number(albumenPoints) === 1 ? 1 : 3,
          shellMembraneIncluded:
            membrane === UNSPECIFIED ? UNSPECIFIED : membrane === "included" ? true : false,
          thicknessLocations: sites,
          shellDryingProtocol: dryingProtocol.trim().length > 0 ? dryingProtocol.trim() : null,
          strengthInstrument: strengthInstrument.trim().length > 0 ? strengthInstrument.trim() : null,
          strengthOrientation,
          strengthLoadingSpeedMmPerMin: parseOptionalNumber(loadingSpeed),
          densityMethod,
        },
        notes: null,
        createdAt: nowIso(),
      };
      await saveSample(sample);
      setLabel("");
      setMessage({ tone: "ok", text: tr("eqSampleSaved") });
      await onChanged();
    } catch (error) {
      setMessage({ tone: "error", text: error instanceof Error ? error.message : tr("eqLoadError") });
    } finally {
      setBusy(false);
    }
  }

  return (
    <SectionCard
      id="eq-samples"
      title={tr("eqSamplesTitle")}
      lead={tr("eqSamplesLead")}
      actions={
        <Button variant={open ? "outline" : "primary"} onClick={() => setOpen((value) => !value)} aria-expanded={open}>
          {open ? tr("eqCancel") : tr("eqNewSample")}
        </Button>
      }
    >
      {open ? (
        <div className="mb-5 rounded-md border border-line p-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={tr("eqSampleLabel")} htmlFor="eq-sample-label" hint={tr("eqRequired")}>
              <Input
                id="eq-sample-label"
                value={label}
                onChange={(event) => setLabel(event.target.value)}
                maxLength={160}
                required
              />
            </Field>
            <Field label={tr("species")} htmlFor="eq-sample-species">
              <Select id="eq-sample-species" value={species} onChange={(event) => setSpecies(event.target.value as SpeciesId)}>
                {SPECIES_IDS.map((candidate) => (
                  <option key={candidate} value={candidate}>
                    {speciesLabel(locale, candidate)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={tr("eqFlock")} htmlFor="eq-sample-flock" hint={tr("eqOptional")}>
              <Select id="eq-sample-flock" value={flockId} onChange={(event) => setFlockId(event.target.value)}>
                <option value="">{tr("eqUnspecified")}</option>
                {bundle.flocks.map((flock) => (
                  <option key={flock.id} value={flock.id}>
                    {flock.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={tr("eqTreatment")} htmlFor="eq-sample-treatment" hint={tr("eqOptional")}>
              <Select id="eq-sample-treatment" value={treatmentId} onChange={(event) => setTreatmentId(event.target.value)}>
                <option value="">{tr("eqUnspecified")}</option>
                {bundle.treatments.map((treatment) => (
                  <option key={treatment.id} value={treatment.id}>
                    {treatment.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={tr("eqReplicate")} htmlFor="eq-sample-replicate">
              <Input
                id="eq-sample-replicate"
                type="number"
                min={1}
                step={1}
                value={replicate}
                onChange={(event) => setReplicate(event.target.value)}
              />
            </Field>
            <Field label={tr("eqSamplingDate")} htmlFor="eq-sample-date">
              <Input
                id="eq-sample-date"
                type="date"
                value={samplingDate}
                onChange={(event) => setSamplingDate(event.target.value)}
                required
              />
            </Field>
            <Field label={tr("eqBirdAgeDays")} htmlFor="eq-sample-bird-age" hint={tr("eqOptional")}>
              <Input
                id="eq-sample-bird-age"
                type="number"
                min={0}
                step="any"
                value={birdAge}
                onChange={(event) => setBirdAge(event.target.value)}
              />
            </Field>
            <Field label={tr("eqStorageDays")} htmlFor="eq-sample-storage-days" hint={tr("eqOptional")}>
              <Input
                id="eq-sample-storage-days"
                type="number"
                min={0}
                step="any"
                value={storageDays}
                onChange={(event) => setStorageDays(event.target.value)}
              />
            </Field>
            <Field label={tr("eqStorageTempC")} htmlFor="eq-sample-storage-temp" hint={tr("eqOptional")}>
              <Input
                id="eq-sample-storage-temp"
                type="number"
                step="any"
                value={storageTemp}
                onChange={(event) => setStorageTemp(event.target.value)}
              />
            </Field>
          </div>

          <fieldset className="mt-4 min-w-0 rounded-md border border-line p-3">
            <legend className="px-1 text-xs font-semibold uppercase tracking-wide text-muted">{tr("eqProtocol")}</legend>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={tr("eqProtocolAlbumenPoints")} htmlFor="eq-sample-albumen">
                <Select
                  id="eq-sample-albumen"
                  value={albumenPoints}
                  onChange={(event) => setAlbumenPoints(event.target.value as AlbumenPointChoice)}
                >
                  <option value="1">1</option>
                  <option value="3">3</option>
                  <option value={UNSPECIFIED}>{tr("eqUnspecified")}</option>
                </Select>
              </Field>
              <Field label={tr("eqProtocolMembrane")} htmlFor="eq-sample-membrane">
                <Select
                  id="eq-sample-membrane"
                  value={membrane}
                  onChange={(event) => setMembrane(event.target.value as MembraneChoice)}
                >
                  <option value="included">{tr("eqProtocolMembraneIncluded")}</option>
                  <option value="excluded">{tr("eqProtocolMembraneExcluded")}</option>
                  <option value={UNSPECIFIED}>{tr("eqUnspecified")}</option>
                </Select>
              </Field>
              <Field label={tr("eqProtocolThicknessSites")} htmlFor="eq-sample-sites" hint={tr("eqProtocolThicknessSitesHint")}>
                <Input
                  id="eq-sample-sites"
                  value={thicknessSites}
                  onChange={(event) => setThicknessSites(event.target.value)}
                  maxLength={400}
                />
              </Field>
              <Field label={tr("eqProtocolShellDrying")} htmlFor="eq-sample-drying" hint={tr("eqOptional")}>
                <Input
                  id="eq-sample-drying"
                  value={dryingProtocol}
                  onChange={(event) => setDryingProtocol(event.target.value)}
                  maxLength={200}
                />
              </Field>
              <Field label={tr("eqProtocolStrength")} htmlFor="eq-sample-instrument" hint={tr("eqOptional")}>
                <Input
                  id="eq-sample-instrument"
                  value={strengthInstrument}
                  onChange={(event) => setStrengthInstrument(event.target.value)}
                  maxLength={120}
                />
              </Field>
              <Field label={tr("eqProtocolDensityMethod")} htmlFor="eq-sample-density">
                <Select
                  id="eq-sample-density"
                  value={densityMethod}
                  onChange={(event) => setDensityMethod(event.target.value as DensityMethod)}
                >
                  {DENSITY_METHODS.map((method) => (
                    <option key={method} value={method}>
                      {densityMethodLabel(locale, method)}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label={tr("eqProtocolOrientation")} htmlFor="eq-sample-orientation">
                <Select
                  id="eq-sample-orientation"
                  value={strengthOrientation}
                  onChange={(event) => setStrengthOrientation(event.target.value as StrengthOrientation)}
                >
                  {STRENGTH_ORIENTATIONS.map((orientation) => (
                    <option key={orientation} value={orientation}>
                      {strengthOrientationLabel(locale, orientation)}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label={tr("eqProtocolStrengthSpeed")} htmlFor="eq-sample-speed" hint={tr("eqOptional")}>
                <Input
                  id="eq-sample-speed"
                  type="number"
                  min={0}
                  step="any"
                  value={loadingSpeed}
                  onChange={(event) => setLoadingSpeed(event.target.value)}
                />
              </Field>
            </div>
          </fieldset>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Button onClick={() => void submit()} disabled={busy || label.trim().length === 0}>
              {tr("eqSave")}
            </Button>
            <span className="text-xs text-muted">{tr("eqMissingIsNotZero")}</span>
          </div>
        </div>
      ) : null}

      {bundle.samples.length === 0 ? (
        <EmptyState>{tr("eqNoSamples")}</EmptyState>
      ) : (
        <ScrollArea label={tr("eqSamplesTitle")}>
          <table className="w-full min-w-[44rem] border-collapse">
            <thead className="border-b border-line">
              <tr>
                <Th>{tr("eqSampleLabel")}</Th>
                <Th>{tr("species")}</Th>
                <Th>{tr("eqFlock")}</Th>
                <Th>{tr("eqTreatment")}</Th>
                <Th>{tr("eqReplicate")}</Th>
                <Th>{tr("eqObservationsCount")}</Th>
                <Th>{tr("eqProtocol")}</Th>
                <Th className="text-right">{tr("eqSectionEntry")}</Th>
              </tr>
            </thead>
            <tbody>
              {bundle.samples.map((sample) => {
                const observations = observationsBySample.get(sample.id) ?? [];
                const sites = sample.protocol.thicknessLocations;
                return (
                  <tr
                    key={sample.id}
                    className={`border-b border-line/60 last:border-0 ${sample.id === selectedSampleId ? "bg-surface-2" : ""}`}
                  >
                    <Td>
                      <span className="block font-medium">{sample.sampleLabel}</span>
                      <span className="block font-mono text-[11px] text-muted">{sample.samplingDate}</span>
                    </Td>
                    <Td>{speciesLabel(locale, sample.species)}</Td>
                    <Td>{sample.flockId ? flockLabelById.get(sample.flockId) ?? "?" : tr("eqUnspecified")}</Td>
                    <Td>{sample.treatmentId ? treatmentLabelById.get(sample.treatmentId) ?? "?" : tr("eqUnspecified")}</Td>
                    <Td className="font-mono text-xs">{sample.replicate}</Td>
                    <Td className="font-mono text-xs">{observations.length}</Td>
                    <Td className="max-w-[16rem] text-xs leading-relaxed text-muted">
                      <span className="block">
                        {tr("eqProtocolAlbumenPoints")}:{" "}
                        {sample.protocol.albumenHeightPoints === UNSPECIFIED
                          ? tr("eqUnspecified")
                          : sample.protocol.albumenHeightPoints}
                      </span>
                      <span className="block">
                        {tr("eqProtocolThicknessSites")}: {sites.length}
                      </span>
                      {sample.protocol.densityMethod !== UNSPECIFIED ? (
                        <span className="block">{densityMethodLabel(locale, sample.protocol.densityMethod)}</span>
                      ) : null}
                    </Td>
                    <Td className="text-right">
                      <Button
                        variant="outline"
                        aria-label={`${tr("eqSectionEntry")}: ${sample.sampleLabel}`}
                        onClick={() => {
                          onSelectSample(sample.id);
                          document.getElementById("eq-entry")?.scrollIntoView({ block: "start" });
                        }}
                      >
                        {tr("eqSectionEntry")}
                      </Button>
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </ScrollArea>
      )}

      <div role="status" aria-live="polite" className="mt-3">
        {message ? <Note tone={message.tone === "ok" ? "ok" : "error"}>{message.text}</Note> : null}
      </div>
    </SectionCard>
  );
}
