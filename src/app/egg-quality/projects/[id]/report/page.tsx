import type { Metadata } from "next";
import pkg from "../../../../../../package.json";
import { PageHeader } from "@/components/ui";
import { getLocale } from "@/lib/locale";
import { t } from "@/lib/i18n";
import { ReportView } from "@/features/egg-quality/report-view";
import "../../../print.css";

export const metadata: Metadata = {
  title: "Egg quality report",
};

/**
 * Printable report route.
 *
 * The product version is read from `package.json` here, on the server, and
 * passed down as a prop: the report must state the version that produced it, and
 * the browser bundle has no business carrying the dependency list to do that.
 */
export default async function EggQualityReportPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const locale = await getLocale();
  return (
    <div className="mx-auto max-w-6xl px-4 py-10 print:py-0">
      <div className="print:hidden">
        <PageHeader eyebrow={t(locale, "eqEyebrow")} title={t(locale, "eqReportTitle")} lead={t(locale, "eqReportLead")} />
      </div>
      <div className="mt-6">
        <ReportView locale={locale} projectId={id} appVersion={pkg.version} />
      </div>
    </div>
  );
}
