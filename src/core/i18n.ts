/**
 * English / 简体中文 string tables. English is the default; "auto" follows the browser.
 *
 * Synced from roam-plugin-lab/shared — edit there, then run `npm run sync-core`.
 */
export type Lang = "en" | "zh";
export type LanguageSetting = "auto" | "en" | "zh";
export const LANGUAGE_SETTINGS = ["auto", "en", "zh"] as const;

export function resolveLanguage(setting: LanguageSetting, browser = typeof navigator === "undefined" ? "en" : navigator.language): Lang {
  if (setting === "en" || setting === "zh") return setting;
  return /^zh\b/i.test(browser) ? "zh" : "en";
}

/** Replaces `{name}` placeholders. Unknown placeholders are left as they are. */
/** Replaces {name}; {name|one|other} adds the noun for the count ("1 table", "2 tables"). */
export function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)(?:\|([^|{}]*)\|([^|{}]*))?\}/g, (match, name: string, one?: string, other?: string) => {
    if (!(name in values)) return match;
    const value = values[name];
    return one === undefined ? String(value) : `${value} ${Number(value) === 1 ? one : other}`;
  });
}

/** Picks the table for a language; tables must have identical keys (checked by tests). */
export function strings<T extends Record<string, string>>(tables: Record<Lang, T>, lang: Lang): T {
  return tables[lang];
}
