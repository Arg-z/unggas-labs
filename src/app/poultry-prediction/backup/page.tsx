import { getLocale } from "@/lib/locale";
import { BackupWorkspace } from "@/features/prediction/backup";
export default async function BackupPage() { const locale = await getLocale(); return <BackupWorkspace locale={locale} />; }
