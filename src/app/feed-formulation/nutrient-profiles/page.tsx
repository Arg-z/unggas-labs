import type { Metadata } from "next";
import { getLocale } from "@/lib/locale";
import { ProfileManager } from "@/features/feed-formulation/profile-manager";

export const metadata: Metadata = {
  title: "Custom nutrient profiles",
  description: "Create, validate, import and export user-provided poultry nutrient requirement profiles.",
  alternates: { canonical: "/feed-formulation/nutrient-profiles" },
};

export default async function ProfilesPage() {
  const locale = await getLocale();
  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <ProfileManager mode="list" locale={locale} />
    </div>
  );
}
