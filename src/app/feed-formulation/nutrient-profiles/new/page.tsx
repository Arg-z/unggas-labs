import type { Metadata } from "next";
import { getLocale } from "@/lib/locale";
import { ProfileManager } from "@/features/feed-formulation/profile-manager";

export const metadata: Metadata = { title: "New nutrient profile" };

export default async function NewProfilePage() {
  const locale = await getLocale();
  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <ProfileManager mode="editor" profileId="new" locale={locale} />
    </div>
  );
}
