import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/ui";
import { getLocale } from "@/lib/locale";
import { t } from "@/lib/i18n";
import { ProjectDirectory } from "@/features/egg-quality/project-directory";

export const metadata: Metadata = {
  title: "Egg quality projects",
};

export default async function EggQualityProjectsPage() {
  const locale = await getLocale();
  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <PageHeader eyebrow={t(locale, "eqEyebrow")} title={t(locale, "eqProjectsTitle")} lead={t(locale, "eqProjectsLead")} />
        <Link
          href="/egg-quality"
          className="inline-flex min-h-11 shrink-0 items-center rounded-md border border-line px-3 text-sm text-foreground transition-colors hover:bg-surface-2"
        >
          {t(locale, "eqNavOverview")}
        </Link>
      </div>
      <div className="mt-6">
        <ProjectDirectory locale={locale} />
      </div>
    </div>
  );
}
