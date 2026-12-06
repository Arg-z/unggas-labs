import { getLocale } from "@/lib/locale";
import { PredictionHistory } from "@/features/prediction/history";
export default async function HistoryPage() { const locale = await getLocale(); return <PredictionHistory locale={locale} />; }
