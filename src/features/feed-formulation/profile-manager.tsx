"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Copy, Download, Plus, Save, Search, Trash2, Upload } from "lucide-react";
import type { Locale } from "@/lib/i18n";
import { Badge, Button, Card, Field, Input, PageHeader, Select } from "@/components/ui";
import { ConfirmDialog } from "@/components/dialog";
import { REQUIREMENT_PROFILES } from "@/data/feed/requirements";
import {
  emptyConstraint,
  emptyProfile,
  parseProfileJson,
  profileFromRequirement,
  PROFILE_SPECIES,
  selectableDefinitionIds,
  serializeProfile,
  validateCustomProfile,
  type CustomProfile,
  withProfileRevision,
} from "@/lib/nutrition/profiles";
import { getNutrientV2 } from "@/lib/nutrition/registry-v2";
import { initFeedStorage, loadCustomProfilesAsync, saveCustomProfileAsync, deleteCustomProfileAsync } from "@/features/feed-formulation/db";

const SPECIES_LABEL: Record<string, string> = {
  broiler: "Broiler chicken",
  layer: "Layer chicken",
  native: "Native chicken",
  quail: "Japanese quail",
  duck: "Duck",
};

function downloadJson(profile: CustomProfile) {
  const blob = new Blob([serializeProfile(profile)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `${profile.id}.json`;
  anchor.click();
  URL.revokeObjectURL(url);
}

function makeProfileCopy(source: CustomProfile): CustomProfile {
  const now = new Date().toISOString();
  return {
    ...source,
    id: `profile-${Date.now().toString(36)}`,
    name: `${source.name} (copy)`,
    version: 1,
    createdAt: now,
    updatedAt: now,
    verificationStatus: "USER_PROVIDED",
    licenseStatus: "LICENSE_UNRESOLVED",
    productionEligible: false,
    constraints: source.constraints.map((constraint, index) => ({ ...constraint, id: `constraint-${Date.now().toString(36)}-${index}` })),
  };
}

export function ProfileManager({ mode, profileId, locale }: { mode: "list" | "editor"; profileId?: string; locale: Locale }) {
  const router = useRouter();
  const [profiles, setProfiles] = useState<CustomProfile[]>([]);
  const [profile, setProfile] = useState<CustomProfile>(() => emptyProfile());
  const [ready, setReady] = useState(false);
  const [message, setMessage] = useState("");
  const [query, setQuery] = useState("");
  const [species, setSpecies] = useState("all");
  const [sort, setSort] = useState<"name" | "updated">("updated");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [nutrientChoice, setNutrientChoice] = useState(selectableDefinitionIds()[0] ?? "energy_me_unspecified");

  async function refresh() {
    await initFeedStorage();
    setProfiles(await loadCustomProfilesAsync());
  }

  useEffect(() => {
    void (async () => {
      await refresh();
      if (mode === "editor" && profileId && profileId !== "new") {
        const found = (await loadCustomProfilesAsync()).find((item) => item.id === profileId);
        if (found) setProfile(found);
        else setMessage("Profile not found. It may have been deleted; historical formulations keep their own snapshot.");
      }
      setReady(true);
    })();
  }, [mode, profileId]);

  useEffect(() => {
    if (!dirty) return;
    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);

  const validation = useMemo(() => validateCustomProfile(profile), [profile]);
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return profiles
      .filter((item) => species === "all" || item.species === species)
      .filter((item) => !needle || `${item.name} ${item.phase} ${item.species}`.toLowerCase().includes(needle))
      .sort((a, b) => (sort === "name" ? a.name.localeCompare(b.name) : b.updatedAt.localeCompare(a.updatedAt)));
  }, [profiles, query, species, sort]);

  function patch(next: Partial<CustomProfile>) {
    setProfile((current) => ({ ...current, ...next }));
    setDirty(true);
  }

  async function save() {
    const check = validateCustomProfile(profile);
    if (!check.valid) {
      setMessage(`Cannot save: ${check.errors[0]}`);
      return;
    }
    const existing = profiles.find((item) => item.id === profile.id);
    const record: CustomProfile = withProfileRevision(existing, {
      ...profile,
      verificationStatus: "USER_PROVIDED",
      licenseStatus: "LICENSE_UNRESOLVED",
      productionEligible: false,
    });
    await saveCustomProfileAsync(record);
    setProfile(record);
    setDirty(false);
    setMessage(`Saved ${record.name} (v${record.version}).`);
    await refresh();
    router.push("/feed-formulation/nutrient-profiles");
  }

  async function duplicate(source: CustomProfile) {
    const copy = makeProfileCopy(source);
    await saveCustomProfileAsync(copy);
    await refresh();
    router.push(`/feed-formulation/nutrient-profiles/${copy.id}`);
  }

  async function remove() {
    await deleteCustomProfileAsync(profile.id);
    router.push("/feed-formulation/nutrient-profiles");
  }

  async function importFile(file: File) {
    try {
      if (file.size > 1_000_000) throw new Error("Profile JSON is larger than 1 MB.");
      const parsed = parseProfileJson(await file.text());
      await saveCustomProfileAsync(parsed);
      await refresh();
      setMessage(`Imported ${parsed.name} as USER_PROVIDED.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Profile import failed.");
    }
  }

  if (!ready) return <Card className="p-6 text-sm text-muted">Loading profiles…</Card>;

  if (mode === "list") {
    return (
      <div className="space-y-8">
        <PageHeader eyebrow="Feed Formulation Engine" title="Custom nutrient profiles" lead="User-provided nutrient requirement profiles. These are not independently verified recommendations and never become production-eligible automatically." />
        <div className="flex flex-wrap items-center gap-2">
          <Link className="inline-flex h-10 items-center gap-2 rounded-md bg-accent px-4 text-sm font-medium text-accent-foreground" href="/feed-formulation/nutrient-profiles/new"><Plus className="h-4 w-4" /> New profile</Link>
          <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-md border border-line px-4 text-sm">
            <Upload className="h-4 w-4" /> Import JSON
            <input type="file" accept=".json,application/json" className="sr-only" aria-label="Import profile JSON" onChange={(event) => { const file = event.target.files?.[0]; if (file) void importFile(file); event.target.value = ""; }} />
          </label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <Input aria-label="Search profiles" className="h-10 w-60 pl-8" placeholder="Search profiles" value={query} onChange={(event) => setQuery(event.target.value)} />
          </div>
          <Select aria-label="Filter by species" className="h-10 w-40" value={species} onChange={(event) => setSpecies(event.target.value)}>
            <option value="all">All species</option>
            {PROFILE_SPECIES.map((item) => <option key={item} value={item}>{SPECIES_LABEL[item]}</option>)}
          </Select>
          <Select aria-label="Sort profiles" className="h-10 w-40" value={sort} onChange={(event) => setSort(event.target.value as "name" | "updated")}>
            <option value="updated">Recently updated</option>
            <option value="name">Name</option>
          </Select>
        </div>
        {message ? <p className="rounded-md border border-line bg-surface-2 px-3 py-2 text-sm">{message}</p> : null}
        <div className="grid gap-4 md:grid-cols-2">
          {filtered.map((item) => (
            <Card key={item.id} className="p-4">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-semibold">{item.name}</h2>
                <Badge>{item.species}</Badge>
                <Badge tone="neutral">USER_PROVIDED</Badge>
                <span className="text-xs text-muted">v{item.version} · {item.constraints.length} constraints</span>
              </div>
              <p className="mt-2 text-xs text-muted">{item.phase || "phase not set"} · {item.ageMin ?? "?"}–{item.ageMax ?? "?"} {item.ageUnit}s</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Link className="inline-flex h-8 items-center rounded-md border border-line px-3 text-sm" href={`/feed-formulation/nutrient-profiles/${item.id}`}>Edit</Link>
                <Button size="sm" variant="outline" onClick={() => void duplicate(item)}><Copy className="h-3.5 w-3.5" /> Duplicate</Button>
                <Button size="sm" variant="outline" onClick={() => downloadJson(item)}><Download className="h-3.5 w-3.5" /> JSON</Button>
              </div>
            </Card>
          ))}
          {filtered.length === 0 ? <Card className="p-6 text-sm text-muted">No custom profiles match. Create one or import canonical JSON.</Card> : null}
        </div>
        <Card className="p-4">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-muted">Official reference profiles (read-only)</h2>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {REQUIREMENT_PROFILES.slice(0, 8).map((item) => (
              <div key={item.id} className="flex items-center gap-2 rounded-md border border-line px-3 py-2 text-sm">
                <span>{item.label[locale]}</span>
                <Badge tone="warn">{item.verificationStatus}</Badge>
                <Button className="ml-auto" size="sm" variant="outline" onClick={() => void duplicate(profileFromRequirement(item))}>Copy</Button>
              </div>
            ))}
          </div>
          <p className="mt-2 text-xs text-muted">Copies are USER_PROVIDED and lose reference verification by design.</p>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Custom nutrient profile" title={profile.name || "New profile"} lead="USER_PROVIDED profile. It is never production-eligible automatically." />
      {message ? <p className="rounded-md border border-line bg-surface-2 px-3 py-2 text-sm">{message}</p> : null}
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => void save()}><Save className="h-4 w-4" /> Save profile</Button>
        <Button variant="outline" onClick={() => downloadJson(profile)}><Download className="h-4 w-4" /> Export JSON</Button>
        <Link className="inline-flex h-10 items-center rounded-md border border-line px-4 text-sm" href="/feed-formulation/nutrient-profiles">Back</Link>
        {profileId && profileId !== "new" ? (
          <Button variant="ghost" onClick={() => setConfirmDelete(true)}><Trash2 className="h-4 w-4" /> Delete</Button>
        ) : null}
      </div>

      <Card className="p-5">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-muted">General information</h2>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <Field label="Profile name" htmlFor="cp-name"><Input id="cp-name" value={profile.name} onChange={(event) => patch({ name: event.target.value })} /></Field>
          <Field label="Species" htmlFor="cp-species"><Select id="cp-species" value={profile.species} onChange={(event) => patch({ species: event.target.value as CustomProfile["species"] })}>{PROFILE_SPECIES.map((item) => <option key={item} value={item}>{SPECIES_LABEL[item]}</option>)}</Select></Field>
          <Field label="Strain or breed" htmlFor="cp-strain"><Input id="cp-strain" value={profile.strain} onChange={(event) => patch({ strain: event.target.value })} /></Field>
          <Field label="Production purpose" htmlFor="cp-purpose"><Input id="cp-purpose" value={profile.purpose} onChange={(event) => patch({ purpose: event.target.value })} /></Field>
          <Field label="Production phase" htmlFor="cp-phase"><Input id="cp-phase" value={profile.phase} onChange={(event) => patch({ phase: event.target.value })} /></Field>
          <Field label="Age unit" htmlFor="cp-age-unit"><Select id="cp-age-unit" value={profile.ageUnit} onChange={(event) => patch({ ageUnit: event.target.value as "day" | "week" })}><option value="day">days</option><option value="week">weeks</option></Select></Field>
          <Field label="Minimum age" htmlFor="cp-age-min"><Input id="cp-age-min" type="number" min={0} step="any" value={profile.ageMin ?? ""} onChange={(event) => patch({ ageMin: event.target.value === "" ? null : Number(event.target.value) })} /></Field>
          <Field label="Maximum age" htmlFor="cp-age-max"><Input id="cp-age-max" type="number" min={0} step="any" value={profile.ageMax ?? ""} onChange={(event) => patch({ ageMax: event.target.value === "" ? null : Number(event.target.value) })} /></Field>
          <Field label="Description" htmlFor="cp-description"><Input id="cp-description" value={profile.description} onChange={(event) => patch({ description: event.target.value })} /></Field>
          <Field label="User notes" htmlFor="cp-notes"><Input id="cp-notes" value={profile.notes} onChange={(event) => patch({ notes: event.target.value })} /></Field>
        </div>
      </Card>

      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-line p-4">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-muted">Nutrient constraints</h2>
          <Select aria-label="Add nutrient definition" className="ml-auto h-11 w-full sm:h-9 sm:w-72" value={nutrientChoice} onChange={(event) => setNutrientChoice(event.target.value)}>
            {selectableDefinitionIds().map((id) => {
              const definition = getNutrientV2(id);
              return <option key={id} value={id}>{definition.scientificName} · {definition.canonicalUnit}</option>;
            })}
          </Select>
          <Button size="sm" variant="outline" onClick={() => { setProfile((current) => ({ ...current, constraints: [...current.constraints, emptyConstraint(nutrientChoice, current.constraints.length)] })); setDirty(true); }}><Plus className="h-3.5 w-3.5" /> Add nutrient</Button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="bg-surface-2 text-left text-xs text-muted"><tr><th className="p-2">Nutrient definition</th><th className="p-2">Unit</th><th className="p-2">Minimum</th><th className="p-2">Maximum</th><th className="p-2">Target</th><th className="p-2">Hard</th><th className="p-2">Weight</th><th className="p-2" /></tr></thead>
            <tbody>
              {profile.constraints.map((constraint, index) => {
                const definition = getNutrientV2(constraint.nutrientIdV2);
                return (
                  <tr key={constraint.id} className="border-t border-line/70">
                    <td className="p-2"><span className="block font-medium">{definition.scientificName}</span><span className="block font-mono text-xs text-muted">{definition.id} · {definition.basis}</span></td>
                    <td className="p-2 text-muted">{constraint.unit}</td>
                    {(["min", "max", "target"] as const).map((field) => (
                      <td key={field} className="p-2"><Input aria-label={`${field === "min" ? "Minimum" : field === "max" ? "Maximum" : "Target"} ${definition.id}`} className="h-8 w-24" type="number" min={0} step="any" value={constraint[field] ?? ""} onChange={(event) => {
                        const value = event.target.value === "" ? null : Number(event.target.value);
                        setProfile((current) => ({ ...current, constraints: current.constraints.map((item, itemIndex) => itemIndex === index ? { ...item, [field]: value } : item) }));
                        setDirty(true);
                      }} /></td>
                    ))}
                    <td className="p-2"><input aria-label={`Hard ${definition.id}`} type="checkbox" checked={constraint.hard} onChange={(event) => { setProfile((current) => ({ ...current, constraints: current.constraints.map((item, itemIndex) => itemIndex === index ? { ...item, hard: event.target.checked } : item) })); setDirty(true); }} /></td>
                    <td className="p-2"><Input aria-label={`Weight ${definition.id}`} className="h-8 w-20" type="number" min={0} step="any" value={constraint.weight} onChange={(event) => { setProfile((current) => ({ ...current, constraints: current.constraints.map((item, itemIndex) => itemIndex === index ? { ...item, weight: Number(event.target.value) } : item) })); setDirty(true); }} /></td>
                    <td className="p-2"><Button size="sm" variant="ghost" aria-label={`Remove ${definition.id}`} onClick={() => { setProfile((current) => ({ ...current, constraints: current.constraints.filter((_, itemIndex) => itemIndex !== index) })); setDirty(true); }}><Trash2 className="h-3.5 w-3.5" /></Button></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <Card className="p-5">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-muted">Scientific metadata</h2>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <Field label="Source name" htmlFor="cp-source"><Input id="cp-source" value={profile.source.name} onChange={(event) => patch({ source: { ...profile.source, name: event.target.value } })} /></Field>
          <Field label="Author or organization" htmlFor="cp-author"><Input id="cp-author" value={profile.source.author} onChange={(event) => patch({ source: { ...profile.source, author: event.target.value } })} /></Field>
          <Field label="Publication year" htmlFor="cp-year"><Input id="cp-year" value={profile.source.year} onChange={(event) => patch({ source: { ...profile.source, year: event.target.value } })} /></Field>
          <Field label="Source URL" htmlFor="cp-url"><Input id="cp-url" value={profile.source.url} onChange={(event) => patch({ source: { ...profile.source, url: event.target.value } })} /></Field>
          <Field label="DOI" htmlFor="cp-doi"><Input id="cp-doi" value={profile.source.doi} onChange={(event) => patch({ source: { ...profile.source, doi: event.target.value } })} /></Field>
          <Field label="Page or table" htmlFor="cp-table"><Input id="cp-table" value={profile.source.table} onChange={(event) => patch({ source: { ...profile.source, table: event.target.value } })} /></Field>
          <Field label="Scientific limitations" htmlFor="cp-limitations"><Input id="cp-limitations" value={profile.source.limitations} onChange={(event) => patch({ source: { ...profile.source, limitations: event.target.value } })} /></Field>
        </div>
      </Card>

      <Card className="p-5">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-muted">Validation summary</h2>
          <Badge tone={validation.valid ? "accent" : "warn"}>{validation.valid ? "valid" : `${validation.errors.length} errors`}</Badge>
          <Badge tone="neutral">USER_PROVIDED</Badge>
          <Badge tone="warn">not production-eligible</Badge>
        </div>
        {validation.errors.length > 0 ? <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-red-600" aria-label="Profile validation errors">{validation.errors.map((error) => <li key={error}>{error}</li>)}</ul> : null}
        {validation.warnings.length > 0 ? <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-amber-700" aria-label="Profile validation warnings">{validation.warnings.map((warning) => <li key={warning}>{warning}</li>)}</ul> : null}
      </Card>
      <ConfirmDialog
        open={confirmDelete}
        title="Delete this nutrient profile?"
        description="The profile will be removed. Saved formulations keep their immutable profile snapshot and historical constraints."
        confirmLabel="Delete profile"
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => { setConfirmDelete(false); void remove(); }}
      />
    </div>
  );
}
