"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Copy, Download, History, Search, Trash2, Upload } from "lucide-react";
import {
  deleteSavedAsync,
  duplicateFormulationAsync,
  initFeedStorage,
  loadSavedAsync,
  renameFormulationAsync,
  saveFormulationAsync,
  type SavedFormulation,
} from "@/features/feed-formulation/db";
import { parseFormulationJson, serializeFormulation } from "@/lib/nutrition/interchange";
import { Button, Card, Input, Select } from "@/components/ui";
import { ConfirmDialog, PromptDialog } from "@/components/dialog";
import type { Locale } from "@/lib/i18n";

export function SavedFormulas({ locale }: { locale: Locale }) {
  const [items, setItems] = useState<SavedFormulation[]>([]);
  const [message, setMessage] = useState("");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<"updated" | "name">("updated");
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);
  const [pendingRename, setPendingRename] = useState<SavedFormulation | null>(null);

  async function refresh() {
    await initFeedStorage();
    setItems(await loadSavedAsync());
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- IndexedDB data is read after mount
    void refresh();
  }, []);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return items
      .filter((item) => !needle || `${item.name} ${item.input.species} ${item.result.status}`.toLowerCase().includes(needle))
      .sort((a, b) => (sort === "name" ? a.name.localeCompare(b.name) : b.updatedAt.localeCompare(a.updatedAt)));
  }, [items, query, sort]);

  async function remove(id: string) {
    setPendingDelete(null);
    await deleteSavedAsync(id);
    await refresh();
    setMessage("Formulation deleted. Formulation history was not deleted.");
  }

  async function rename(item: SavedFormulation, name: string) {
    setPendingRename(null);
    if (!name) return;
    await renameFormulationAsync(item.id, name);
    await refresh();
  }

  async function duplicate(id: string) {
    const copy = await duplicateFormulationAsync(id);
    await refresh();
    setMessage(`Duplicated as ${copy.name}.`);
  }

  function exportOne(item: SavedFormulation) {
    const blob = new Blob([serializeFormulation(item)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${item.id}.formulation.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  async function importOne(file: File) {
    try {
      if (file.size > 5_000_000) throw new Error("Formulation file is larger than 5 MB.");
      const parsed = parseFormulationJson(await file.text());
      const existing = await loadSavedAsync();
      const record: SavedFormulation = { ...parsed, name: `${parsed.name} (imported)`, id: existing.some((item) => item.id === parsed.id) ? `${parsed.id}-imported-${Date.now()}` : parsed.id };
      await saveFormulationAsync(record.input, record.result, record.profileSnapshot, true);
      await refresh();
      setMessage("Imported formulation as historical/untrusted. Re-run optimization before use.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Formulation import failed.");
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <Input aria-label="Search formulations" className="h-10 w-64 pl-8" placeholder="Search formulations" value={query} onChange={(event) => setQuery(event.target.value)} />
        </div>
        <Select aria-label="Sort formulations" className="h-10 w-40" value={sort} onChange={(event) => setSort(event.target.value as "updated" | "name")}>
          <option value="updated">Recently updated</option>
          <option value="name">Name</option>
        </Select>
        <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-md border border-line px-4 text-sm">
          <Upload className="h-4 w-4" /> Import formulation JSON
          <input type="file" accept="application/json,.json" aria-label="Import formulation JSON" className="sr-only" onChange={(event) => { const file = event.target.files?.[0]; if (file) void importOne(file); event.target.value = ""; }} />
        </label>
        <Link className="inline-flex h-10 items-center gap-2 rounded-md border border-line px-4 text-sm" href="/feed-formulation/history"><History className="h-4 w-4" /> Formulation history</Link>
        <Link className="inline-flex h-10 items-center gap-2 rounded-md border border-line px-4 text-sm" href="/feed-formulation/data-management">Backup & restore</Link>
      </div>
      {message ? <p className="text-sm text-muted">{message}</p> : null}
      {filtered.length === 0 ? (
        <Card className="p-5 text-sm text-muted">No saved formulation matches. Run the workspace and use Save.</Card>
      ) : (
        <div className="space-y-2">
          {filtered.map((item) => (
            <Card key={item.id} className="flex flex-wrap items-center gap-3 p-4">
              <div className="min-w-0">
                <p className="font-medium">{item.name} {item.imported ? <span className="text-xs text-amber-700">(imported historical)</span> : null}</p>
                <p className="text-xs text-muted">{new Date(item.updatedAt).toLocaleString("id-ID")} · {item.result.status} · {item.input.batchKg} kg · {item.input.species}</p>
                <p className="text-xs text-muted">Cost/kg: {item.result.objectivePerKg === null ? "—" : item.result.objectivePerKg.toLocaleString("id-ID", { maximumFractionDigits: 0 })} IDR · profile {item.input.profileId ?? "custom"}</p>
              </div>
              <div className="ml-auto flex flex-wrap gap-1">
                <Link className="inline-flex h-8 items-center rounded-md border border-line px-3 text-sm hover:bg-surface-2" href={`/feed-formulation/workspace?id=${item.id}`}>Open</Link>
                <Link className="inline-flex h-8 items-center rounded-md border border-line px-3 text-sm hover:bg-surface-2" href={`/feed-formulation/history?formulation=${item.id}`}>Snapshots</Link>
                <Button size="sm" variant="outline" onClick={() => setPendingRename(item)}>Rename</Button>
                <Button size="sm" variant="outline" onClick={() => void duplicate(item.id)}><Copy className="h-3.5 w-3.5" /> Duplicate</Button>
                <Button size="sm" variant="outline" onClick={() => exportOne(item)}><Download className="h-3.5 w-3.5" /> JSON</Button>
                <Button size="sm" variant="ghost" onClick={() => setPendingDelete(item.id)}><Trash2 className="h-3.5 w-3.5" /> Delete</Button>
              </div>
            </Card>
          ))}
        </div>
      )}
      <ConfirmDialog
        open={pendingDelete !== null}
        title="Delete this saved formulation?"
        description="The formulation is removed from the saved list. Historical snapshots are retained separately."
        confirmLabel="Delete formulation"
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => { if (pendingDelete) void remove(pendingDelete); }}
      />
      <PromptDialog
        key={pendingRename?.id ?? "rename-dialog"}
        open={pendingRename !== null}
        title="Rename formulation"
        label="Formulation name"
        initialValue={pendingRename?.name ?? ""}
        confirmLabel="Rename"
        onCancel={() => setPendingRename(null)}
        onConfirm={(name) => { if (pendingRename) void rename(pendingRename, name); }}
      />
      <p className="text-xs text-muted">Saved locally in this browser. {locale === "id" ? "Tidak ada data yang dikirim ke server." : "No data is sent to a server."} Export a backup before clearing browser data.</p>
    </div>
  );
}
