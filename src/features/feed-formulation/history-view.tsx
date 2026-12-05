"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Download, RotateCcw } from "lucide-react";
import { initFeedStorage, loadHistoryAsync, type HistoryEntry } from "@/features/feed-formulation/db";
import { serializeFormulation } from "@/lib/nutrition/interchange";
import { Badge, Button, Card, Input } from "@/components/ui";

export function HistoryView({ formulationId }: { formulationId?: string }) {
  const [items, setItems] = useState<HistoryEntry[]>([]);
  const [query, setQuery] = useState("");

  useEffect(() => {
    void (async () => {
      await initFeedStorage();
      setItems(await loadHistoryAsync());
    })();
  }, []);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return items
      .filter((item) => !formulationId || item.formulationId === formulationId)
      .filter((item) => !needle || `${item.snapshot.name} ${item.snapshot.input.species} ${item.snapshot.result.status}`.toLowerCase().includes(needle));
  }, [items, formulationId, query]);

  function exportSnapshot(item: HistoryEntry) {
    const blob = new Blob([serializeFormulation(item.snapshot)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${item.id}.snapshot.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-4">
      <Input aria-label="Search history" className="h-10 max-w-sm" placeholder="Search history" value={query} onChange={(event) => setQuery(event.target.value)} />
      <p className="text-xs text-muted">Snapshots are immutable. Restoring creates a new working input; the original snapshot is never modified.</p>
      {filtered.length === 0 ? <Card className="p-5 text-sm text-muted">No historical snapshot yet. Run and save a formulation.</Card> : null}
      {filtered.map((item) => (
        <Card key={item.id} className="p-4">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-semibold">{item.snapshot.name}</h2>
            <Badge>{item.snapshot.result.status}</Badge>
            <span className="text-xs text-muted">{new Date(item.timestamp).toLocaleString("id-ID")} · v{item.snapshot.schemaVersion ?? "2.0.0"} · {item.snapshot.input.species} · {item.snapshot.input.batchKg} kg</span>
          </div>
          <p className="mt-1 text-xs text-muted">Cost/kg {item.snapshot.result.objectivePerKg ?? "—"} · {item.snapshot.result.composition?.length ?? 0} ingredients · {item.snapshot.result.nutrients?.length ?? 0} nutrient rows · profile {item.snapshot.input.profileId ?? "custom"}</p>
          <details className="mt-2 text-xs text-muted">
            <summary className="cursor-pointer">Snapshot details</summary>
            <pre className="mt-2 max-h-64 overflow-auto rounded-md bg-surface-2 p-3">{JSON.stringify({ input: item.snapshot.input, composition: item.snapshot.result.composition, nutrients: item.snapshot.result.nutrients, verification: item.snapshot.result.verification }, null, 2)}</pre>
          </details>
          <div className="mt-3 flex flex-wrap gap-2">
            <Link className="inline-flex h-8 items-center gap-1 rounded-md border border-line px-3 text-sm" href={`/feed-formulation/workspace?history=${item.id}`}><RotateCcw className="h-3.5 w-3.5" /> Restore as new input</Link>
            <Button size="sm" variant="outline" onClick={() => exportSnapshot(item)}><Download className="h-3.5 w-3.5" /> Export snapshot</Button>
          </div>
        </Card>
      ))}
    </div>
  );
}
