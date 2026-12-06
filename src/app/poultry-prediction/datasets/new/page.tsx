import { getLocale } from "@/lib/locale";
import { DatasetImport } from "@/features/prediction/dataset-import";
export default async function NewDatasetPage() { const locale = await getLocale(); return <DatasetImport locale={locale} />; }
