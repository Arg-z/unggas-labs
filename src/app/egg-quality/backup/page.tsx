import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/ui";
import { getLocale } from "@/lib/locale";
import { t } from "@/lib/i18n";
import { BackupPanel } from "@/features/egg-quality/backup-panel";

export const metadata: Metadata = {
  title: "Egg quality backup",
};

export default async function EggQualityBackupPage() {
  const locale = await getLocale();
  return (
    <div className="mx-auto max-w-4xl px-4 py-10">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <PageHeader eyebrow={t(locale, "eqEyebrow")} title={t(locale, "eqBackupTitle")} lead={t(locale, "eqBackupLead")} />
        <Link
          href="/egg-quality/projects"
          className="inline-flex min-h-11 shrink-0 items-center rounded-md border border-line px-3 text-sm text-foreground transition-colors hover:bg-surface-2"
        >
          {t(locale, "eqOpenProjects")}
        </Link>
      </div>
      <div className="mt-6">
        <BackupPanel locale={locale} />
      </div>
    </div>
  );
}
