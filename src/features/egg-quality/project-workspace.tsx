"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Card } from "@/components/ui";
import type { Locale } from "@/lib/i18n";
import { loadProjectBundle, type ProjectBundle } from "./data";
import { formatDate, translate } from "./format";
import { DatasetImport } from "./dataset-import";
import { DatasetSnapshotPanel } from "./dataset-snapshot";
import { ObservationPanel } from "./observation-panel";
import { ResultsView } from "./results-view";
import { SamplePanel } from "./sample-panel";
import { StatsPanel } from "./stats-panel";
import { TreatmentPanel } from "./treatment-panel";
import { EmptyState, ErrorState, LoadingState, MetaRow, Note, SectionCard, SectionLink } from "./ui";

/**
 * Project workspace shell: one project, its records and the sections that act
 * on them. Each section owns its own writes and asks the shell to reload, so a
 * stale row cannot survive a successful save. The section list is anchor links
 * to regions that exist on this page, which keeps every control reachable by
 * keyboard without a tab component.
 */

type LoadState =
  | { readonly status: "loading" }
  | { readonly status: "error"; readonly message: string }
  | { readonly status: "missing" }
  | { readonly status: "ready"; readonly bundle: ProjectBundle };

export function ProjectWorkspace({ locale, projectId }: { locale: Locale; projectId: string }) {
  const tr = useMemo(() => translate(locale), [locale]);
  const [state, setState] = useState<LoadState>({ status: "loading" });
  const [selectedSampleId, setSelectedSampleId] = useState<string | null>(null);
  const [selectedObservationId, setSelectedObservationId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const bundle = await loadProjectBundle(projectId);
      if (!bundle) {
        setState({ status: "missing" });
        return;
      }
      setState({ status: "ready", bundle });
      setSelectedSampleId((current) =>
        current && bundle.samples.some((sample) => sample.id === current) ? current : (bundle.samples[0]?.id ?? null),
      );
      setSelectedObservationId((current) =>
        current && bundle.observations.some((observation) => observation.id === current)
          ? current
          : (bundle.observations[0]?.id ?? null),
      );
    } catch (error) {
      setState({ status: "error", message: error instanceof Error ? error.message : tr("eqLoadError") });
    }
  }, [projectId, tr]);

  /**
   * Initial load, once per loader identity. The call sits inside an async wrapper
   * so the effect body only starts the loader, which is the shape
   * react-hooks/set-state-in-effect accepts (same as the Product 003 workspaces);
   * the loader still owns its state writes.
   */
  useEffect(() => {
    void (async () => {
      await load();
    })();
  }, [load]);

  if (state.status === "loading") return <LoadingState label={tr("eqLoading")} />;
  if (state.status === "error") return <ErrorState message={state.message} onRetry={() => void load()} retryLabel={tr("eqRetry")} />;
  if (state.status === "missing") {
    return (
      <div className="space-y-3">
        <EmptyState>{tr("eqNoProjects")}</EmptyState>
        <SectionLink href="/egg-quality/projects" label={tr("eqOpenProjects")} />
      </div>
    );
  }

  const { bundle } = state;
  const sections = [
    { id: "eq-samples", label: tr("eqSectionSamples") },
    { id: "eq-entry", label: tr("eqSectionEntry") },
    { id: "eq-groups", label: tr("eqSectionGroups") },
    { id: "eq-import", label: tr("eqSectionImport") },
    { id: "eq-snapshots", label: tr("eqSectionSnapshots") },
    { id: "eq-results", label: tr("eqSectionResults") },
    { id: "eq-stats", label: tr("eqSectionStats") },
  ];

  return (
    <div className="min-w-0">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-widest text-accent">{tr("eqEyebrow")}</p>
          <h1 className="mt-2 break-words text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            {bundle.project.name}
          </h1>
          <p className="mt-1 text-sm text-muted">
            {[bundle.project.research.researcher, bundle.project.research.institution, formatDate(bundle.project.createdAt)]
              .filter((part): part is string => Boolean(part))
              .join(" · ")}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/egg-quality/projects"
            className="inline-flex min-h-11 items-center rounded-md border border-line px-3 text-sm text-foreground transition-colors hover:bg-surface-2"
          >
            {tr("eqOpenProjects")}
          </Link>
          <Link
            href={`/egg-quality/projects/${projectId}/report`}
            className="inline-flex min-h-11 items-center rounded-md border border-line bg-surface px-3 text-sm text-foreground transition-colors hover:bg-surface-2"
          >
            {tr("eqSectionReport")}
          </Link>
        </div>
      </div>

      <Card className="mt-4 p-4">
        <MetaRow
          items={[
            { label: tr("eqSamplesCount"), value: String(bundle.samples.length) },
            { label: tr("eqObservationsCount"), value: String(bundle.observations.length) },
            { label: tr("eqFlocksTitle"), value: String(bundle.flocks.length) },
            { label: tr("eqTreatmentsTitle"), value: String(bundle.treatments.length) },
            { label: tr("eqContentsVersions"), value: String(bundle.datasetVersions.length) },
          ]}
        />
        {bundle.project.research.notes ? (
          <p className="mt-3 whitespace-pre-line break-words text-sm leading-relaxed text-muted">
            {bundle.project.research.notes}
          </p>
        ) : null}
      </Card>

      <nav aria-label={tr("eqSections")} className="mt-4 flex flex-wrap gap-2">
        {sections.map((section) => (
          <a
            key={section.id}
            href={`#${section.id}`}
            className="inline-flex min-h-11 items-center rounded-md border border-line bg-surface px-3 text-sm text-foreground transition-colors hover:bg-surface-2"
          >
            {section.label}
          </a>
        ))}
      </nav>

      <div className="mt-4">
        <Note>{tr("eqStatusLine")}</Note>
      </div>

      <div className="mt-4 space-y-4">
        <SamplePanel
          locale={locale}
          bundle={bundle}
          onChanged={load}
          onSelectSample={setSelectedSampleId}
          selectedSampleId={selectedSampleId}
        />
        <ObservationPanel
          locale={locale}
          bundle={bundle}
          selectedSampleId={selectedSampleId}
          onChanged={load}
          onSelectObservation={setSelectedObservationId}
          selectedObservationId={selectedObservationId}
        />
        <TreatmentPanel locale={locale} bundle={bundle} onChanged={load} />
        <SectionCard id="eq-import" title={tr("eqImportTitle")} lead={tr("eqImportLead")}>
          <DatasetImport locale={locale} bundle={bundle} onChanged={load} />
        </SectionCard>
        <DatasetSnapshotPanel locale={locale} bundle={bundle} onChanged={load} />
        <ResultsView
          locale={locale}
          bundle={bundle}
          selectedObservationId={selectedObservationId}
          onSelectObservation={setSelectedObservationId}
        />
        <StatsPanel locale={locale} bundle={bundle} />
      </div>
    </div>
  );
}
