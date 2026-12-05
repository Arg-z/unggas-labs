import type { Metadata } from "next";
import { getLocale } from "@/lib/locale";
import { PageHeader } from "@/components/ui";
import { FeedWorkspace } from "@/features/feed-formulation/workspace";

export const metadata: Metadata = {
  title: "Formulation workspace",
  description: "Least-cost or manual poultry feed formulation with nutrient constraints, locked ingredients and solver diagnostics.",
  alternates: { canonical: "/feed-formulation/workspace" },
};

export default async function WorkspacePage() {
  const locale = await getLocale();
  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <PageHeader
        eyebrow="Feed Formulation Engine"
        title="Workspace"
        lead="Set the species, profile, ingredients and constraints, then solve. The optimizer runs in a Web Worker and the result is verified before display."
      />
      <div className="mt-8"><FeedWorkspace locale={locale} /></div>
    </div>
  );
}
