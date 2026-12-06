import { getLocale } from "@/lib/locale";
import { ModelRegistry } from "@/features/prediction/model-registry";
export default async function ModelsPage() { const locale = await getLocale(); return <ModelRegistry locale={locale} />; }
