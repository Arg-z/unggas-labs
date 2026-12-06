"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Button, Card, Field, Input } from "@/components/ui";
import { initEggQualityStorage, listProjects, saveProject } from "@/lib/egg-quality/db";
import { EGG_QUALITY_SCHEMA_VERSION, type LabProject } from "@/lib/egg-quality/schema";
import type { Locale } from "@/lib/i18n";
import { formatDate, newId, nowIso, translate } from "./format";
import { EmptyState, ErrorState, LoadingState, Note } from "./ui";

/**
 * Project directory. A project is the container for one laboratory study; it is
 * the only record created before any scientific choice is made, so the form
 * asks for the study identity and nothing else.
 */

type LoadState =
  | { readonly status: "loading" }
  | { readonly status: "error"; readonly message: string }
  | { readonly status: "ready"; readonly projects: readonly LabProject[] };

export function ProjectDirectory({ locale }: { locale: Locale }) {
  const tr = useMemo(() => translate(locale), [locale]);
  const [state, setState] = useState<LoadState>({ status: "loading" });
  const [name, setName] = useState("");
  const [researcher, setResearcher] = useState("");
  const [institution, setInstitution] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ readonly tone: "ok" | "error"; readonly text: string } | null>(null);

  const load = useCallback(async () => {
    try {
      await initEggQualityStorage();
      setState({ status: "ready", projects: await listProjects() });
    } catch (error) {
      setState({ status: "error", message: error instanceof Error ? error.message : tr("eqLoadError") });
    }
  }, [tr]);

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

  async function create() {
    setBusy(true);
    setMessage(null);
    try {
      const project: LabProject = {
        schemaVersion: EGG_QUALITY_SCHEMA_VERSION,
        id: newId("project"),
        name: name.trim(),
        createdAt: nowIso(),
        research: {
          researcher: researcher.trim().length > 0 ? researcher.trim() : null,
          institution: institution.trim().length > 0 ? institution.trim() : null,
          notes: notes.trim().length > 0 ? notes.trim() : null,
        },
      };
      await saveProject(project);
      setName("");
      setResearcher("");
      setInstitution("");
      setNotes("");
      setMessage({ tone: "ok", text: tr("eqProjectSaved") });
      await load();
    } catch (error) {
      setMessage({ tone: "error", text: error instanceof Error ? error.message : tr("eqLoadError") });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <Card className="p-4 sm:p-5">
        <h2 className="text-lg font-semibold tracking-tight text-foreground">{tr("eqNewProject")}</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <Field label={tr("eqProjectName")} htmlFor="eq-project-name" hint={tr("eqRequired")}>
            <Input id="eq-project-name" value={name} onChange={(event) => setName(event.target.value)} maxLength={160} required />
          </Field>
          <Field label={tr("eqResearcher")} htmlFor="eq-project-researcher" hint={tr("eqOptional")}>
            <Input
              id="eq-project-researcher"
              value={researcher}
              onChange={(event) => setResearcher(event.target.value)}
              maxLength={200}
            />
          </Field>
          <Field label={tr("eqInstitution")} htmlFor="eq-project-institution" hint={tr("eqOptional")}>
            <Input
              id="eq-project-institution"
              value={institution}
              onChange={(event) => setInstitution(event.target.value)}
              maxLength={200}
            />
          </Field>
          <Field label={tr("eqNotes")} htmlFor="eq-project-notes" hint={tr("eqOptional")}>
            <Input id="eq-project-notes" value={notes} onChange={(event) => setNotes(event.target.value)} maxLength={2000} />
          </Field>
        </div>
        <div className="mt-3">
          <Button onClick={() => void create()} disabled={busy || name.trim().length === 0}>
            {tr("eqCreateProject")}
          </Button>
        </div>
        <div role="status" aria-live="polite" className="mt-3">
          {message ? <Note tone={message.tone === "ok" ? "ok" : "error"}>{message.text}</Note> : null}
        </div>
      </Card>

      <Card className="p-4 sm:p-5">
        <h2 className="text-lg font-semibold tracking-tight text-foreground">{tr("eqProjectsTitle")}</h2>
        <div className="mt-3">
          {state.status === "loading" ? <LoadingState label={tr("eqLoading")} /> : null}
          {state.status === "error" ? (
            <ErrorState message={state.message} onRetry={() => void load()} retryLabel={tr("eqRetry")} />
          ) : null}
          {state.status === "ready" && state.projects.length === 0 ? <EmptyState>{tr("eqNoProjects")}</EmptyState> : null}
          {state.status === "ready" && state.projects.length > 0 ? (
            <ul className="divide-y divide-line">
              {state.projects.map((project) => (
                <li key={project.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="break-words text-sm font-medium text-foreground">{project.name}</p>
                    <p className="mt-0.5 break-words text-xs text-muted">
                      {[project.research.researcher, project.research.institution, formatDate(project.createdAt)]
                        .filter((part): part is string => Boolean(part))
                        .join(" · ")}
                    </p>
                  </div>
                  <Link
                    href={`/egg-quality/projects/${project.id}`}
                    className="inline-flex min-h-11 shrink-0 items-center rounded-md border border-line px-3 text-sm font-medium text-foreground transition-colors hover:bg-surface-2"
                  >
                    {tr("eqOpenProject")}
                  </Link>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </Card>
    </div>
  );
}
