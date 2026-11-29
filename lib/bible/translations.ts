// To add a translation: add a row here and its API.Bible id env var. Check its license first;
// licensed (non public-domain) texts may require API.Bible's FUMS reporting and copyright display.
export const TRANSLATIONS = [
  { id: "KJV", name: "King James Version", env: "API_BIBLE_KJV_ID" },
  { id: "WEB", name: "World English Bible", env: "API_BIBLE_WEB_ID" },
] as const;
export type TranslationId = (typeof TRANSLATIONS)[number]["id"];
export const isTranslation = (t: string): t is TranslationId => TRANSLATIONS.some((x) => x.id === t);
