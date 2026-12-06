import type { Metadata } from "next";
import Link from "next/link";
import { Card, PageHeader } from "@/components/ui";
import { getLocale } from "@/lib/locale";
import { t } from "@/lib/i18n";
import { REGISTRY_VERSION } from "@/lib/egg-quality/registry";

export const metadata: Metadata = {
  title: "Egg Quality Laboratory",
  description:
    "Local-first egg quality laboratory for poultry professionals: record shell, albumen, yolk and interior measurements, derive the cited registry formulas and read descriptive statistics with their definitions.",
};

const ENTRIES = [
  { href: "/egg-quality/projects", eyebrow: "004.01", titleKey: "eqNavProjects", leadKey: "eqProjectsLead" },
  { href: "/egg-quality/backup", eyebrow: "004.02", titleKey: "eqNavBackup", leadKey: "eqBackupLead" },
  { href: "/egg-quality/limitations", eyebrow: "004.03", titleKey: "eqNavLimitations", leadKey: "eqLimitationsLead" },
] as const;

export default async function EggQualityHome() {
  const locale = await getLocale();

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <PageHeader eyebrow={t(locale, "eqEyebrow")} title={t(locale, "eqProduct")} lead={t(locale, "eqTagline")} />

      <div className="mt-8 grid gap-3 md:grid-cols-3">
        {ENTRIES.map((entry) => (
          <Link key={entry.href} href={entry.href} className="group min-w-0">
            <Card className="h-full p-5 transition-colors group-hover:border-accent/50">
              <p className="font-mono text-xs text-muted">{entry.eyebrow}</p>
              <h2 className="mt-2 text-lg font-semibold tracking-tight text-foreground">{t(locale, entry.titleKey)}</h2>
              <p className="mt-1.5 text-sm leading-relaxed text-muted">{t(locale, entry.leadKey)}</p>
            </Card>
          </Link>
        ))}
      </div>

      <Card className="mt-4 p-5">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">{t(locale, "eqReportStatus")}</h2>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted">{t(locale, "eqStatusLine")}</p>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted">{t(locale, "eqNoThreshold")}</p>
        <p className="mt-3 font-mono text-[11px] text-muted">{`registry ${REGISTRY_VERSION}`}</p>
      </Card>
    </div>
  );
}
