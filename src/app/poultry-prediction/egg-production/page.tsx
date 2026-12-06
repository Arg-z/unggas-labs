import { getLocale } from "@/lib/locale";
import { EggWorkspace } from "@/features/prediction/egg-workspace";
export default async function EggPage() { const locale = await getLocale(); return <EggWorkspace locale={locale} />; }
