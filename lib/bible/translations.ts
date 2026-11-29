// KJV reads from github.com/wldeh/bible-api/bibles/<folder>; WEB is special-cased in lib/server/bibleText.ts (bible-api.com).
// Only add public-domain texts, or ones you hold a license for (LSB, NASB etc. need Lockman permission).
export const TRANSLATIONS = [
  { id: "KJV", name: "King James Version", folder: "en-kjv" },
  { id: "WEB", name: "World English Bible", folder: "" },
] as const;
export type TranslationId = (typeof TRANSLATIONS)[number]["id"];
export const isTranslation = (t: string): t is TranslationId => TRANSLATIONS.some((x) => x.id === t);
