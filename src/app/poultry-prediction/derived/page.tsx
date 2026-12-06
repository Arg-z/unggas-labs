import { getLocale } from "@/lib/locale";
import { DerivedWorkspace } from "@/features/prediction/derived-workspace";
export default async function DerivedPage() { const locale = await getLocale(); return <DerivedWorkspace locale={locale} />; }
