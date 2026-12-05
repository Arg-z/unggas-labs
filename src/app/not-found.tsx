import Link from "next/link";
import { getLocale } from "@/lib/locale";
import { t } from "@/lib/i18n";
import { buttonClass } from "@/components/ui";

export default async function NotFound() {
  const locale = await getLocale();

  return (
    <div className="mx-auto flex max-w-2xl flex-col items-start px-4 py-24">
      <p className="text-xs font-semibold uppercase tracking-widest text-accent">404</p>
      <h1 className="mt-3 text-3xl font-semibold tracking-tight text-foreground">Page not found</h1>
      <p className="mt-3 text-base leading-relaxed text-muted">
        The address does not match a page or calculator. If you followed a link from the directory, the slug may
        have changed with a methodology update.
      </p>
      <div className="mt-6 flex flex-wrap gap-3">
        <Link href="/calculators" className={buttonClass("primary", "md")}>
          {t(locale, "navCalculators")}
        </Link>
        <Link href="/" className={buttonClass("outline", "md")}>
          {t(locale, "navHome")}
        </Link>
      </div>
    </div>
  );
}
