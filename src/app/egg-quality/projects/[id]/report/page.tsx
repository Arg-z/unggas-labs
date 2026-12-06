import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";
import { getLocale } from "@/lib/locale";
import { t } from "@/lib/i18n";
import { ReportView } from "@/features/egg-quality/report-view";

export const metadata: Metadata = {
  title: "Egg quality report",
};

export default async function EggQualityReportPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const locale = await getLocale();
  return (
    <div className="mx-auto max-w-6xl px-4 py-10 print:py-0">
      <div className="print:hidden">
        <PageHeader eyebrow={t(locale, "eqEyebrow")} title={t(locale, "eqReportTitle")} lead={t(locale, "eqReportLead")} />
      </div>
      <div className="mt-6">
        <ReportView locale={locale} projectId={id} />
      </div>
    </div>
  );
}
