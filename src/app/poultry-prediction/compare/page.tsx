import { getLocale } from "@/lib/locale";
import { ModelComparison } from "@/features/prediction/compare";
export default async function ComparePage() { const locale = await getLocale(); return <ModelComparison locale={locale} />; }
