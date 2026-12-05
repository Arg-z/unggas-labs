import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";
import { DataManagement } from "@/features/feed-formulation/data-management";

export const metadata: Metadata = { title: "Backup and restore", alternates: { canonical: "/feed-formulation/data-management" } };

export default function DataManagementPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-10">
      <PageHeader eyebrow="Local data" title="Backup and restore" lead="Export permitted user-owned data to a versioned JSON backup. Restore is non-destructive by default." />
      <div className="mt-8"><DataManagement /></div>
    </div>
  );
}
