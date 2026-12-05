import type { Metadata } from "next";
import { getLocale } from "@/lib/locale";
import { ProfileManager } from "@/features/feed-formulation/profile-manager";

export const metadata: Metadata = { title: "Edit nutrient profile" };

export default async function EditProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const locale = await getLocale();
  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <ProfileManager mode="editor" profileId={id} locale={locale} />
    </div>
  );
}
