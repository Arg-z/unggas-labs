import { getLocale } from "@/lib/locale";
import { DatasetDirectory } from "@/features/prediction/dataset-directory";
export default async function DatasetsPage() { const locale = await getLocale(); return <DatasetDirectory locale={locale} />; }
