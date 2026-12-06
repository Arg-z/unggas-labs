import { getLocale } from "@/lib/locale";
import { PredictionWorkspace } from "@/features/prediction/workspace";
export default async function WorkspacePage() { const locale = await getLocale(); return <PredictionWorkspace locale={locale} />; }
