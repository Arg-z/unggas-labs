"use client";

import { useState } from "react";
import { Button, Field, Input, Select } from "@/components/ui";
import { deleteFlock, deleteTreatment, saveFlock, saveTreatment } from "@/lib/egg-quality/db";
import {
  EGG_QUALITY_SCHEMA_VERSION,
  EXPERIMENTAL_UNITS,
  type ExperimentalUnit,
  type Flock,
  type Treatment,
} from "@/lib/egg-quality/schema";
import type { Locale } from "@/lib/i18n";
import type { ProjectBundle } from "./data";
import { experimentalUnitLabel, newId, nowIso, translate } from "./format";
import { EmptyState, Note, SectionCard, ScrollArea, Td, Th } from "./ui";

/**
 * Flocks and treatments, the records that decide whether two eggs are
 * replicates. A treatment declares its experimental unit; without one the
 * statistics panel reports the unit as unknown and independence is never
 * assumed. Deleting is a two-step inline confirmation rather than a browser
 * dialog, so the decision stays on the page and inside the keyboard order.
 */

type PendingDelete = { readonly kind: "flock" | "treatment"; readonly id: string; readonly label: string } | null;

export function TreatmentPanel({
  locale,
  bundle,
  onChanged,
}: {
  locale: Locale;
  bundle: ProjectBundle;
  onChanged: () => Promise<void>;
}) {
  const tr = translate(locale);
  const [flockLabel, setFlockLabel] = useState("");
  const [treatmentLabel, setTreatmentLabel] = useState("");
  const [description, setDescription] = useState("");
  const [unit, setUnit] = useState<ExperimentalUnit>("bird");
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<PendingDelete>(null);
  const [message, setMessage] = useState<{ readonly tone: "ok" | "error"; readonly text: string } | null>(null);

  const projectId = bundle.project.id;

  async function addFlock() {
    if (flockLabel.trim().length === 0) return;
    setBusy(true);
    setMessage(null);
    try {
      const flock: Flock = {
        schemaVersion: EGG_QUALITY_SCHEMA_VERSION,
        id: newId("flock"),
        projectId,
        label: flockLabel.trim(),
        createdAt: nowIso(),
      };
      await saveFlock(flock);
      setFlockLabel("");
      await onChanged();
    } catch (error) {
      setMessage({ tone: "error", text: error instanceof Error ? error.message : tr("eqLoadError") });
    } finally {
      setBusy(false);
    }
  }

  async function addTreatment() {
    if (treatmentLabel.trim().length === 0) return;
    setBusy(true);
    setMessage(null);
    try {
      const treatment: Treatment = {
        schemaVersion: EGG_QUALITY_SCHEMA_VERSION,
        id: newId("treatment"),
        projectId,
        label: treatmentLabel.trim(),
        description: description.trim().length > 0 ? description.trim() : null,
        experimentalUnit: unit,
        createdAt: nowIso(),
      };
      await saveTreatment(treatment);
      setTreatmentLabel("");
      setDescription("");
      await onChanged();
    } catch (error) {
      setMessage({ tone: "error", text: error instanceof Error ? error.message : tr("eqLoadError") });
    } finally {
      setBusy(false);
    }
  }

  async function confirmDelete() {
    if (!pending) return;
    setBusy(true);
    setMessage(null);
    try {
      if (pending.kind === "flock") await deleteFlock(pending.id);
      else await deleteTreatment(pending.id);
      setPending(null);
      await onChanged();
    } catch (error) {
      setMessage({ tone: "error", text: error instanceof Error ? error.message : tr("eqLoadError") });
    } finally {
      setBusy(false);
    }
  }

  return (
    <SectionCard id="eq-groups" title={tr("eqGroupTitle")} lead={tr("eqGroupLead")}>
      {pending ? (
        <Note tone="error" className="mb-4">
          <p>{pending.label}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Button onClick={() => void confirmDelete()} disabled={busy}>
              {tr("eqDelete")}
            </Button>
            <Button variant="outline" onClick={() => setPending(null)} disabled={busy}>
              {tr("eqCancel")}
            </Button>
          </div>
        </Note>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="min-w-0 rounded-md border border-line p-3">
          <h3 className="text-sm font-semibold text-foreground">{tr("eqFlocksTitle")}</h3>
          <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-end">
            <div className="min-w-0 flex-1">
              <Field label={tr("eqFlockLabel")} htmlFor="eq-flock-label">
                <Input
                  id="eq-flock-label"
                  value={flockLabel}
                  onChange={(event) => setFlockLabel(event.target.value)}
                  maxLength={160}
                  autoComplete="off"
                />
              </Field>
            </div>
            <Button onClick={() => void addFlock()} disabled={busy || flockLabel.trim().length === 0}>
              {tr("eqAddFlock")}
            </Button>
          </div>
          <div className="mt-3">
            {bundle.flocks.length === 0 ? (
              <EmptyState>{tr("eqNoFlocks")}</EmptyState>
            ) : (
              <ScrollArea label={tr("eqFlocksTitle")}>
                <table className="w-full min-w-[22rem] border-collapse">
                  <thead className="border-b border-line">
                    <tr>
                      <Th>{tr("eqFlockLabel")}</Th>
                      <Th>{tr("eqCreatedAt")}</Th>
                      <Th className="text-right">{tr("eqDelete")}</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {bundle.flocks.map((flock) => (
                      <tr key={flock.id} className="border-b border-line/60 last:border-0">
                        <Td>{flock.label}</Td>
                        <Td className="whitespace-nowrap font-mono text-xs text-muted">{flock.createdAt.slice(0, 10)}</Td>
                        <Td className="text-right">
                          <Button
                            variant="ghost"
                            aria-label={`${tr("eqDelete")}: ${flock.label}`}
                            onClick={() => setPending({ kind: "flock", id: flock.id, label: flock.label })}
                            disabled={busy}
                          >
                            {tr("eqDelete")}
                          </Button>
                        </Td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </ScrollArea>
            )}
          </div>
        </div>

        <div className="min-w-0 rounded-md border border-line p-3">
          <h3 className="text-sm font-semibold text-foreground">{tr("eqTreatmentsTitle")}</h3>
          <div className="mt-3 space-y-2">
            <Field label={tr("eqTreatmentLabel")} htmlFor="eq-treatment-label">
              <Input
                id="eq-treatment-label"
                value={treatmentLabel}
                onChange={(event) => setTreatmentLabel(event.target.value)}
                maxLength={160}
                autoComplete="off"
              />
            </Field>
            <Field label={tr("eqTreatmentDescription")} htmlFor="eq-treatment-description" hint={tr("eqOptional")}>
              <Input
                id="eq-treatment-description"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                maxLength={1000}
                autoComplete="off"
              />
            </Field>
            <Field label={tr("eqExperimentalUnit")} htmlFor="eq-treatment-unit">
              <Select
                id="eq-treatment-unit"
                value={unit}
                onChange={(event) => setUnit(event.target.value as ExperimentalUnit)}
              >
                {EXPERIMENTAL_UNITS.map((candidate) => (
                  <option key={candidate} value={candidate}>
                    {experimentalUnitLabel(locale, candidate)}
                  </option>
                ))}
              </Select>
            </Field>
            <Button onClick={() => void addTreatment()} disabled={busy || treatmentLabel.trim().length === 0}>
              {tr("eqAddTreatment")}
            </Button>
          </div>

          <div className="mt-3">
            {bundle.treatments.length === 0 ? (
              <EmptyState>{tr("eqNoTreatments")}</EmptyState>
            ) : (
              <ScrollArea label={tr("eqTreatmentsTitle")}>
                <table className="w-full min-w-[26rem] border-collapse">
                  <thead className="border-b border-line">
                    <tr>
                      <Th>{tr("eqTreatmentLabel")}</Th>
                      <Th>{tr("eqExperimentalUnit")}</Th>
                      <Th className="text-right">{tr("eqDelete")}</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {bundle.treatments.map((treatment) => (
                      <tr key={treatment.id} className="border-b border-line/60 last:border-0">
                        <Td>
                          <span className="block font-medium">{treatment.label}</span>
                          {treatment.description ? (
                            <span className="block text-xs text-muted">{treatment.description}</span>
                          ) : null}
                        </Td>
                        <Td className="whitespace-nowrap">{experimentalUnitLabel(locale, treatment.experimentalUnit)}</Td>
                        <Td className="text-right">
                          <Button
                            variant="ghost"
                            aria-label={`${tr("eqDelete")}: ${treatment.label}`}
                            onClick={() => setPending({ kind: "treatment", id: treatment.id, label: treatment.label })}
                            disabled={busy}
                          >
                            {tr("eqDelete")}
                          </Button>
                        </Td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </ScrollArea>
            )}
          </div>
        </div>
      </div>

      <div role="status" aria-live="polite" className="mt-3">
        {message ? <Note tone={message.tone === "ok" ? "ok" : "error"}>{message.text}</Note> : null}
      </div>
    </SectionCard>
  );
}
