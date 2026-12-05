"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Download, Trash2, Upload } from "lucide-react";
import {
  deleteSavedAsync,
  initFeedStorage,
  loadSavedAsync,
  saveFormulationAsync,
  type SavedFormulation,
} from "@/features/feed-formulation/db";
import { Button, Card } from "@/components/ui";
import type { Locale } from "@/lib/i18n";

export function SavedFormulas({ locale }: { locale: Locale }) {
  const [items, setItems] = useState<SavedFormulation[]>([]);
  const [message, setMessage] = useState("");

  useEffect(() => {
    void (async () => {
      await initFeedStorage();
      setItems(await loadSavedAsync());
    })();
  }, []);

  async function remove(id: string) {
    await deleteSavedAsync(id);
    setItems(await loadSavedAsync());
  }

  async function exportAll() {
    const blob = new Blob([JSON.stringify(await loadSavedAsync(), null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "unggaslabs-formulations.json";
    anchor.click();
    URL.revokeObjectURL(url);
  }

  async function importAll(file: File) {
    if (file.size > 2_000_000) {
      setMessage("Project file is larger than 2 MB.");
      return;
    }
    try {
      const parsed: unknown = JSON.parse(await file.text());
      if (!Array.isArray(parsed)) throw new Error("Expected an array.");
      const existing = await loadSavedAsync();
      const valid = parsed.filter((item): item is SavedFormulation =>
        typeof item === "object" && item !== null && "id" in item && "input" in item && "result" in item,
      );
      for (const item of valid) {
        if (!existing.some((old) => old.id === item.id)) await saveFormulationAsync(item.input, item.result);
      }
      setItems(await loadSavedAsync());
      setMessage(`Imported ${valid.length} formulation(s).`);
    } catch {
      setMessage("Project import failed: invalid JSON structure.");
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={() => void exportAll()} disabled={items.length === 0}><Download className="h-4 w-4" /> Export project</Button>
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-line bg-surface px-3 text-sm">
          <Upload className="h-4 w-4" /> Import project
          <input type="file" accept="application/json,.json" className="sr-only" onChange={(event) => { const file = event.target.files?.[0]; if (file) void importAll(file); event.target.value = ""; }} />
        </label>
      </div>
      {message ? <p className="text-sm text-muted">{message}</p> : null}
      {items.length === 0 ? (
        <Card className="p-5 text-sm text-muted">No saved formulation yet. Run the workspace and use Save.</Card>
      ) : (
        <div className="space-y-2">
          {items.map((item) => (
            <Card key={item.id} className="flex flex-wrap items-center gap-3 p-4">
              <div className="min-w-0">
                <p className="font-medium">{item.name}</p>
                <p className="text-xs text-muted">{new Date(item.updatedAt).toLocaleString("id-ID")} · {item.result.status} · {item.input.batchKg} kg</p>
                <p className="text-xs text-muted">Cost/kg: {item.result.objectivePerKg === null ? "—" : item.result.objectivePerKg.toLocaleString("id-ID", { maximumFractionDigits: 0 })} IDR</p>
              </div>
              <div className="ml-auto flex flex-wrap gap-1">
                <Link className="inline-flex h-8 items-center rounded-md border border-line px-3 text-sm hover:bg-surface-2" href={`/feed-formulation/workspace?id=${item.id}`}>Open</Link>
                <Link className="inline-flex h-8 items-center rounded-md border border-line px-3 text-sm hover:bg-surface-2" href={`/feed-formulation/comparison?a=${item.id}`}>Compare</Link>
                <Button size="sm" variant="ghost" onClick={() => void remove(item.id)}><Trash2 className="h-3.5 w-3.5" /> Delete</Button>
              </div>
            </Card>
          ))}
        </div>
      )}
      <p className="text-xs text-muted">Saved locally in this browser. {locale === "id" ? "Tidak ada data yang dikirim ke server." : "No data is sent to a server."}</p>
    </div>
  );
}
