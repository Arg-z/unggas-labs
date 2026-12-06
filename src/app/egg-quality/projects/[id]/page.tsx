import type { Metadata } from "next";
import { getLocale } from "@/lib/locale";
import { ProjectWorkspace } from "@/features/egg-quality/project-workspace";

export const metadata: Metadata = {
  title: "Egg quality workspace",
};

export default async function EggQualityProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const locale = await getLocale();
  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <ProjectWorkspace locale={locale} projectId={id} />
    </div>
  );
}
