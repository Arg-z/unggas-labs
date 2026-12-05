import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";
import { HistoryView } from "@/features/feed-formulation/history-view";

export const metadata: Metadata = { title: "Formulation history", alternates: { canonical: "/feed-formulation/history" } };

export default async function HistoryPage({ searchParams }: { searchParams: Promise<{ formulation?: string }> }) {
  const { formulation } = await searchParams;
  return (
    <div className="mx-auto max-w-5xl px-4 py-10">
      <PageHeader eyebrow="Feed Formulation Engine" title="Formulation history" lead="Immutable scientific snapshots. Restoring creates a new working input without changing the snapshot." />
      <div className="mt-8"><HistoryView formulationId={formulation} /></div>
    </div>
  );
}
