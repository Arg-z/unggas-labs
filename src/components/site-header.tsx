"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";
import type { Locale } from "@/lib/i18n";
import { t } from "@/lib/i18n";
import { buttonClass } from "@/components/ui";

const NAV: { href: string; key: Parameters<typeof t>[1] }[] = [
  { href: "/calculators", key: "navCalculators" },
  { href: "/feed-formulation", key: "navFeedFormulation" },
  { href: "/poultry-prediction", key: "navPrediction" },
  { href: "/egg-quality", key: "navEggQuality" },
  { href: "/methodology", key: "navMethodology" },
  { href: "/references", key: "navReferences" },
  { href: "/documentation", key: "navDocs" },
  { href: "/about", key: "navAbout" },
];

function isCurrent(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function SiteHeader({ locale }: { locale: Locale }) {
  const [dark, setDark] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reading the theme class applied before hydration
    setDark(document.documentElement.classList.contains("dark"));
  }, []);

  function toggleTheme() {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle("dark", next);
    try {
      localStorage.setItem("ul-theme", next ? "dark" : "light");
    } catch {
      /* storage may be blocked */
    }
  }

  function toggleLocale() {
    const next = locale === "en" ? "id" : "en";
    document.cookie = `ul-lang=${next};path=/;max-age=31536000;samesite=lax`;
    window.location.reload();
  }

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-background/90 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-2 px-3 sm:gap-4 sm:px-4">
        <Link href="/" aria-label={t(locale, "brand")} className="flex shrink-0 items-center gap-2 font-semibold tracking-tight">
          <span className="grid h-7 w-7 place-items-center rounded-md bg-accent text-xs font-bold text-accent-foreground">
            UL
          </span>
          <span className="hidden min-[380px]:inline">{t(locale, "brand")}</span>
        </Link>

        <nav aria-label="Main" className="ml-6 hidden items-center gap-1 xl:flex">
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isCurrent(pathname, item.href) ? "page" : undefined}
              className={`rounded-md px-3 py-2 text-sm transition-colors hover:bg-surface-2 hover:text-foreground ${isCurrent(pathname, item.href) ? "bg-surface-2 text-foreground" : "text-muted"}`}
            >
              {t(locale, item.key)}
            </Link>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-1">
          <button
            type="button"
            onClick={toggleLocale}
            className={buttonClass("ghost", "sm")}
            aria-label={locale === "en" ? "Ganti ke Bahasa Indonesia" : "Switch to English"}
          >
            {locale === "en" ? "ID" : "EN"}
          </button>
          <button
            type="button"
            onClick={toggleTheme}
            className={buttonClass("ghost", "sm")}
            aria-label={t(locale, "theme")}
          >
            {dark ? <Sun className="h-4 w-4" aria-hidden /> : <Moon className="h-4 w-4" aria-hidden />}
          </button>
          <details className="relative xl:hidden">
            <summary aria-label={t(locale, "menu")} className={buttonClass("outline", "sm", "cursor-pointer list-none")}>
              {t(locale, "menu")}
            </summary>
            <div className="absolute right-0 mt-2 w-56 max-w-[calc(100vw-2rem)] rounded-lg border border-line bg-surface p-1 shadow-lg">
              {NAV.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={isCurrent(pathname, item.href) ? "page" : undefined}
                  className={`block min-h-11 rounded-md px-3 py-2 text-sm hover:bg-surface-2 ${isCurrent(pathname, item.href) ? "bg-surface-2 font-medium" : ""}`}
                >
                  {t(locale, item.key)}
                </Link>
              ))}
            </div>
          </details>
        </div>
      </div>
    </header>
  );
}
