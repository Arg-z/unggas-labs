import { cookies } from "next/headers";
import type { Locale } from "./i18n";

export async function getLocale(): Promise<Locale> {
  const store = await cookies();
  return store.get("ul-lang")?.value === "id" ? "id" : "en";
}
