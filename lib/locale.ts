export const locale = import.meta.env?.MODE === "zh" ? "zh-Hant" : "en";
export const otherLocale = locale === "en" ? "zh-Hant" : "en";
export const otherLocaleLabel = locale === "en" ? "繁體中文" : "English";

export function languageSwitchHref(current: URL): string {
  const target = new URL(current);
  target.searchParams.set("lang", otherLocale);
  return target.pathname + target.search + target.hash;
}
