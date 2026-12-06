import { getLocale } from "@/lib/locale";
import { DatasetDetail } from "@/features/prediction/dataset-detail";
export default async function DatasetPage({ params }: { params: Promise<{ id: string }> }) { const { id } = await params; const locale = await getLocale(); return <DatasetDetail datasetId={id} locale={locale} />; }
