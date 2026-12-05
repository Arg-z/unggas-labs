import type { Metadata } from "next";
import Link from "next/link";
import { getLocale } from "@/lib/locale";
import { PageHeader, Card, Badge } from "@/components/ui";
import { REQUIREMENT_PROFILES } from "@/data/feed/requirements";
import { NUTRIENT_BY_ID, CORE_CONSTRAINT_NUTRIENTS } from "@/lib/nutrition/nutrients";
import { canonicalToDisplay, formatNumber } from "@/lib/nutrition/conversions";
import { FEED_REFERENCE_BY_ID } from "@/data/feed/references";

export const metadata: Metadata = {
  title: "Nutrient requirements",
  description: "Reference poultry nutrient profiles used by the Feed Formulation Engine, with sources and limitations.",
  alternates: { canonical: "/feed-formulation/nutrient-requirements" },
};

export default async function RequirementsPage() {
  const locale = await getLocale();
  return (
    <div className="mx-auto max-w-6xl px-4 py-12">
      <PageHeader
        eyebrow="Scientific data"
        title="Nutrient requirement profiles"
        lead="Profiles are transcribed from NRC (1994) and converted to g/kg. They are reference values, not modern commercial strain targets. No native-chicken profile is included because no single verified requirement exists for that population."
      />
      <div className="mt-6"><Badge tone="warn">Secondary transcription. Review before commercial use.</Badge></div>
      <div className="mt-8 space-y-4">
        {REQUIREMENT_PROFILES.map((profile) => (
          <Card key={profile.id} className="overflow-hidden">
            <div className="flex flex-wrap items-center gap-2 border-b border-line p-4">
              <h2 className="font-semibold">{profile.label[locale]}</h2>
              <Badge>{profile.species}</Badge>
              <Badge>{profile.verificationStatus}</Badge>
              <span className="text-xs text-muted">{profile.ageRange[locale]} · v{profile.version}</span>
            </div>
            <div className="grid gap-2 p-4 sm:grid-cols-2 lg:grid-cols-4">
              {CORE_CONSTRAINT_NUTRIENTS.map((nutrientId) => {
                const constraint = profile.constraints[nutrientId];
                if (!constraint) return null;
                const nutrient = NUTRIENT_BY_ID[nutrientId];
                return (
                  <div key={nutrientId} className="rounded-md border border-line px-3 py-2 text-sm">
                    <p className="text-xs text-muted">{nutrient.label[locale]}</p>
                    <p className="font-mono">
                      {constraint.min === undefined ? "—" : formatNumber(canonicalToDisplay(nutrientId, constraint.min), nutrient.precision)} {nutrient.displayUnit}
                    </p>
                  </div>
                );
              })}
            </div>
            <p className="border-t border-line px-4 py-3 text-xs leading-relaxed text-muted">
              {profile.sourceDetail} Source: {FEED_REFERENCE_BY_ID[profile.sourceRef]?.authors} ({FEED_REFERENCE_BY_ID[profile.sourceRef]?.year}). {profile.notes[locale]}
            </p>
          </Card>
        ))}
      </div>
      <p className="mt-6 text-sm text-muted">
        <Link className="text-accent hover:underline" href="/feed-formulation/nutrient-profiles">Manage custom nutrient profiles</Link>{" · "}
        <Link className="text-accent hover:underline" href="/feed-formulation/workspace">Open the workspace</Link> to edit any constraint. The engine does not silently relax a constraint.
      </p>
    </div>
  );
}
