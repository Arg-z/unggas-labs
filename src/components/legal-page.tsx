import type { ReactNode } from "react";
import { PageHeader } from "@/components/ui";

export function LegalPage({ title, lead, children }: { title: string; lead: string; children: ReactNode }) {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12">
      <PageHeader eyebrow="Legal" title={title} lead={lead} />
      <div className="mt-8 space-y-6 text-sm leading-relaxed text-muted">{children}</div>
      <p className="mt-10 border-t border-line pt-4 text-xs text-muted">
        Last updated 5 December 2026. This page is a plain-language statement, not legal advice.
      </p>
    </div>
  );
}
